// Takes pictures of the 3D garden in chosen states, without a display:
//   node packs/harvest-garden/3d/shots.mjs --out /tmp/shots [--only wide,night] [--size 1280x760] [--tier 0,3]
//   ... --scale 2                          twice the pixels, for a picture people will see
//   ... --film 6 --fps 24 --only wide     frames of a film instead (then: ffmpeg -i wide-%04d.jpg)
// Software WebGL is slow, so each picture is one still frame, simulated up to and then drawn.
import { chromium } from '@playwright/test';
import { build } from 'esbuild';
import { createReadStream, existsSync, mkdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { options } from './build.mjs';

const arg = (k, d) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : d);
const here = dirname(fileURLToPath(import.meta.url));
const out = arg('--out', join(here, 'shots'));
const only = arg('--only', '').split(',').filter(Boolean);
const [width, height] = arg('--size', '1280x760').split('x').map(Number);
const tiers = arg('--tier', '0').split(',').map(Number); // several: each in turn on one page, as when it steps down
const film = Number(arg('--film', 0));
const fps = Number(arg('--fps', 24));
const zoom = arg('--zoom', '') && arg('--zoom').split(',').map(Number); // x,y,z,distance[,angle,elevation]: a look at one thing
mkdirSync(out, { recursive: true });

const team = [
  { tag: 'a1', role: 'copilot', status: 'working' }, { tag: 'a2', parent: 'a1', role: 'eng', status: 'working' }, { tag: 'a3', parent: 'a1', role: 'qa', status: 'working' },
  { tag: 'a4', parent: 'a1', role: 'nav', status: 'working' }, { tag: 'a5', role: 'ops', status: 'done' }, { tag: 'a6', parent: 'a1', role: 'comms', status: 'working' },
];
const calls = { a1: 'edit', a2: 'edit', a3: 'read', a4: 'plan', a6: 'run' };
/** `run`: seconds lived before the picture; `then`: a change of state for the last seconds. */
export const SHOTS = {
  wide: { shot: 0, progress: 0.55 },
  start: { shot: 0, progress: 0.04 },
  bare: { shot: 0, progress: 0.2, time: 'morning', theme: 'orchard' },
  bed: { shot: 1, progress: 0.6, calls },
  blossom: { shot: 2, progress: 0.62, theme: 'flowers', time: 'golden' },
  flowers: { shot: 0, progress: 0.85, theme: 'flowers', time: 'golden', calls },
  left: { shot: 3, progress: 0.7, crew: team.map((a) => ({ ...a, status: 'done' })) },
  right: { shot: 4, progress: 0.8, time: 'morning', theme: 'orchard' },
  night: { shot: 0, progress: 0.8, theme: 'night-garden', time: 'night', calls },
  rain: { shot: 1, progress: 0.7, activity: { state: 'VERIFYING' }, run: 12 },
  pests: { shot: 1, progress: 0.65, activity: { state: 'WARNING', warning: true, errorIntensity: 0.8 }, run: 8 },
  waiting: { shot: 0, progress: 0.6, then: { stopped: true, activity: { state: 'WAITING_FOR_USER' }, for: 6 } },
  blocked: { shot: 0, progress: 0.6, theme: 'flowers', time: 'golden', then: { stopped: true, activity: { state: 'BLOCKED' }, for: 6 } },
  harvest: { shot: 5, progress: 1, then: { arrived: true, for: 8 } },
  season: { shot: 0, progress: 0.02, lapse: 6, calls },                 // with --film: a whole journey, six times as fast
  home: { shot: 0, progress: 1, theme: 'orchard', time: 'morning', then: { arrived: true, for: 21 } },
};

const bundle = await build({ ...options, write: false, logLevel: 'error' });
const types = { '.html': 'text/html', '.glb': 'model/gltf-binary' };
const server = createServer((req, res) => {
  const path = new URL(req.url, 'http://x').pathname;
  if (path === '/bundle.js') return res.writeHead(200, { 'content-type': 'text/javascript' }).end(bundle.outputFiles[0].contents);
  const file = path === '/world/garden.glb' ? join(here, '../world/garden.glb') : path === '/' ? join(here, 'shots.html') : '';
  if (!file || !existsSync(file)) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': types[extname(file)] });
  createReadStream(file).pipe(res);
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const cost = process.argv.includes('--cost'); // what each part of the scene costs to draw
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let failed = false;
try {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: Number(arg('--scale', 1)) });
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/ReadPixels|GPU stall|favicon|404/.test(m.text()) && ((failed ||= m.type() === 'error' || /GL_INVALID/.test(m.text())), console.log(m.type(), m.text().slice(0, 1500))));
  page.on('pageerror', (e) => { failed = true; console.log('PAGEERROR', e.stack.slice(0, 900)); });
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForFunction(() => window.world, null, { timeout: 40_000 });
  for (const [shot, s] of Object.entries(SHOTS)) for (const tier of tiers) {
    if (only.length && !only.includes(shot)) continue;
    const name = tiers.length > 1 ? `${shot}-t${tier}` : shot;
    const t = Date.now();
    const info = await page.evaluate(({ s, team, tier, zoom, name }) => {
      Object.assign(LAB, { shot: s.shot, tier });
      const w = window.world;
      dispatchEvent(new Event('resize'));     // takes up the tier
      const act = (o) => ({ state: 'AGENT_ACTIVE', toolCalls: 4, errorIntensity: 0, warning: false, ...o });
      const crew = s.crew ?? team;
      window.st = { worldKey: name + Math.random(), seed: 7, variantId: s.theme ?? 'vegetables', timeOfDay: s.time ?? 'day', progress: s.progress, behavior: 'cruise', targetSpeed: 1 };
      window.sn = { crew, activity: act(s.activity), motion: { stopped: false }, results: {} };
      w.people.list.length = 0;
      w.people.settled = false;
      view.onState(st);
      view.onSnapshot(sn);
      const live = (sec, each) => { for (let i = 0; i < sec * 30; i++) { if (i % 60 === 0) for (const [tag, tool] of Object.entries(s.calls ?? {})) view.onEvent({ type: 'tool', tag, tool }); each?.(i); w.tick(1 / 30); } };
      window.live = live;
      live(s.run ?? 6);
      if (s.then) {
        Object.assign(sn, { activity: act(s.then.activity), motion: { stopped: !!(s.then.stopped || s.then.arrived) } });
        if (s.then.arrived) st.behavior = 'arrived';
        if (s.then.stopped) Object.assign(st, { targetSpeed: 0, behavior: 'pull-over' });
        live(s.then.for);
      }
      window.look = () => {
        if (!zoom) return;
        const [x, y, z, d, a = 0, el = 18] = zoom;
        const c = w.camera, e = (el * Math.PI) / 180;
        c.position.set(x + Math.sin(a) * Math.cos(e) * d, y + Math.sin(e) * d, z + Math.cos(a) * Math.cos(e) * d);
        c.lookAt(x, y, z);
        w.dofEffect.target.set(x, y, z);
        w.dofEffect.cocMaterial.focusRange = 5;
      };
      look();
      w.renderer.info.autoReset = false;
      w.renderer.info.reset();
      w.count = 0;
      w.render(1 / 60);
      const i = { ...w.renderer.info.render };
      w.count = 0;
      w.render(1 / 60);
      return { calls: i.calls, triangles: i.triangles };
    }, { s, team, tier, zoom, name });
    if (!film) await page.screenshot({ path: join(out, `${name}.jpg`), type: 'jpeg', quality: 92 });
    for (let i = 0; i < film * fps; i++) {
      await page.evaluate(({ dt, lapse, at }) => { if (lapse) st.progress = 0.02 + 0.96 * at; const n = Math.round(dt * 60 * (lapse ?? 1)); for (let k = 0; k < n; k++) world.tick(1 / 60); look(); world.count = 0; world.render(dt); }, { dt: 1 / fps, lapse: s.lapse, at: i / (film * fps - 1) });
      await page.screenshot({ path: join(out, `${name}-${String(i).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 88 });
    }
    console.log(name, `${Date.now() - t} ms`, JSON.stringify(info));
    if (cost) console.log('one step of the simulation:', await page.evaluate(() => { const t = performance.now(); live(20); return ((performance.now() - t) / 600).toFixed(2); }), 'ms');
    if (cost) console.table(await page.evaluate(() => {
      const of = ['ground', 'tree', 'beds', 'fruit', 'people', 'creatures', 'weather', 'harvest'];
      return Object.fromEntries(of.map((k) => {
        const sum = { meshes: 0, triangles: 0, shadowed: 0 };
        world[k].group.traverseVisible((o) => {
          if (!o.isMesh) return;
          const n = ((o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3) * (o.isInstancedMesh ? o.count : 1);
          sum.meshes++;
          sum.triangles += n;
          if (o.castShadow) sum.shadowed += n;
        });
        return [k, sum];
      }));
    }));
  }
} finally {
  await browser.close();
  server.close();
}
if (failed) process.exitCode = 1;
