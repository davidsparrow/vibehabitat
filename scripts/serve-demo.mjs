// Serves dist/webview so the browser demo (simulated coding session) can be tried
// without VS Code:  npm run demo  →  http://127.0.0.1:5177/
//
// World creators: `npm run demo -- --world ./my-pack` also serves that pack folder at /dev-world/,
// and http://127.0.0.1:5177/?world=dev&fresh books it on the demo's simulated session.
//
// Video tour footage: `FOOTAGE=<folder with footage.json> npm run demo` serves that folder at /footage/
// (with byte ranges, so the video can seek), and http://127.0.0.1:5177/?footage=footage/footage.json plays it.
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist', 'webview');
const footage = process.env.FOOTAGE ? resolve(process.env.FOOTAGE) : undefined;
const port = Number(process.env.PORT || 5177);
const worldArg = process.argv.indexOf('--world');
const devWorld = worldArg >= 0 ? resolve(process.argv[worldArg + 1] ?? '') : process.env.VIBEHABITAT_WORLD ? resolve(process.env.VIBEHABITAT_WORLD) : undefined;
if (devWorld && !existsSync(join(devWorld, 'manifest.json'))) {
  console.error(`--world: no manifest.json in ${devWorld}`);
  process.exit(1);
}
if (footage && !existsSync(join(footage, 'footage.json'))) {
  console.error(`FOOTAGE: no footage.json in ${footage}`);
  process.exit(1);
}
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.map': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.woff2': 'font/woff2', '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime', '.glb': 'model/gltf-binary' };

function serve(req, res, base, rel) {
  const file = join(base, rel);
  if (!file.startsWith(base) || !existsSync(file) || !statSync(file).isFile()) {
    res.writeHead(404).end('Not found');
    return;
  }
  const size = statSync(file).size;
  const head = { 'content-type': types[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store', 'accept-ranges': 'bytes' };
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
  if (range && (range[1] || range[2])) {
    const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
    const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    if (start > end || start >= size) {
      res.writeHead(416, { 'content-range': `bytes */${size}` }).end();
      return;
    }
    res.writeHead(206, { ...head, 'content-range': `bytes ${start}-${end}/${size}`, 'content-length': end - start + 1 });
    createReadStream(file, { start, end }).pipe(res);
    return;
  }
  res.writeHead(200, { ...head, 'content-length': size });
  createReadStream(file).pipe(res);
}

createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  const rel = normalize(decodeURIComponent(url.pathname)).replace(/^([/\\])+/, '');
  if (devWorld && rel.startsWith('dev-world/')) return serve(req, res, devWorld, rel.slice('dev-world/'.length));
  if (footage && rel.startsWith('footage/')) return serve(req, res, footage, rel.slice('footage/'.length));
  serve(req, res, root, rel || 'index.html');
}).listen(port, '127.0.0.1', () => console.log(`VibeHabitat demo: http://127.0.0.1:${port}/${devWorld ? `?world=dev&fresh  (world pack: ${devWorld})` : footage ? `?footage=footage/footage.json  (footage: ${footage})` : ''}`));
