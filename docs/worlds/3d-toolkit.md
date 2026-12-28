# A 3D toolkit for worlds

What to build the next worlds with. In December 2026 we went through a list of twenty repositories that "turn Claude into the whole crew", plus a Blender workflow, asking one thing of each: would it make a VibeHabitat world richer, finer and more worth watching? Then we built [Watchworks](../../prototypes/watchworks/README.md) with the ones we picked.

## The answer

**Model in Blender, from code, without its window. Play it live in three.js. Finish it with `postprocessing` and `n8ao`.**

- **Blender, as a Python package** (`pip install bpy`). Chamfered edges, real gear teeth, bridges, pipework: detail that is painful to write by hand in three.js. The whole Watchworks hall, 224,000 triangles, is one script that runs in about 15 seconds with no window and no MCP.
- **three.js** was already here. Instancing draws 33 of each watch part at the cost of one.
- **[postprocessing](https://github.com/pmndrs/postprocessing)** (from the list) and **[n8ao](https://github.com/N8python/n8ao)** (not on it): glow, depth of field, film tone, and the contact shadows that make parts look like they touch.

## What a world's sandbox refuses

These were measured, by running a probe under the display's own policies (`webviewCsp` and `companionCsp`), and they rule things out whatever their quality:

| | In a world | So |
| --- | --- | --- |
| WebGL 2 | works | |
| WebAssembly | **blocked** | No Rapier. No Draco or Meshopt decoding either, so shrink a GLB with `quantize`, which needs no decoder |
| `fetch()` of a `blob:` URL | **blocked** | three.js can't load textures packed in a GLB. Paint them on a canvas, or load an image file with `asset()` and `createImageBitmap` |
| `eval` | **blocked** | |
| Workers from a `blob:` | work | |

**The demo server sends no policy**, so a world that breaks these rules looks fine in `npm run demo` and fails in VS Code and the companion. Try a 3D world in the companion before you trust it: copy the pack to `~/.vibehabitat/packs/<id>/` and run `node dist/cli.js`.

Allowing WebAssembly would take `'wasm-unsafe-eval'` in both policies. A world has not needed physics yet: a line where "everything just fits" is keyframes and arithmetic, and it can't drift or jam.

## The twenty

| Repository | Licence | For worlds | For the video tours and the site |
| --- | --- | --- | --- |
| three.js | MIT | **Use** (already do) | |
| postprocessing | Zlib | **Use** | |
| MCP for Blender (`blender-mcp`) | GPL-3.0 since 2.4.0; MIT before | Handy, not needed. Good for shaping one hero model by eye, on a computer with Blender open | Same |
| Blender Skills | MIT | A few of the 95 are worth reading: `hard-surface`, `procedural-modeling`, `export-pipeline`. They are short checklists. Don't install all of them | Same |
| Tone.js | MIT | Later. The display already plays the ambience a manifest names; a ticking, pressing hall could do more. Not tried in the frame | |
| Rapier | Apache-2.0 | **No**: WebAssembly | |
| LYGIA | Prosperity (non-commercial) or a paid Patron licence | **No**: packs are meant to be sold one day | **No** |
| GSAP | Its own "no charge" licence, not open source | No need: a world moves by the session's clock, not a timeline | Fine on the site, after reading the terms |
| Theatre.js | Apache-2.0; its editor is AGPL | No: last release May 2024 | Possible for camera moves |
| React Three Fiber | MIT | No: React for a page with one canvas | |
| HyperFrames | Apache-2.0 | | **Worth a try** for launch films: HTML in, video out |
| FFmpeg | LGPL/GPL | | Already used by `tools/footage` |
| Remotion, Remotion Skills | Free up to 3 employees, then paid | | HyperFrames does the same job with no such limit |
| Manim, MoviePy | MIT | | No need |
| Motion Design Skill, Motion Skills | MIT | About interfaces and titles, not places | For the site, maybe |
| Claude Code, Agent Skills | | Already here | |

Licences and versions were read from each repository or its npm page on 26 December 2026. Only the ones marked **Use**, Rapier and Blender were run.

## The Blender workflow

The `…-blender` skill makes rendered video shots, 4K and 4 to 8 seconds long, by driving Blender through an MCP server called "Scales". It doesn't make worlds: its output is an MP4, which can't react to a session. We also couldn't find that server, and its tools (`setup_shot`, `finish_look`, `check_in_frame`) are not the ones MCP for Blender has.

Its craft is good, and Watchworks uses it:

- **Prove one still before anything long.** `shots.mjs` is that step.
- **A filmed scene, not a demo on black**: a lit hall, one clear key light, a rim, thin haze.
- **The exploded view** (its recipe L1.3) became the great movement.
- **The camera always moves, slowly**, except where our own rule wins: it holds still when the session stops.

It would suit the site's hero film and video Journey Packs, rewritten to use Blender as a Python package.

## Where to go next

1. Run Watchworks on two or three real machines. The look is settled; the cost is not.
2. If it holds up, it is what the Widget Factory was a sketch for.
3. Move what the two 3D worlds share (the composer, quality tiers, the picture rig) into one place. The second one is below.

## The second one: the Harvest Garden

The built-in [Harvest Garden](../../packs/harvest-garden/3d/README.md) followed by the same route, and is the first 3D world to ship. What it adds to the lessons above:

- **One pack, two ways to draw it.** `world/boot.js` opens the 3D garden where there is a graphics chip and the flat one where there isn't, and swaps them mid-journey if 3D can't keep up. A world that needs a good machine can do the same; nobody should have to read a warning.
- **Give each thing its own clock.** Seeded traits, a spring each, a delay before noticing anything. It is cheap (0.2 ms a frame for the whole garden), and a test can measure it.
- **Blender writes painted colours only for materials that read them.** Wire a Color Attribute node into each material, or every part arrives white.
- **Don't change `renderer.shadowMap.type` while running.** Materials compiled for the old type stop drawing, and only their shadows are left. Change the shadow map's size instead, and redraw it at once: a new, empty map breaks them the same way.
- **Start in small steps, and keep saying so.** Compiling every shader in one frame can take a slow machine more than the six silent seconds after which the display gives a world up. Compile with `compileAsync` where the browser can do it on the side (with the composer's input buffer as the render target, or three.js compiles a second set later), then draw everything once, a few things at a time and very small, sending stats in between. See `warm()` in the garden's `src/main.js`.
