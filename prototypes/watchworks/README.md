# Watchworks

A prototype world, to answer one question: how good can a VibeHabitat world look if it is modelled in Blender and played live in three.js? It is not a built-in pack and nothing ships it. The study behind it is [docs/worlds/3d-toolkit.md](../../docs/worlds/3d-toolkit.md).

![The great movement half assembled over its dais, at golden hour](../../docs/images/watchworks.jpg)

A hall that builds watches while you work. Pallets index round the line, and in each pause every station does its one job: press the case, set the movement, weld, lay the dial, set the hands, press the crystal, scan, box. Over the dais a great movement hangs in an exploded view, and its fifteen pieces come home one by one as the journey goes on.

| Session | In the hall |
| --- | --- |
| Journey speed and stops | The line's pace; it halts where the car would stop |
| Agents (the first three) | A robot arm each; the ring on its wrist takes the colour of the agent's job |
| Tool calls | Sparks at the laser; that agent's ring flashes |
| Tests running | The scanner arch glows |
| Problems open | The scanner turns red and the watch is tossed in the bin |
| Journey progress | The great movement comes together |
| Arrival | The last piece is home and the whole movement runs |
| Waiting for you / blocked | The house lights go down, the beacons beside the movement blink amber / red, and the camera backs out to show them |

Variants: brass morning, golden hour, porcelain, night shift.

## See it

```bash
npm install && npm run build && node prototypes/watchworks/build.mjs
```

```bash
npm run demo -- --world ./prototypes/watchworks
```

Then open `http://127.0.0.1:5177/?world=dev&fresh`. `shots.mjs` takes pictures of it in chosen states without a display.

## Change it

| To change | Edit | Then |
| --- | --- | --- |
| A shape | `blender/build.py` | remodel (below), then `build.mjs` |
| A surface or a theme | `src/materials.js` | `build.mjs` |
| The light | `src/light.js` | `build.mjs` |
| What the line does | `src/line.js` | `build.mjs` |
| The great movement | `src/hero.js` | `build.mjs` |
| The camera, the lens, what a slow machine gives up | `src/main.js` | `build.mjs` |

Remodelling needs no Blender window: Blender is a Python package. From this folder:

```bash
uv venv -p 3.13 .venv && uv pip install -p .venv/bin/python bpy==5.3.1 shapely
```

```bash
.venv/bin/python blender/build.py /tmp/watchworks.glb
```

```bash
npx @gltf-transform/cli@4 quantize /tmp/watchworks.glb world/watchworks.glb
```

## What is not done

- **Never run on a real graphics card.** It was built and checked on software rendering. A frame is about a million triangles at full quality, shadows included. It steps down through four quality tiers until it keeps up, but only down, and nobody has measured where a laptop lands.
- Only the first three agents get an arm; the rest are not shown.
- It keeps nothing between sessions. Shipped boxes on the shelves would be the obvious thing.
- `highContrast` does nothing yet.
- Not run inside VS Code. It ran in the standalone companion, under that server's content security policy.
