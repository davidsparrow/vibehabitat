// Takes the site's stills from the browser demo, which runs the real engine on a simulated coding
// session: the destination board, Tokyo in the rain, the Harvest Garden well on its way to harvest,
// the Widget Factory at work, the Mars rover near the colony domes, the Map Drive on the real coast
// road, and the factory halted while Claude asks a question. Variants are pinned so each still keeps
// its look. Some shots run the demo clock faster so the journey is further on.
//
//   npm run build && node tools/site/stills.mjs [name ...]     (all stills, or only those named)
//
// Starts and stops the demo server itself, on PORT (default 5177). The Map Drive needs the internet
// for its map tiles.
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const media = join(root, 'site', 'media');
const port = process.env.PORT || '5177';
const base = `http://127.0.0.1:${port}/`;
const only = process.argv.slice(2);
const server = spawn(process.execPath, [join(root, 'scripts', 'serve-demo.mjs')], { cwd: root, stdio: 'ignore', env: { ...process.env, PORT: port } });
await new Promise((r) => setTimeout(r, 1500));
if (server.exitCode !== null) throw new Error(`the demo server did not start on port ${port}; set PORT to a free one`);

const browser = await chromium.launch({ channel: 'chrome' });
const shoot = async (name, setup, wait, until, query = '') => {
  if (only.length && !only.includes(name)) return;
  const page = await browser.newPage({ viewport: { width: 1440, height: 860 }, deviceScaleFactor: 1 });
  await page.goto(base + '?fresh&autopilot=0' + query, { waitUntil: 'load' });
  await page.waitForFunction(() => window.vibehabitat?.catalog?.packs?.length);
  // The Demo pill is the browser demo's own control; the extension has none.
  await page.addStyleTag({ content: '.demo-pill { display: none !important; }' });
  await page.evaluate(setup);
  if (until) await page.waitForSelector(until, { timeout: 90000 });
  await page.waitForTimeout(wait);
  await page.screenshot({ path: join(media, `${name}.jpg`), type: 'jpeg', quality: 86 });
  await page.close();
  console.log('wrote', name);
};

// A journey with the agent busy, so the habitat is at work and the dials are up.
const drive = (packId, variantId, mode, objective, scope = 'day-trip') => `(() => {
  const app = window.vibehabitat;
  app.send({ type: 'startJourney', packId: '${packId}', ${variantId ? `variantId: '${variantId}', ` : ''}scope: '${scope}', objective: '${objective}' });
  app.close();
  app.setMode('${mode}');
  const demo = app.transport.demo;
  for (const a of ['type', 'agent', 'agent', 'type', 'agent']) demo.trigger(a);
  setInterval(() => demo.trigger('agent'), 1500);
})()`;

await shoot('picker', () => {}, 2500);
await shoot('tokyo-tour', drive('tokyo-night', 'neon-rain', 'tour', 'Search filters'), 9000);
// A short journey at the demo's top speed, so most beds have grown before the shot.
await shoot('garden-tour', drive('harvest-garden', 'vegetables', 'tour', 'Ship the landing page', 'coffee-run'), 65000, undefined, '&speed=200');
await shoot('factory-tour', drive('widget-factory', 'skateboards', 'tour', 'Checkout flow'), 20000, undefined, '&speed=30');
await shoot('mars-tour', drive('mars-colony', 'sol-day', 'tour', 'Colony status page'), 20000, undefined, '&speed=10');
await shoot('map-tour', drive('california-coast', '', 'tour', 'Search filters'), 35000, undefined, '&speed=20&world=map');
await shoot(
  'factory-stop',
  `(() => {
    const app = window.vibehabitat;
    app.send({ type: 'startJourney', packId: 'widget-factory', variantId: 'skateboards', scope: 'day-trip', objective: 'Checkout flow' });
    app.close();
    app.setMode('dashboard');
    const demo = app.transport.demo;
    for (const a of ['type', 'agent', 'agent', 'agent']) demo.trigger(a);
    setTimeout(() => demo.trigger('ask'), 8000);
  })()`,
  2500,
  '.stop-card.show',
  '&speed=30',
);
await browser.close();
server.kill();
