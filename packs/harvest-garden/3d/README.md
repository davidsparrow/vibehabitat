# The Harvest Garden in 3D

A walled garden the size of a table, modelled in Blender and played live in three.js. It is the same world as the flat garden (`../world/garden.js`) and the same pack: the page looks at the computer and opens the one that suits it.

![The garden at midday, half grown, the old tree in blossom](../../../docs/images/harvest-garden-3d.jpg)

## Which one a computer gets

`../world/boot.js` decides, and nobody has to choose:

| | |
| --- | --- |
| A graphics chip with WebGL 2 | 3D |
| No WebGL 2, or a processor standing in for a graphics chip | Flat |
| **Low GPU mode** on (in Settings) | Flat, from that moment; off again, 3D |
| 3D falls behind | It lowers its own detail, up to three times |
| Still under 20 frames a second at the least detail | Flat, on the spot, and for a week on that machine |
| 3D fails to load, or the graphics chip drops it | Flat, for that session |

Whichever takes over hears everything the other knew, so the journey, the crew and the jars carry on.

## What you see

| Session | In the garden |
| --- | --- |
| Journey progress | Six beds come up one after another; the old tree leafs, blossoms and fruits |
| Agents | A gardener each, in at the gate and out of it. The hat band and scarf take the colour of the agent's job; a crew wears one colour of apron |
| Tool calls | Edit digs, read looks through a glass, search shades its eyes, a command waters, web takes a robin on the hand, delegate waves someone in, plan reads a seed packet |
| Tests running | A shower drifts from bed to bed; a rainbow when they pass |
| Problems open | Purple beetles on the plants, which fly off when it is mended |
| Finished agents | They rest: on the bench, against the tree, on the edge of a bed |
| Waiting for you / blocked | The light goes down, the lanterns in the tree turn amber / red, and the camera backs out to show them |
| Arrival | The harvest is picked, carted out of the gate, and one more jar goes on the shelf |

Variants: vegetables, flowers, orchard, night garden.

## Nothing moves in step

That is the point of it, and `test/harvest-garden.test.ts` measures it. It comes from `src/life.js`:

- **`dice`**: everything has its own seed, so its own size, lean, pace and habits.
- **`Mood`**: the garden stirs and stops as a whole, but each thing notices after its own delay and takes its own time.
- **`Stem`**: a spring for every plant, bough, fruit and lantern, each with its own pitch.
- **`Wind`** and **`Draught`**: gusts that travel across the lawn, and a little air of a thing's own, so that two apples on one bough part company.

When you add something, give it those before you give it a sine wave.

## Change it

| To change | Edit |
| --- | --- |
| The tree, the shed, the gardeners, the cat: anything hand-made | `blender/build.py`, then remodel (below) |
| A plant, or what a theme grows | `src/plants.js` |
| What a gardener does for a call, or between calls | `MOVES` in `src/gardeners.js` |
| Where things stand | `src/layout.js` |
| The light and the time of day | `src/light.js` |
| The camera, the lens, what a slow machine gives up | `src/main.js` |

`npm run build` bundles it with everything else. To see it, `npm run demo` or `npm run companion` on a computer with a graphics chip.

Remodelling needs no Blender window: Blender is a Python package. From this folder:

```bash
uv venv -p 3.13 .venv && uv pip install -p .venv/bin/python bpy==5.3.1 shapely
```

```bash
.venv/bin/python blender/build.py /tmp/garden.glb src/tree.json
```

```bash
npx @gltf-transform/cli@4 quantize /tmp/garden.glb ../world/garden.glb
```

## Look at it without a graphics chip

`shots.mjs` holds the garden in a chosen state and takes its picture, on any machine. From the repository's root:

```bash
node packs/harvest-garden/3d/shots.mjs --out /tmp/shots --only wide,night
```

`--cost` prints what each part costs to draw, `--zoom` looks closely at one thing, `--film` makes frames of a clip. The states are listed in the file.

A test that wants the 3D garden on software graphics sets `window.GARDEN_LAB = { tier: 3 }` before the page loads; see `e2e/worlds.spec.ts`.

## What it costs

At full detail a frame is about 460 draw calls and 1.8 million triangles, shadows included, and one step of the simulation takes about 0.2 ms. The pack adds 3.8 MB: the model is 2.7, the code 1.1. **Its frame rate on a real graphics chip has not been measured yet**: it was built on a machine that has none.
