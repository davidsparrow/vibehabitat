// Takes the site's stills of the drawn journeys from the browser demo, which runs the real engine
// on a simulated coding session: the destination board, Tokyo and the Alps in Tour Mode, and the
// California coast in Dashboard Mode, stopped while Claude asks a question. Variants are pinned so
// each still keeps its weather: Tokyo in the rain, an Alpine morning, the coast at golden hour.
//
//   npm run build && node tools/site/stills.mjs     (starts and stops the demo server itself)
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const media = join(root, 'site', 'media');
const base = 'http://127.0.0.1:5177/';
const server = spawn(process.execPath, [join(root, 'scripts', 'serve-demo.mjs')], { cwd: root, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 1500));

const browser = await chromium.launch({ channel: 'chrome' });
const shoot = async (name, setup, wait, until) => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 860 }, deviceScaleFactor: 1 });
  await page.goto(base + '?fresh&autopilot=0', { waitUntil: 'load' });
  await page.waitForFunction(() => window.vibehabitat?.catalog?.packs?.length);
  // The Demo pill is the browser demo's own control; the extension has none.
  await page.addStyleTag({ content: '.demo-pill { display: none !important; }' });
  await page.evaluate(setup);
  if (until) await page.waitForSelector(until, { timeout: 60000 });
  await page.waitForTimeout(wait);
  await page.screenshot({ path: join(media, `${name}.jpg`), type: 'jpeg', quality: 86 });
  await page.close();
  console.log('wrote', name);
};

// A journey with the agent busy, so the car is moving and the dials are up.
const drive = (packId, variantId, mode, objective) => `(() => {
  const app = window.vibehabitat;
  app.send({ type: 'startJourney', packId: '${packId}', variantId: '${variantId}', scope: 'day-trip', objective: '${objective}' });
  app.close();
  app.setMode('${mode}');
  const demo = app.transport.demo;
  for (const a of ['type', 'agent', 'agent', 'type', 'agent']) demo.trigger(a);
  setInterval(() => demo.trigger('agent'), 1500);
})()`;

await shoot('picker', () => {}, 2500);
await shoot('tokyo-tour', drive('tokyo-night', 'neon-rain', 'tour', 'Search filters'), 9000);
await shoot('alps-tour', drive('swiss-alps', 'morning', 'tour', 'Billing page'), 9000);
await shoot(
  'dashboard',
  `(() => {
    const app = window.vibehabitat;
    app.send({ type: 'startJourney', packId: 'california-coast', variantId: 'golden', scope: 'day-trip', objective: 'Onboarding flow' });
    app.close();
    app.setMode('dashboard');
    const demo = app.transport.demo;
    for (const a of ['type', 'agent', 'agent', 'agent']) demo.trigger(a);
    setTimeout(() => demo.trigger('ask'), 4000);
  })()`,
  1500,
  '.stop-card.show',
);
await browser.close();
server.kill();
