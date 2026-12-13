// Records one habitat for the website's hero montage from the real extension: a clean VS Code
// (Extension Development Host) opens the tour in Tour Mode on the pack and theme you name, a
// Claude Code session goes through the real hook script so the agent is at work, and Chrome's
// screencast records the window at about 30 fps.
//
//   npm run build && node tools/site/record-scene.mjs --pack "Harvest Garden" --variant vegetables \
//     --progress 0.8 --seconds 7 --out <dir>
//
// --progress starts the journey that far along (0..1), so a garden has grown or a colony is in
// sight: the first VS Code run books the journey and quits, the journey saved in the project's
// workspace state is moved on, and the second run resumes it. It is the extension's own saved
// journey, only further along, as it would be after a long session.
//
// Writes <out>/frames/*.jpg, <out>/frames.txt (an ffmpeg concat list with each frame's duration)
// and <out>/scene.json. tools/site/make-montage.sh cuts the scenes into the site's video.
// Needs the Playwright dev dependency, sqlite3 and VS Code in /Applications. The paths are short
// on purpose: VS Code's IPC socket path fails over 103 characters.
import { _electron as electron } from '@playwright/test';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const arg = (name, fallback) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : fallback);
const ext = resolve(arg('--ext', join(dirname(fileURLToPath(import.meta.url)), '..', '..')));
const out = resolve(arg('--out', '/tmp/vibehabitat-scene'));
const packTitle = arg('--pack', 'Harvest Garden');
const variantId = arg('--variant', '');
const scope = arg('--scope', 'coffee-run');
const progress = arg('--progress', '') === '' ? undefined : Number(arg('--progress', ''));
const seconds = Number(arg('--seconds', '7'));
const userData = '/tmp/vhud-scene';
const home = '/tmp/vhhome-scene';
const project = '/tmp/vhproj-scene';
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

for (const dir of [userData, home, project]) rmSync(dir, { recursive: true, force: true });
rmSync(join(out, 'frames'), { recursive: true, force: true });
mkdirSync(join(out, 'frames'), { recursive: true });
mkdirSync(project, { recursive: true });
mkdirSync(join(userData, 'User'), { recursive: true });
writeFileSync(
  join(userData, 'User', 'settings.json'),
  JSON.stringify(
    {
      // Port 0: a free port, so a VibeHabitat already running in the user's own VS Code keeps its own.
      'vibehabitat.companion.port': 0,
      // A quiet window, as for the hero clip: no sidebars, no chat, nothing on the title bar but the title.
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

const hook = (payload) =>
  new Promise((done) => {
    const p = spawn(process.execPath, [join(ext, 'bin', 'vibehabitat-hook.js')], { env: { ...process.env, VIBEHABITAT_HOME: home, VIBEHABITAT_URL: '', VIBEHABITAT_TOKEN: '' }, stdio: ['pipe', 'ignore', 'ignore'] });
    p.on('close', done);
    p.stdin.end(JSON.stringify({ session_id: 'scene', cwd: project, ...payload }));
  });

/** Opens VS Code full screen with the tour in Tour Mode, and returns the app, its window and the tour's frame. */
async function openTour() {
  const app = await electron.launch({
    executablePath: '/Applications/Visual Studio Code.app/Contents/MacOS/Code',
    args: [`--user-data-dir=${userData}`, '--extensions-dir=/tmp/vhext-scene', `--extensionDevelopmentPath=${ext}`, '--disable-workspace-trust', '--skip-welcome', '--skip-release-notes', '--disable-updates', '--new-window', project],
    env: { ...process.env, VIBEHABITAT_HOME: home },
    timeout: 60000,
  });
  const win = await app.firstWindow({ timeout: 60000 });
  await app.evaluate(({ BrowserWindow, screen }) => BrowserWindow.getAllWindows()[0].setBounds(screen.getPrimaryDisplay().workArea));
  await win.waitForTimeout(8000);
  const run = async (command) => {
    await win.keyboard.press('F1');
    await win.waitForTimeout(700);
    await win.keyboard.type(command);
    await win.waitForTimeout(700);
    await win.keyboard.press('Enter');
    await win.waitForTimeout(800);
  };
  await run('View: Close Primary Side Bar');
  await run('VibeHabitat: Open Tour');
  // A window that reopens a project can bring back an empty secondary side bar; hide it.
  const auxiliaryBarShown = () => win.evaluate(() => (document.querySelector('.part.auxiliarybar')?.getBoundingClientRect().width ?? 0) > 0);
  if (await auxiliaryBarShown()) await run('View: Toggle Secondary Side Bar Visibility');
  if (await auxiliaryBarShown()) console.warn('the secondary side bar is still showing');
  for (let i = 0; i < 60; i++) {
    for (const f of win.frames()) {
      try {
        if (await f.locator('#vibehabitat').count()) return { app, win, frame: f };
      } catch {}
    }
    await win.waitForTimeout(1000);
  }
  await win.screenshot({ path: join(out, 'noframe.png') });
  await app.close();
  throw new Error('no tour frame');
}

/** Books the journey in the open tour; false if the pack is not in the catalogue. */
const book = (frame) =>
  frame.evaluate(
    async ({ packTitle, variantId, scope }) => {
      const app = window.vibehabitat;
      for (let i = 0; i < 40 && !app.catalog; i++) await new Promise((r) => setTimeout(r, 250));
      const pack = app.catalog?.packs.find((p) => p.title === packTitle);
      if (!pack) return false;
      app.send({ type: 'endJourney' });
      app.send({ type: 'startJourney', packId: pack.id, ...(variantId ? { variantId } : {}), scope, objective: 'Ship the landing page' });
      app.close();
      app.setMode('tour');
      return true;
    },
    { packTitle, variantId, scope },
  );

if (progress !== undefined) {
  // First run: book the journey, let the extension save it, and quit.
  const first = await openTour();
  if (!(await book(first.frame))) throw new Error(`no pack titled ${packTitle}`);
  await first.win.waitForTimeout(4000);
  await first.app.close();
  // Move the saved journey on. The extension keeps it in the project's workspace state.
  const storage = join(userData, 'User', 'workspaceStorage');
  const db = readdirSync(storage).map((d) => join(storage, d, 'state.vscdb')).find((f) => existsSync(f) && execFileSync('sqlite3', [f, "select count(*) from ItemTable where key = 'vibehabitat.vibehabitat'"]).toString().trim() === '1');
  if (!db) throw new Error('no saved VibeHabitat workspace state');
  const state = JSON.parse(execFileSync('sqlite3', [db, "select value from ItemTable where key = 'vibehabitat.vibehabitat'"]).toString());
  const journey = state['vibehabitat.journey'];
  const record = journey && typeof journey.progress === 'number' ? journey : journey?.record;
  if (!record || typeof record.progress !== 'number') throw new Error(`no saved journey to move on: ${JSON.stringify(journey)?.slice(0, 300)}`);
  log(`saved journey at ${record.progress.toFixed(3)} (${record.phase}); moving it to ${progress}`);
  record.progress = progress;
  const value = JSON.stringify(state).replaceAll("'", "''");
  execFileSync('sqlite3', [db, `update ItemTable set value = '${value}' where key = 'vibehabitat.vibehabitat'`]);
}

const { app, win, frame } = await openTour();
if (progress === undefined) {
  if (!(await book(frame))) throw new Error(`no pack titled ${packTitle}`);
} else {
  await frame.evaluate(() => {
    const app = window.vibehabitat;
    app.close();
    app.setMode('tour');
  });
}
// An agent at work: a turn starts and an edit is under way.
await hook({ hook_event_name: 'SessionStart' });
await hook({ hook_event_name: 'UserPromptSubmit' });
await hook({ hook_event_name: 'PreToolUse', tool_name: 'Edit', tool_use_id: 'toolu_scene_1' });
let n = 1;
const busy = setInterval(() => {
  void hook({ hook_event_name: 'PostToolUse', tool_name: 'Edit', tool_use_id: `toolu_scene_${n}` }).then(() => hook({ hook_event_name: 'PreToolUse', tool_name: 'Edit', tool_use_id: `toolu_scene_${++n}` }));
}, 2500);
// Let the stage settle and the habitat come up to speed before recording.
await win.waitForTimeout(9000);
// Hands off: the tour's controls hide after 4 idle seconds, but a stray focus event in a fresh
// window can bring them back mid-take. Hold the idle look, as it is when nobody touches the mouse.
await frame.evaluate(() => {
  const root = document.querySelector('#vibehabitat');
  root.classList.add('idle');
  new MutationObserver(() => root.classList.contains('idle') || root.classList.add('idle')).observe(root, { attributes: true, attributeFilter: ['class'] });
});
const world = await frame.evaluate(() => ({ world: document.querySelector('#vibehabitat')?.dataset.world, stopped: document.querySelector('#vibehabitat')?.classList.contains('stopped') }));
log('recording', packTitle, JSON.stringify(world));

const cdp = await win.context().newCDPSession(win);
const frames = [];
let count = 0;
let t0;
cdp.on('Page.screencastFrame', async ({ data, metadata, sessionId }) => {
  const name = `f${String(count++).padStart(5, '0')}.jpg`;
  writeFileSync(join(out, 'frames', name), Buffer.from(data, 'base64'));
  t0 ??= metadata.timestamp;
  frames.push({ name, at: metadata.timestamp - t0 });
  try {
    await cdp.send('Page.screencastFrameAck', { sessionId });
  } catch {}
});
await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 4000, maxHeight: 4000, everyNthFrame: 1 });
await win.waitForTimeout(seconds * 1000);
await cdp.send('Page.stopScreencast');
await win.waitForTimeout(500);
clearInterval(busy);

const lines = [];
for (let i = 0; i < frames.length; i++) {
  const next = frames[i + 1]?.at ?? frames[i].at + 1 / 30;
  lines.push(`file 'frames/${frames[i].name}'`, `duration ${Math.max(0.001, next - frames[i].at).toFixed(4)}`);
}
lines.push(`file 'frames/${frames.at(-1).name}'`);
writeFileSync(join(out, 'frames.txt'), lines.join('\n') + '\n');
const result = { pack: packTitle, variant: variantId, progress, frames: frames.length, seconds: frames.at(-1).at, fps: +(frames.length / frames.at(-1).at).toFixed(1), ...world };
writeFileSync(join(out, 'scene.json'), JSON.stringify(result, null, 2));
log(JSON.stringify(result));
await hook({ hook_event_name: 'SessionEnd' });
await app.close();
