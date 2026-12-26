// Takes pictures of the world in chosen states, without a display:
//   node prototypes/watchworks/shots.mjs --out /tmp/shots [--only wide,hero] [--size 1280x760] [--tier 0]
// Software WebGL is slow, so each picture is one still frame, simulated up to and then drawn.
// CHROMIUM=<path> uses a browser other than Playwright's own.
import { chromium } from '@playwright/test';
import { createReadStream, existsSync, mkdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const arg = (k, d) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : d);
const here = dirname(fileURLToPath(import.meta.url));
const out = arg('--out', join(here, 'shots'));
const only = arg('--only', '')?.split(',').filter(Boolean);
const [width, height] = arg('--size', '1280x760').split('x').map(Number);
const tier = Number(arg('--tier', 0));
mkdirSync(out, { recursive: true });

const crew = [{ tag: 'a1', role: 'copilot', status: 'working' }, { tag: 'a2', role: 'eng', status: 'tool' }, { tag: 'a3', role: 'qa', status: 'working' }];
const SHOTS = {
  wide: { shot: 0, progress: 0.45, timeOfDay: 'morning', steps: 9, f: 0.62 },
  hero: { shot: 1, progress: 0.72, timeOfDay: 'golden', steps: 9, f: 0.62 },
  line: { shot: 2, progress: 0.3, timeOfDay: 'morning', steps: 12, f: 0.62 },
  arms: { shot: 3, progress: 0.6, timeOfDay: 'golden', steps: 12, f: 0.6 },
  night: { shot: 0, progress: 0.8, timeOfDay: 'night', variantId: 'night-shift', steps: 9, f: 0.68, activity: { state: 'VERIFYING' } },
  waiting: { shot: 0, progress: 0.5, timeOfDay: 'golden', steps: 5, f: 0.5, settle: 5, activity: { state: 'WAITING_FOR_USER' } },
  blocked: { shot: 0, progress: 0.5, timeOfDay: 'day', steps: 5, f: 0.5, settle: 5, activity: { state: 'BLOCKED', warning: true } },
  reject: { shot: 3, progress: 0.4, timeOfDay: 'day', steps: 9, f: 0.72, run: 1, activity: { warning: true } },
  arrived: { shot: 0, progress: 1, timeOfDay: 'sunset', variantId: 'porcelain', steps: 9, f: 0.9 },
};

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary' };
const server = createServer((req, res) => {
  const file = join(here, normalize(new URL(req.url, 'http://x').pathname));
  if (!file.startsWith(here) || !existsSync(file)) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' });
  createReadStream(file).pipe(res);
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width, height } });
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/ReadPixels|GPU stall/.test(m.text()) && console.log(m.type(), m.text().slice(0, 400)));
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await page.goto(`http://127.0.0.1:${server.address().port}/shots.html`);
  await page.waitForFunction(() => window.lab, null, { timeout: 20_000 });
  for (const [name, s] of Object.entries(SHOTS)) {
    if (only.length && !only.includes(name)) continue;
    const t = Date.now();
    const info = await page.evaluate(
      ({ s, crew, tier }) => {
        const { world, set } = window.lab;
        Object.assign(window.WATCHWORKS_LAB, { shot: s.shot, tier });
        const activity = { state: 'AGENT_ACTIVE', toolCalls: 12, errorIntensity: 0, warning: false, ...s.activity };
        set({ worldKey: s.shot + s.timeOfDay, variantId: s.variantId ?? 'brass-morning', timeOfDay: s.timeOfDay, progress: s.progress, behavior: 'cruise', targetSpeed: 1 }, { crew, activity, motion: { stopped: false } });
        world.line.step = s.steps + 32 - (s.run ?? 0);
        world.line.f = 0;
        world.v = 1;
        // Run up to the moment, so the arms, sparks and beacon are where they would be.
        while (world.line.step < s.steps + 32 || world.line.f < s.f) world.tick(1 / 60);
        // Then stop, for the states that stop it.
        if (s.settle) {
          window.lab.stop();
          for (let i = 0; i < s.settle * 30; i++) world.tick(1 / 30);
        }
        world.renderer.info.autoReset = false;
        world.renderer.info.reset();
        world.renderer.shadowMap.needsUpdate = true;
        world.render(1 / 60);
        world.render(1 / 60);
        const i = world.renderer.info;
        return { calls: i.render.calls / 2, triangles: i.render.triangles / 2, url: document.getElementById('watchworks').toDataURL('image/png').length };
      },
      { s, crew, tier },
    );
    await page.screenshot({ path: join(out, `${name}.png`) });
    console.log(name, `${Date.now() - t} ms`, JSON.stringify(info));
  }
} finally {
  await browser.close();
  server.close();
}
