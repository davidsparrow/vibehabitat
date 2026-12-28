// Bundles the 3D garden for the pack page:  node packs/harvest-garden/3d/build.mjs [outfile]
// `npm run build` does this too (scripts/build.mjs). To remodel the parts, see README.md.
import { build } from 'esbuild';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

/** The esbuild options for the bundle; scripts/build.mjs uses them with its own settings on top. */
export const options = {
  entryPoints: [join(here, 'src/main.js')],
  bundle: true,
  format: 'iife',
  target: ['chrome110', 'firefox115', 'safari16'],
};

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await build({ ...options, outfile: resolve(process.argv[2] ?? join(here, 'garden3d.js')), minify: true, legalComments: 'none', logLevel: 'info' });
}
