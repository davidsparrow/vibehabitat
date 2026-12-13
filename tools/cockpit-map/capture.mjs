#!/usr/bin/env node
// Makes the Cockpit Map. For each dashboard state it takes two pictures: a clean one, with the
// place of every control recorded beside it (tools/cockpit-map/layout.json), and a numbered one.
// Then it writes every form of the map into docs/site/: the page (hotspots on the clean
// pictures, a crop beside each control), the same page as one offline file, a PDF, a Markdown
// copy with the numbered pictures, and cockpit-readouts.json.
//
//   npm run cockpit-map                 # builds first, then this script
//   node tools/cockpit-map/capture.mjs [--no-radio] [--only <id,id>] [--page-only] [--no-pdf] [--artifact <dir>]
//
// --page-only writes the page and its other forms again from the pictures and layout.json on
// disk, without the demo: use it after changing words or the design. --only shoots just those
// screens and leaves the page alone. --no-radio skips the FM pictures, which need the network
// (a real SomaFM station plays through the CLI companion). --artifact also writes the folder
// that is published as the shareable page.
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { writeForms } from './forms.mjs';
import { FAMILIES, HABITATS, IDS, READOUTS } from './readouts.mjs';
import { STATES } from './states.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const IMG_DIR = join(ROOT, 'docs/site/images/controls');
const CATALOGUE = join(ROOT, 'docs/site/cockpit-readouts.json');
/** Where each control sits on its clean picture, as fractions of it. Written by a full run; `--page-only` reads it. */
const LAYOUT = join(ROOT, 'tools/cockpit-map/layout.json');
/** Air around the screen in a close-up's clean picture, in CSS pixels. */
const CLEAN_PAD = 14;
/** Pixels per CSS pixel in a close-up's clean picture. */
const CLEAN_SCALE = 4;
/** The size pack worlds draw at; each scales its drawing to cover its frame. */
const WORLD = { width: 1600, height: 900 };
const VIEW = { width: 1280, height: 760 };
/** Close-ups of the screen: a taller window gives the dash, and so the screen, its full height. */
const CLOSE_VIEW = { width: 1280, height: 980 };
const CLOSE_PAD = { x: 120, y: 18 };
const DEMO_PORT = 5183;
/** A still from the California Coast footage, shown behind the dashboard in place of the live 3D scene. */
const BACKDROP = `data:image/jpeg;base64,${readFileSync(join(ROOT, 'tools/cockpit-map/backdrop.jpg')).toString('base64')}`;

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const value = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const only = value('--only')?.split(',');

/** Starts the demo server and waits until it answers. */
async function startDemo() {
  const child = spawn(process.execPath, [join(ROOT, 'scripts/serve-demo.mjs')], { env: { ...process.env, PORT: String(DEMO_PORT) }, stdio: 'ignore' });
  const url = `http://127.0.0.1:${DEMO_PORT}/`;
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(url)).ok) return { child, url };
    } catch {
      // not up yet
    }
    await new Promise((ok) => setTimeout(ok, 250));
  }
  child.kill();
  throw new Error('The demo server did not start');
}

/** Starts the CLI companion on a scratch project, radio on, and returns its display URL. */
async function startCompanion() {
  const project = mkdtempSync(join(tmpdir(), 'vibehabitat-map-project-'));
  const home = mkdtempSync(join(tmpdir(), 'vibehabitat-map-home-'));
  spawnSync('git', ['init', '-q', '-b', 'main'], { cwd: project });
  writeFileSync(join(project, 'README.md'), '# Cockpit map\n');
  const child = spawn(process.execPath, [join(ROOT, 'dist/cli.js'), project, '--port', '0', '--no-open'], { env: { ...process.env, VIBEHABITAT_HOME: home } });
  const url = await new Promise((ok, fail) => {
    let out = '';
    const timer = setTimeout(() => fail(new Error(`The companion did not print a URL:\n${out}`)), 15_000);
    const read = (d) => {
      out += String(d);
      const m = out.match(/http:\/\/127\.0\.0\.1:\d+\/\?token=[0-9a-f]+/);
      if (m) {
        clearTimeout(timer);
        ok(m[0]);
      }
    };
    child.stdout.on('data', read);
    child.stderr.on('data', read);
  });
  const stop = async () => {
    const exited = new Promise((ok) => child.once('exit', ok));
    child.kill('SIGTERM');
    await Promise.race([exited, new Promise((ok) => setTimeout(ok, 10_000))]);
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
    rmSync(project, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  };
  return { url, stop };
}

/**
 * Draws a numbered badge and a thin outline on each control that is on screen, in
 * key order. A control counts as on screen when most of it shows inside every
 * scrolling or clipping box around it; the rest are left out of the key, with a
 * warning. Selectors are plain CSS. An item with `world: [x, y, w, h]` is a place in
 * a pack world's drawing instead, in its 1600 × 900 units, scaled to cover the frame.
 */
async function mark(page, items, close) {
  const rects = await page.evaluate(({ targets, world }) => {
    const shown = (el) => {
      const cs = getComputedStyle(el);
      return cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) > 0.05;
    };
    return targets.map(({ sel, box }) => {
      if (box) {
        const f = document.querySelector('.world-frame')?.getBoundingClientRect();
        if (!f) return null;
        const k = Math.max(f.width / world.width, f.height / world.height);
        const ox = f.left + (f.width - world.width * k) / 2;
        const oy = f.top + (f.height - world.height * k) / 2;
        const [x1, y1] = [Math.max(f.left, 0, ox + box[0] * k), Math.max(f.top, 0, oy + box[1] * k)];
        const [x2, y2] = [Math.min(f.right, innerWidth, ox + (box[0] + box[2]) * k), Math.min(f.bottom, innerHeight, oy + (box[1] + box[3]) * k)];
        const [w, h] = [x2 - x1, y2 - y1];
        return w * h < 0.5 * box[2] * box[3] * k * k ? null : { x: x1, y: y1, width: w, height: h };
      }
      const el = document.querySelector(sel);
      if (!el || !shown(el)) return null;
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) return null;
      let [x1, y1, x2, y2] = [r.left, r.top, r.right, r.bottom];
      for (let p = el.parentElement; p; p = p.parentElement) {
        if (!shown(p)) return null;
        const cs = getComputedStyle(p);
        if (/(auto|scroll|hidden|clip)/.test(`${cs.overflowX} ${cs.overflowY}`)) {
          const pr = p.getBoundingClientRect();
          [x1, y1, x2, y2] = [Math.max(x1, pr.left), Math.max(y1, pr.top), Math.min(x2, pr.right), Math.min(y2, pr.bottom)];
        }
      }
      [x1, y1, x2, y2] = [Math.max(0, x1), Math.max(0, y1), Math.min(innerWidth, x2), Math.min(innerHeight, y2)];
      const [w, h] = [x2 - x1, y2 - y1];
      // Most of it in view, or a good block of a long list.
      if (w < 4 || h < 4 || (w * h < 0.3 * r.width * r.height && (w < 48 || h < 48))) return null;
      return { x: x1, y: y1, width: w, height: h };
    });
  }, { targets: items.map((i) => ({ sel: i.sel, box: i.world })), world: WORLD });
  const found = [];
  items.forEach((item, i) => {
    if (rects[i]) found.push({ ...item, box: rects[i] });
    else console.warn(`  not on screen, left out: ${item.name} (${item.sel ?? `world ${item.world.join(' ')}`})`);
  });
  await page.evaluate(
    ({ boxes, view, close }) => {
      document.getElementById('cm-overlay')?.remove();
      const layer = document.createElement('div');
      layer.id = 'cm-overlay';
      layer.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483647';
      const AMBER = '#f2b134';
      const badge = (n, x, y) => {
        const b = document.createElement('div');
        b.textContent = String(n);
        b.style.cssText = `position:absolute;left:${x}px;top:${y}px;width:22px;height:22px;border-radius:50%;background:${AMBER};color:#0c0f14;font:700 12px/22px Barlow,Arial,sans-serif;text-align:center;box-shadow:0 1px 4px rgba(0,0,0,.7)`;
        layer.append(b);
      };
      const ring = (b) => {
        const r = document.createElement('div');
        r.style.cssText = `position:absolute;left:${b.x - 2}px;top:${b.y - 2}px;width:${b.width + 4}px;height:${b.height + 4}px;border:1.5px solid rgba(242,177,52,.95);border-radius:5px;box-shadow:0 0 0 1px rgba(0,0,0,.45)`;
        layer.append(r);
      };
      if (!close) {
        const placed = [];
        boxes.forEach((b, i) => {
          ring(b);
          const x0 = Math.max(2, Math.min(view.width - 24, b.x - 11));
          const y = Math.max(2, Math.min(view.height - 24, b.y - 11));
          // Badges side by side rather than on top of each other: try left of the spot first, outside the control.
          const free = (x) => x >= 2 && x <= view.width - 24 && !placed.some(([px, py]) => Math.abs(px - x) < 23 && Math.abs(py - y) < 23);
          const tries = [0, -24, 24, -48, 48, -72, 72, -96, 96].map((d) => x0 + d);
          const x = tries.find(free) ?? x0;
          placed.push([x, y]);
          badge(i + 1, x, y);
        });
      } else {
        // A close-up: dim all but the screen, numbers in the margins, a leader line to each control.
        const { crop, focus } = close;
        const dim = (x, y, w, h) => {
          const d = document.createElement('div');
          d.style.cssText = `position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;background:rgba(8,10,14,.72)`;
          layer.append(d);
        };
        dim(crop.x, crop.y, crop.width, focus.y - crop.y);
        dim(crop.x, focus.y + focus.height, crop.width, crop.y + crop.height - focus.y - focus.height);
        dim(crop.x, focus.y, focus.x - crop.x, focus.height);
        dim(focus.x + focus.width, focus.y, crop.x + crop.width - focus.x - focus.width, focus.height);
        const NS = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(NS, 'svg');
        svg.setAttribute('width', String(view.width));
        svg.setAttribute('height', String(view.height));
        svg.style.cssText = 'position:absolute;inset:0;overflow:visible';
        layer.append(svg);
        const line = (d, stroke, width) => {
          const path = document.createElementNS(NS, 'path');
          path.setAttribute('d', d);
          path.setAttribute('fill', 'none');
          path.setAttribute('stroke', stroke);
          path.setAttribute('stroke-width', String(width));
          path.setAttribute('stroke-linejoin', 'round');
          svg.append(path);
        };
        const mid = focus.x + focus.width / 2;
        const sides = { L: [], R: [] };
        boxes.forEach((b, i) => {
          ring(b);
          sides[b.x + b.width / 2 < mid ? 'L' : 'R'].push({ n: i + 1, b, cy: b.y + b.height / 2 });
        });
        const GAP = 25;
        const top = crop.y + 13;
        const bottom = crop.y + crop.height - 13;
        for (const [side, list] of Object.entries(sides)) {
          list.sort((a, b) => a.cy - b.cy);
          let prev = -Infinity;
          for (const it of list) prev = it.y = Math.max(it.cy, prev + GAP, top);
          // Past the bottom: pull the column up, keeping the spacing.
          for (let k = list.length - 1; k >= 0; k--) {
            const limit = k === list.length - 1 ? bottom : list[k + 1].y - GAP;
            if (list[k].y > limit) list[k].y = limit;
          }
          const bx = side === 'L' ? crop.x + 16 : crop.x + crop.width - 16;
          const out = side === 'L' ? 1 : -1;
          for (const it of list) {
            const tx = side === 'L' ? it.b.x - 2 : it.b.x + it.b.width + 2;
            const knee = side === 'L' ? Math.max(bx + 16, Math.min(tx - 8, focus.x - 6)) : Math.min(bx - 16, Math.max(tx + 8, focus.x + focus.width + 6));
            const d = `M ${bx + out * 11} ${it.y} L ${knee} ${it.y} L ${tx} ${it.cy}`;
            line(d, 'rgba(0,0,0,.55)', 3.2);
            line(d, AMBER, 1.3);
            badge(it.n, bx - 11, it.y - 11);
          }
        }
      }
      document.body.append(layer);
    },
    { boxes: found.map((f) => f.box), view: close ? CLOSE_VIEW : VIEW, close },
  );
  return found;
}

/** Shows or hides the numbers, so one state gives a clean picture and a numbered one. */
const overlay = (page, on) => page.evaluate((show) => {
  const layer = document.getElementById('cm-overlay');
  if (layer) layer.style.display = show ? '' : 'none';
}, on);

/** Where each jump target is on screen: a plain box, or nothing when it does not show. */
const measure = (page, jumps) => page.evaluate((list) => list.map(({ sel }) => {
  const el = document.querySelector(sel);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return r.width < 2 || r.height < 2 ? null : { x: r.left, y: r.top, width: r.width, height: r.height };
}), jumps);

/** A box on screen as fractions of the clean picture, cut to its edges: [x, y, w, h]. */
function fraction(box, frame) {
  const x1 = Math.max(box.x, frame.x);
  const y1 = Math.max(box.y, frame.y);
  const x2 = Math.min(box.x + box.width, frame.x + frame.width);
  const y2 = Math.min(box.y + box.height, frame.y + frame.height);
  const r = (n) => Math.round(n * 1e4) / 1e4;
  return [r((x1 - frame.x) / frame.width), r((y1 - frame.y) / frame.height), r(Math.max(0, x2 - x1) / frame.width), r(Math.max(0, y2 - y1) / frame.height)];
}

async function main() {
  if (flag('--page-only')) {
    await writeOutputs(JSON.parse(readFileSync(LAYOUT, 'utf8')));
    return;
  }
  mkdirSync(IMG_DIR, { recursive: true });
  const layout = { generated: new Date().toISOString().slice(0, 10), states: {} };
  const demo = await startDemo();
  const wantRadio = !flag('--no-radio') && (!only || only.includes('radio-fm'));
  const companion = wantRadio ? await startCompanion() : undefined;
  const browser = await chromium.launch({
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'],
  });
  try {
    for (const state of STATES) {
      if (only && !only.includes(state.id)) continue;
      if (state.needs === 'companion' && !companion) continue;
      console.log(`${state.id}: ${state.title}`);
      // Every picture at twice the pixels, so it stays sharp on a high-density screen and when opened full size.
      const page = await browser.newPage({ viewport: state.close ? CLOSE_VIEW : VIEW, deviceScaleFactor: 2 });
      await state.init?.(page);
      await page.goto(state.needs === 'companion' ? companion.url : `${demo.url}${state.query ?? '?fresh&autopilot=0'}`);
      await state.setup(page);
      // The real coast behind the glass, not the low-poly scene the demo draws. A habitat keeps its own stage.
      if (state.scene !== 'world') await page.addStyleTag({ content: `.scene-canvas,.scene-fallback{visibility:hidden}.scene{background:#05070c url("${BACKDROP}") center / cover no-repeat}` });
      // The demo's own pill and panel aren't part of the product, and a click leaves a focus ring.
      await page.evaluate(() => {
        for (const el of document.querySelectorAll('.demo-panel, .demo-pill')) el.style.display = 'none';
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      });
      let close;
      if (state.close) {
        const focus = await page.locator(state.close).first().boundingBox();
        const x = Math.max(0, focus.x - CLOSE_PAD.x);
        const y = Math.max(0, focus.y - CLOSE_PAD.y);
        const crop = { x, y, width: Math.min(CLOSE_VIEW.width, focus.x + focus.width + CLOSE_PAD.x) - x, height: Math.min(CLOSE_VIEW.height, focus.y + focus.height + CLOSE_PAD.y) - y };
        close = { crop, focus };
      }
      const marked = await mark(page, state.items, close);
      // The clean picture first: the page draws its own hotspots on it, and crops each control from it.
      // A close-up's clean picture is the screen alone, with a little air.
      const view = state.close ? CLOSE_VIEW : VIEW;
      const frame = close
        ? (() => {
            const x = Math.max(0, close.focus.x - CLEAN_PAD);
            const y = Math.max(0, close.focus.y - CLEAN_PAD);
            return { x, y, width: Math.min(view.width, close.focus.x + close.focus.width + CLEAN_PAD) - x, height: Math.min(view.height, close.focus.y + close.focus.height + CLEAN_PAD) - y };
          })()
        : { x: 0, y: 0, ...view };
      const jumpBoxes = state.jumps ? await measure(page, state.jumps) : [];
      const cleanFile = `${state.id}-clean.jpg`;
      await overlay(page, false);
      // A close-up is shown wider than it is on the dash, so its clean picture is drawn at twice the
      // usual pixels to the inch; the numbered one keeps the usual two.
      if (close) {
        const cdp = await page.context().newCDPSession(page);
        const density = (scale) => cdp.send('Emulation.setDeviceMetricsOverride', { ...view, deviceScaleFactor: scale, mobile: false }).then(() => page.waitForTimeout(400));
        await density(CLEAN_SCALE);
        const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 86, clip: { ...frame, scale: 1 } });
        writeFileSync(join(IMG_DIR, cleanFile), Buffer.from(data, 'base64'));
        await density(2);
        await cdp.detach();
      } else {
        await page.screenshot({ path: join(IMG_DIR, cleanFile), type: 'jpeg', quality: 84 });
      }
      await overlay(page, true);
      // Close-ups of the screen are flat UI: PNG. Whole views have the coast photo behind them: JPEG, a tenth the size.
      const file = `${state.id}.${close ? 'png' : 'jpg'}`;
      await page.screenshot({ path: join(IMG_DIR, file), ...(close ? { clip: close.crop } : { type: 'jpeg', quality: 88 }) });
      const size = close ? { width: Math.round(close.crop.width * 2), height: Math.round(close.crop.height * 2) } : { width: VIEW.width * 2, height: VIEW.height * 2 };
      layout.states[state.id] = {
        image: `images/controls/${file}`,
        ...size,
        clean: `images/controls/${cleanFile}`,
        cleanWidth: Math.round(frame.width * (close ? CLEAN_SCALE : 2)),
        cleanHeight: Math.round(frame.height * (close ? CLEAN_SCALE : 2)),
        // By the item's place in states.mjs: an item with no box did not show, and is left out of the key.
        boxes: state.items.map((item) => {
          const hit = marked.find((m) => m.name === item.name && m.sel === item.sel && m.world === item.world);
          return hit ? fraction(hit.box, frame) : null;
        }),
        jumps: (state.jumps ?? []).map((j, i) => (jumpBoxes[i] ? { to: j.to, name: j.name, box: fraction(jumpBoxes[i], frame) } : null)).filter(Boolean),
      };
      await page.close();
    }
  } finally {
    await browser.close();
    demo.child.kill();
    await companion?.stop();
  }
  if (only) {
    // Keep the other screens' boxes; a screen shot again brings its own.
    const before = JSON.parse(readFileSync(LAYOUT, 'utf8'));
    layout.states = { ...before.states, ...layout.states };
    layout.generated = before.generated;
    writeFileSync(LAYOUT, `${JSON.stringify(layout)}\n`);
    console.log('--only: pictures and their boxes updated, page left as it was (run --page-only to write it)');
    return;
  }
  if (!companion) console.warn('No FM picture (--no-radio): the page leaves FM out');
  writeFileSync(LAYOUT, `${JSON.stringify(layout)}\n`);
  console.log(`wrote ${LAYOUT}`);
  await writeOutputs(layout);
}

/** The states as the page wants them: each with its pictures, and only the items that showed, with their boxes. */
function fromLayout(layout) {
  const done = [];
  for (const state of STATES) {
    const shot = layout.states[state.id];
    if (!shot) continue;
    const items = state.items.map((item, i) => ({ ...item, box: shot.boxes[i] })).filter((item) => item.box);
    done.push({ ...state, ...shot, items });
  }
  return done;
}

/** Writes the page and every other form of it from the pictures and boxes on disk. */
async function writeOutputs(layout) {
  const done = fromLayout(layout);
  const { generated } = layout;
  writeFileSync(CATALOGUE, `${JSON.stringify(catalogue(done, generated), null, 2)}\n`);
  console.log(`wrote ${CATALOGUE}`);
  await writeForms(done, { generated, root: ROOT, pdf: !flag('--no-pdf'), artifact: value('--artifact') });
}

/** The readouts as data: each with the fields a world hears and every numbered place the car (or a habitat) shows it. */
function catalogue(done, generated) {
  const places = new Map([...IDS].map((id) => [id, []]));
  for (const state of done) {
    state.items.forEach((item, i) => {
      for (const id of item.ids ?? []) places.get(id).push({ screen: state.id, n: i + 1, name: item.name });
    });
  }
  return {
    about: 'VibeHabitat readouts by stable ID. `world`: the fields a pack world hears (worldProtocol.ts; state.* is the render state). `in`: how each habitat shows it on its stage. `places`: where the Cockpit Map numbers it.',
    generated,
    habitats: HABITATS,
    families: FAMILIES,
    readouts: READOUTS.map((r) => ({ ...r, places: places.get(r.id) })),
  };
}

/** Every ID a control is tagged with must be in readouts.mjs. */
for (const state of STATES) {
  for (const item of state.items) {
    for (const id of item.ids ?? []) if (!IDS.has(id)) throw new Error(`${state.id} › ${item.name}: no readout ${id} in readouts.mjs`);
    if (!item.ids) throw new Error(`${state.id} › ${item.name}: no ids (use [] for a part of the car with nothing to read)`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
