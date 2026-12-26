// Bundles the world and drops the helper in beside it:  node prototypes/watchworks/build.mjs
// (after `npm run build`, which makes the helper). To remodel the parts, see README.md.
import { build } from 'esbuild';
import { copyFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
await build({
  entryPoints: [join(here, 'src/main.js')],
  outfile: join(here, 'world/watchworks.js'),
  bundle: true,
  minify: true,
  format: 'iife',
  target: ['chrome110', 'firefox115', 'safari16'],
  legalComments: 'none',
  logLevel: 'info',
});
await copyFile(join(here, '../../sdk/world/dist/vibehabitat-world.js'), join(here, 'world/vibehabitat-world.js'));
