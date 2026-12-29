// Try the painted Widget Factory in your own VS Code, on a real project:
//
//   npm run try:factory -- --footage <folder with the c-*-seamless.mp4 loops> --project <the project to work on>
//
// Puts packs/widget-factory/footage.json next to the loops, builds this checkout, and opens the project in a new
// VS Code window with this checkout as the extension. `vibehabitat.footage.dir` is set in a workspace file of its
// own (.vibehabitat-dev/factory.code-workspace), so neither your settings nor the project's change. The same file
// turns on the stop for a finished turn, so the office glows 10 quiet seconds after Claude finishes.
// Until the break loop exists, the waiting loop stands in for it. --no-open only prepares the files.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const arg = (name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : undefined);
const stop = (message) => {
  console.error(message);
  process.exit(1);
};
if (!arg('--footage') || !arg('--project')) stop('usage: npm run try:factory -- --footage <folder with the loops> --project <project folder>');
const footage = resolve(arg('--footage'));
const project = resolve(arg('--project'));
if (!existsSync(project)) stop(`--project: no folder ${project}`);

const manifest = JSON.parse(readFileSync(join(root, 'packs', 'widget-factory', 'footage.json'), 'utf8'));
if (!existsSync(join(footage, manifest.break))) {
  console.log(`No ${manifest.break} yet: the waiting loop stands in for the break.`);
  manifest.break = manifest.stop;
}
const missing = [...manifest.cruise, manifest.stop, manifest.arrival].filter((f) => !existsSync(join(footage, f)));
if (missing.length) stop(`--footage: ${footage} has no ${missing.join(', ')}`);
writeFileSync(join(footage, 'footage.json'), JSON.stringify(manifest, null, 2) + '\n');

const dev = join(root, '.vibehabitat-dev');
const workspace = join(dev, 'factory.code-workspace');
mkdirSync(dev, { recursive: true });
const settings = { 'vibehabitat.footage.dir': footage, 'vibehabitat.yourTurn.pullOver': true, 'vibehabitat.yourTurn.pullOverAfterSeconds': 10 };
writeFileSync(workspace, JSON.stringify({ folders: [{ path: project }], settings }, null, 2) + '\n');
console.log(`Footage:   ${join(footage, 'footage.json')}\nWorkspace: ${workspace}`);

if (!process.argv.includes('--no-open')) {
  if (spawnSync(process.execPath, [join(root, 'scripts', 'build.mjs')], { cwd: root, stdio: 'inherit' }).status !== 0) process.exit(1);
  const mac = '/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code';
  const { error, status } = spawnSync(existsSync(mac) ? mac : 'code', ['--new-window', `--extensionDevelopmentPath=${root}`, workspace], { stdio: 'inherit' });
  if (error || status) stop(`VS Code did not open (${error?.message ?? `exit ${status}`}).`);
  console.log('In the new window: F1 > "VibeHabitat: Open Tour", then book the Widget Factory.');
}
