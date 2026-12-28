// Opens a clean VS Code (Extension Development Host) with this checkout as the extension and
// `vibehabitat.footage.dir` set, runs "VibeHabitat: Open Tour", books a road pack, and reports whether
// the video tour plays in the webview: the video world is on the stage, the clip advances, few
// frames drop. Then it plays a short Claude Code session through the real hook script (a prompt,
// a tool call, a permission request, the tool finishing) and reports whether the video goes to
// the stop clip and comes back to the drive. Screenshots and JSON go to --out <dir>.
//
//   npm run build && node scripts/worlds/vscode-video-check.mjs --footage <dir with footage.json> --out /tmp/shots
//   (footage that names a pack: add --pack with that pack's title, e.g. --pack 'Widget Factory')
//
// Needs the Playwright dev dependency and VS Code at /Applications. The user-data-dir must be short.
import { _electron as electron } from '@playwright/test';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ext = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const arg = (name, fallback) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : fallback);
const out = arg('--out', '/tmp/vibehabitat-shots');
const packTitle = arg('--pack', 'California Coast');
const footage = resolve(arg('--footage', ''));
if (!existsSync(join(footage, 'footage.json'))) {
  console.error('--footage: a folder with a footage.json is needed');
  process.exit(1);
}
const manifest = JSON.parse(readFileSync(join(footage, 'footage.json'), 'utf8'));
const userData = '/tmp/vtud-video';
const home = '/tmp/vthome-video';
mkdirSync(out, { recursive: true });
mkdirSync('/tmp/vtproj', { recursive: true });
mkdirSync(join(userData, 'User'), { recursive: true });
// Port 0: a free port, so a VibeHabitat already running in the user's own VS Code keeps its own.
writeFileSync(join(userData, 'User', 'settings.json'), JSON.stringify({ 'vibehabitat.footage.dir': footage, 'vibehabitat.companion.port': 0 }, null, 2));

const app = await electron.launch({
  executablePath: '/Applications/Visual Studio Code.app/Contents/MacOS/Code',
  args: [`--user-data-dir=${userData}`, '--extensions-dir=/tmp/vtext-video', `--extensionDevelopmentPath=${ext}`, '--disable-workspace-trust', '--skip-welcome', '--skip-release-notes', '--disable-updates', '--new-window', '/tmp/vtproj'],
  env: { ...process.env, VIBEHABITAT_HOME: home },
  timeout: 60000,
});
const win = await app.firstWindow({ timeout: 60000 });
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const consoleLines = [];
win.on('console', (m) => { const t = m.text(); if (/vibehabitat|csp|content security|refused|blocked|video/i.test(t)) consoleLines.push(t.slice(0, 220)); });
await win.waitForTimeout(8000);
await win.keyboard.press('F1');
await win.waitForTimeout(800);
await win.keyboard.type('VibeHabitat: Open Tour');
await win.waitForTimeout(800);
await win.keyboard.press('Enter');
let frame;
for (let i = 0; i < 60 && !frame; i++) {
  await win.waitForTimeout(1000);
  for (const f of win.frames()) {
    try { if (await f.locator('#vibehabitat').count()) { frame = f; break; } } catch {}
  }
}
if (!frame) { log('no app frame'); await win.screenshot({ path: join(out, 'vscode-video-noframe.png') }); await app.close(); process.exit(1); }
// End any journey left from a previous run and book the pack by command, so every run starts the same way.
const booked = await frame.evaluate(async (title) => {
  const app = window.vibehabitat;
  for (let i = 0; i < 40 && !app.catalog; i++) await new Promise((r) => setTimeout(r, 250));
  const pack = app.catalog?.packs.find((p) => p.title === title);
  if (!pack) return false;
  app.send({ type: 'endJourney' });
  app.send({ type: 'startJourney', packId: pack.id, scope: 'day-trip', objective: 'video check' });
  app.close();
  return true;
}, packTitle);
if (!booked) { log(`no pack called ${packTitle}`); await app.close(); process.exit(1); }

const state = () =>
  frame.evaluate(() => {
    const root = document.querySelector('#vibehabitat');
    const vids = [...document.querySelectorAll('.scene-video')];
    const v = vids.find((x) => x.classList.contains('top')) ?? vids.find((x) => x.classList.contains('on'));
    const q = v?.getVideoPlaybackQuality?.();
    const snap = window.vibehabitat.snapshot;
    return {
      world: root?.dataset.world,
      stopped: root?.classList.contains('stopped'),
      behavior: snap?.motion.behavior,
      agents: snap?.agents?.length,
      clip: (v?.getAttribute('src') ?? '').split('/').pop()?.split('?')[0],
      scheme: (v?.getAttribute('src') ?? '').split(':')[0],
      t: v ? +v.currentTime.toFixed(2) : undefined,
      rate: v ? +v.playbackRate.toFixed(2) : undefined,
      paused: v?.paused,
      ready: v?.readyState,
      size: v ? [v.videoWidth, v.videoHeight] : undefined,
      frames: q?.totalVideoFrames,
      dropped: q?.droppedVideoFrames,
    };
  });

/** One Claude Code hook event through the real hook script, to the extension's own server. */
const hook = (payload) =>
  new Promise((done) => {
    const p = spawn(process.execPath, [join(ext, 'bin', 'vibehabitat-hook.js')], { env: { ...process.env, VIBEHABITAT_HOME: home, VIBEHABITAT_URL: '', VIBEHABITAT_TOKEN: '' }, stdio: ['pipe', 'ignore', 'ignore'] });
    p.on('close', done);
    p.stdin.end(JSON.stringify({ session_id: 'video-check', cwd: '/tmp/vtproj', ...payload }));
  });
const waitFor = async (what, test, seconds) => {
  for (let i = 0; i < seconds * 2; i++) {
    const s = await state();
    if (test(s)) return { ok: true, after: i / 2, ...s };
    await win.waitForTimeout(500);
  }
  return { ok: false, what, ...(await state()) };
};

const steps = {};
// Nothing has happened in the project yet, so the car is parked and the video shows a holding clip.
steps.playing = await waitFor('the video world playing', (s) => s.world === 'video' && s.ready >= 2 && !s.paused && s.t > 1, 30);
await hook({ hook_event_name: 'SessionStart' });
await hook({ hook_event_name: 'UserPromptSubmit' });
await hook({ hook_event_name: 'PreToolUse', tool_name: 'Edit', tool_use_id: 'toolu_check_1' });
steps.driving = await waitFor('the drive once Claude is working', (s) => !s.stopped && manifest.cruise.includes(s.clip) && s.rate > 0.9 && s.t > 3, 30);
await win.screenshot({ path: join(out, 'vscode-video-drive.png') });
await hook({ hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_use_id: 'toolu_check_2' });
await hook({ hook_event_name: 'PermissionRequest', tool_name: 'Bash', tool_use_id: 'toolu_check_2' });
steps.stopClip = await waitFor('the stop clip after a permission request', (s) => s.stopped && s.clip === manifest.stop && s.ready >= 2 && s.t > 0.5, 20);
await win.waitForTimeout(1500);
await win.screenshot({ path: join(out, 'vscode-video-stop.png') });
await hook({ hook_event_name: 'PostToolUse', tool_name: 'Bash', tool_use_id: 'toolu_check_2' });
await hook({ hook_event_name: 'PreToolUse', tool_name: 'Edit', tool_use_id: 'toolu_check_3' });
steps.resumed = await waitFor('the drive again after the approval', (s) => !s.stopped && manifest.cruise.includes(s.clip) && s.rate > 0.9, 20);
await frame.evaluate(() => window.vibehabitat.setMode('tour'));
await win.waitForTimeout(2500);
await win.screenshot({ path: join(out, 'vscode-video-tour.png') });
steps.end = await state();
const toasts = await frame.evaluate(() => Array.from(document.querySelectorAll('.toast')).map((t) => t.textContent).filter(Boolean));
const result = { at: new Date().toISOString(), pack: packTitle, footage, steps, toasts, console: consoleLines.filter((c) => !/AgentHostCustomization/.test(c)).slice(0, 20) };
log(JSON.stringify(result, null, 1));
writeFileSync(join(out, 'vscode-video.json'), JSON.stringify(result, null, 2));
await hook({ hook_event_name: 'SessionEnd' });
await app.close();
process.exit(steps.playing.ok && steps.driving.ok && steps.stopClip.ok && steps.resumed.ok ? 0 : 1);
