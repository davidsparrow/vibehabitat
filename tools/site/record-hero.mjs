// Records the website's hero clip from the real extension: a clean VS Code (Extension Development
// Host) plays the video tour in tour mode, a short Claude Code session goes through the real hook
// script, the car drives, pulls over when Claude asks to run a command, and drives on once it is
// approved. Frames come from Chrome's screencast, so the clip plays at the speed it happened.
//
//   npm run build && node tools/site/record-hero.mjs --footage <dir with footage.json> --out <dir>
//
// Writes <out>/frames/*.jpg, <out>/frames.txt (an ffmpeg concat list with each frame's duration)
// and <out>/marks.json (seconds from the start at which the car stopped and drove on, and where the
// editor sits in the frame). tools/site/make-media.sh turns that into the site's video, poster and GIF.
// Needs the Playwright dev dependency and VS Code at /Applications. The user-data-dir must be short.
import { _electron as electron } from '@playwright/test';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const arg = (name, fallback) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : fallback);
const ext = resolve(arg('--ext', join(dirname(fileURLToPath(import.meta.url)), '..', '..')));
const out = resolve(arg('--out', '/tmp/vibehabitat-hero'));
const footage = resolve(arg('--footage', ''));
const driveSeconds = Number(arg('--drive', '7'));
const stopSeconds = Number(arg('--stop', '5'));
const resumeSeconds = Number(arg('--resume', '5'));
if (!existsSync(join(footage, 'footage.json'))) {
  console.error('--footage: a folder with a footage.json is needed');
  process.exit(1);
}
const manifest = JSON.parse(readFileSync(join(footage, 'footage.json'), 'utf8'));
const userData = '/tmp/vhud-hero';
const home = '/tmp/vhhome-hero';
const project = '/tmp/vhproj';
rmSync(join(out, 'frames'), { recursive: true, force: true });
mkdirSync(join(out, 'frames'), { recursive: true });
mkdirSync(project, { recursive: true });
mkdirSync(join(userData, 'User'), { recursive: true });
writeFileSync(
  join(userData, 'User', 'settings.json'),
  JSON.stringify(
    {
      'vibehabitat.footage.dir': footage,
      // Port 0: a free port, so a VibeHabitat already running in the user's own VS Code keeps its own.
      'vibehabitat.companion.port': 0,
      // A quiet window: no sidebars, no chat, nothing on the title bar but the title.
      'workbench.activityBar.location': 'hidden',
      'workbench.secondarySideBar.defaultVisibility': 'hidden',
      'chat.disableAIFeatures': true,
      'chat.commandCenter.enabled': false,
      'window.commandCenter': false,
      'workbench.layoutControl.enabled': false,
      'workbench.startupEditor': 'none',
      'workbench.tips.enabled': false,
      'editor.minimap.enabled': false,
    },
    null,
    2,
  ),
);

const app = await electron.launch({
  executablePath: '/Applications/Visual Studio Code.app/Contents/MacOS/Code',
  args: [`--user-data-dir=${userData}`, '--extensions-dir=/tmp/vhext-hero', `--extensionDevelopmentPath=${ext}`, '--disable-workspace-trust', '--skip-welcome', '--skip-release-notes', '--disable-updates', '--new-window', project],
  env: { ...process.env, VIBEHABITAT_HOME: home },
  timeout: 60000,
});
const win = await app.firstWindow({ timeout: 60000 });
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
// Fill the screen, so the tour gets as many pixels as the display has.
await app.evaluate(({ BrowserWindow, screen }) => {
  const w = BrowserWindow.getAllWindows()[0];
  w.setBounds(screen.getPrimaryDisplay().workArea);
});
await win.waitForTimeout(8000);
// Close the side bar if the window opened with one.
await win.keyboard.press('F1');
await win.waitForTimeout(600);
await win.keyboard.type('View: Close Primary Side Bar');
await win.waitForTimeout(600);
await win.keyboard.press('Enter');
await win.waitForTimeout(800);
await win.keyboard.press('F1');
await win.waitForTimeout(800);
await win.keyboard.type('VibeHabitat: Open Tour');
await win.waitForTimeout(800);
await win.keyboard.press('Enter');
let frame;
for (let i = 0; i < 60 && !frame; i++) {
  await win.waitForTimeout(1000);
  for (const f of win.frames()) {
    try {
      if (await f.locator('#vibehabitat').count()) {
        frame = f;
        break;
      }
    } catch {}
  }
}
if (!frame) {
  log('no app frame');
  await win.screenshot({ path: join(out, 'noframe.png') });
  await app.close();
  process.exit(1);
}
const booked = await frame.evaluate(async () => {
  const app = window.vibehabitat;
  for (let i = 0; i < 40 && !app.catalog; i++) await new Promise((r) => setTimeout(r, 250));
  const pack = app.catalog?.packs.find((p) => p.title === 'California Coast');
  if (!pack) return false;
  app.send({ type: 'endJourney' });
  app.send({ type: 'startJourney', packId: pack.id, scope: 'day-trip', objective: 'Ship the landing page' });
  app.close();
  app.setMode('tour');
  return true;
});
if (!booked) {
  log('no California Coast pack');
  await app.close();
  process.exit(1);
}

const state = () =>
  frame.evaluate(() => {
    const root = document.querySelector('#vibehabitat');
    const vids = [...document.querySelectorAll('.scene-video')];
    const v = vids.find((x) => x.classList.contains('top')) ?? vids.find((x) => x.classList.contains('on'));
    return {
      world: root?.dataset.world,
      stopped: root?.classList.contains('stopped'),
      clip: (v?.getAttribute('src') ?? '').split('/').pop()?.split('?')[0],
      t: v ? +v.currentTime.toFixed(2) : undefined,
      rate: v ? +v.playbackRate.toFixed(2) : undefined,
      paused: v?.paused,
      ready: v?.readyState,
    };
  });
const hook = (payload) =>
  new Promise((done) => {
    const p = spawn(process.execPath, [join(ext, 'bin', 'vibehabitat-hook.js')], { env: { ...process.env, VIBEHABITAT_HOME: home, VIBEHABITAT_URL: '', VIBEHABITAT_TOKEN: '' }, stdio: ['pipe', 'ignore', 'ignore'] });
    p.on('close', done);
    p.stdin.end(JSON.stringify({ session_id: 'hero', cwd: project, ...payload }));
  });
const waitFor = async (what, test, seconds) => {
  for (let i = 0; i < seconds * 4; i++) {
    const s = await state();
    if (test(s)) return { ok: true, ...s };
    await win.waitForTimeout(250);
  }
  log('timed out waiting for', what, JSON.stringify(await state()));
  return { ok: false };
};

const playing = await waitFor('the video world', (s) => s.world === 'video' && s.ready >= 2 && !s.paused && s.t > 1, 40);
if (!playing.ok) {
  await win.screenshot({ path: join(out, 'notplaying.png') });
  await app.close();
  process.exit(1);
}
await hook({ hook_event_name: 'SessionStart' });
await hook({ hook_event_name: 'UserPromptSubmit' });
await hook({ hook_event_name: 'PreToolUse', tool_name: 'Edit', tool_use_id: 'toolu_hero_1' });
const driving = await waitFor('the drive', (s) => !s.stopped && manifest.cruise.includes(s.clip) && s.rate > 1 && s.t > 2, 40);
if (!driving.ok) {
  await app.close();
  process.exit(1);
}
// Let the drive settle (the dissolve from the parked clip, the speed coming up) before recording.
await win.waitForTimeout(4000);

// Where the editor (the tour's webview) sits in the window, in device pixels, for the crop.
const scale = await win.evaluate(() => window.devicePixelRatio);
const box = await win.evaluate(() => {
  const el = [...document.querySelectorAll('iframe, .webview')].map((e) => e.getBoundingClientRect()).sort((a, b) => b.width * b.height - a.width * a.height)[0];
  return el ? { x: el.x, y: el.y, width: el.width, height: el.height } : undefined;
});

const cdp = await win.context().newCDPSession(win);
const frames = [];
let n = 0;
let t0;
cdp.on('Page.screencastFrame', async ({ data, metadata, sessionId }) => {
  const name = `f${String(n++).padStart(5, '0')}.jpg`;
  writeFileSync(join(out, 'frames', name), Buffer.from(data, 'base64'));
  t0 ??= metadata.timestamp;
  frames.push({ name, at: metadata.timestamp - t0 });
  try {
    await cdp.send('Page.screencastFrameAck', { sessionId });
  } catch {}
});
await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 4000, maxHeight: 4000, everyNthFrame: 1 });
const started = Date.now();
const since = () => (Date.now() - started) / 1000;

await win.waitForTimeout(driveSeconds * 1000);
const marks = { stopAsked: since() };
await hook({ hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_use_id: 'toolu_hero_2' });
await hook({ hook_event_name: 'PermissionRequest', tool_name: 'Bash', tool_use_id: 'toolu_hero_2' });
const stopped = await waitFor('the stop clip', (s) => s.stopped && s.clip === manifest.stop && s.ready >= 2, 20);
marks.stopped = since();
await win.waitForTimeout(stopSeconds * 1000);
marks.approved = since();
await hook({ hook_event_name: 'PostToolUse', tool_name: 'Bash', tool_use_id: 'toolu_hero_2' });
await hook({ hook_event_name: 'PreToolUse', tool_name: 'Edit', tool_use_id: 'toolu_hero_3' });
const resumed = await waitFor('the drive again', (s) => !s.stopped && manifest.cruise.includes(s.clip) && s.rate > 1, 20);
marks.resumed = since();
await win.waitForTimeout(resumeSeconds * 1000);
await cdp.send('Page.stopScreencast');
marks.end = since();
await win.waitForTimeout(500);

// An ffmpeg concat list: each frame held until the next one arrived.
const lines = [];
for (let i = 0; i < frames.length; i++) {
  const next = frames[i + 1]?.at ?? frames[i].at + 1 / 30;
  lines.push(`file 'frames/${frames[i].name}'`, `duration ${Math.max(0.001, next - frames[i].at).toFixed(4)}`);
}
lines.push(`file 'frames/${frames.at(-1).name}'`);
writeFileSync(join(out, 'frames.txt'), lines.join('\n') + '\n');
const result = { frames: frames.length, seconds: frames.at(-1).at, fps: +(frames.length / frames.at(-1).at).toFixed(1), scale, editor: box, marks, ok: { stopped: stopped.ok, resumed: resumed.ok } };
writeFileSync(join(out, 'marks.json'), JSON.stringify(result, null, 2));
log(JSON.stringify(result));
await hook({ hook_event_name: 'SessionEnd' });
await app.close();
process.exit(stopped.ok && resumed.ok ? 0 : 1);
