# Build your own world

A VibeHabitat **world** is what fills the stage above the dashboard. A tour is one kind of world: a drive. A world pack can be anything that moves, builds or processes while someone codes: a factory line, a garden growing toward harvest, a shipyard, an orbit. The display tells the world what the session is doing; the world draws. It never shows words: the HUD does that.

A world is a folder with a manifest and a web page. The display runs the page in a sandboxed frame (`sandbox="allow-scripts"`, no origin of its own) under the display's own content security policy, and talks to it over `postMessage`. Your page cannot read the editor, the project, the user's keys or the display's own page; it hears a redacted snapshot of the session and nothing else. That is what makes a world safe to install from a stranger.

## The folder

```
my-garden/
├── manifest.json          the Journey Pack manifest, with a "world" block
└── world/
    ├── index.html         your page
    ├── garden.js          your code
    ├── garden.css         your styles
    └── vibehabitat-world.js  the helper (copy it from sdk/world/dist, or from any built-in world pack)
```

`manifest.json` is a normal Journey Pack manifest (see [journey-packs.md](../journey-packs.md)) with `"type": "world"` and a `world` block:

```json
"world": { "html": "world/index.html", "protocol": 1 }
```

- `html`: your page, relative to the pack folder.
- `protocol`: the world protocol version the page speaks. It is `1` today. The display refuses a page that needs a newer protocol than it speaks.
- `origins` (optional): `https://` origins the page fetches from while it runs, if any. The display adds them to its content security policy and tells the user before the world runs. Leave it out and the page can reach nothing on the network, which is the normal case.

Variants are your themes. The Widget Factory makes nuts and bolts or skateboards; a garden could have seasons. When you publish a new theme, it is a manifest change, and the people who installed the pack get it for free.

## The page

Your `index.html` includes the helper and your code. Relative `<script src>`, `<link rel="stylesheet">` and `<img src>` inside the pack folder are inlined by the display when it loads the page, so they work. Anything else from the folder (sprite sheets, audio) you ask for with `asset()`.

```html
<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><link rel="stylesheet" href="garden.css"></head>
<body>
<canvas id="stage"></canvas>
<script src="vibehabitat-world.js"></script>
<script src="garden.js"></script>
</body>
</html>
```

```js
var canvas = document.getElementById('stage');
var vt = VibeHabitatWorld.connect({
  onInit:     function (init)  { /* init.manifest, init.prefs, init.mode, init.store */ },
  onState:    function (state) { /* progress, behavior, targetSpeed, timeOfDay, weather, variantId, worldKey */ },
  onSnapshot: function (snap)  { /* activity, motion, moments, alerts, agents, crew, beats, diagnostics, results */ },
  onEvent:    function (e)     { /* join, leave, status, tool, tool-end, talk: one agent, by e.tag */ },
  onPrefs:    function (prefs) { /* reducedMotion, lowGpu, fps, highContrast, ... */ },
  onMode:     function (mode)  { /* 'tour' | 'dashboard' | 'work' */ },
  onStart:    function () { /* begin drawing */ },
  onStop:     function () { /* stop drawing: the tab is hidden or the world is being swapped */ },
  onCapture:  function () { return canvas; },
});
// once a second, from your frame loop:
vt.sendStats({ fps: fps, pixelRatio: window.devicePixelRatio, speed: beltSpeedInMetresPerSecond });
// a file from your pack folder:
vt.asset('sprites.webp').then(function (blob) { /* createImageBitmap(blob) */ });
// keep something for next time (init.store, or vt.store):
vt.save({ jars: jars });
```

### What you hear

Four times a second the display sends the **render state** and the **snapshot**.

| From the state | Meaning |
| --- | --- |
| `progress` 0..1 | How far the journey has come. A world that "builds towards something" grows with this. |
| `behavior`, `targetSpeed` | How the car would move: `cruise` 1, `review` 0.8, `gentle` 0.65, `slow` 0.35, `checkpoint` 0.85, `approach` 0.6; `scenic-stop`, `pull-over`, `arrived`, `parked` are 0. Slow down and stop with it. |
| `timeOfDay`, `weather`, `variantId` | The variant's light and theme. |
| `worldKey` | Changes when the journey or variant changes: reset what you built. |

| From the snapshot | Meaning |
| --- | --- |
| `activity.state` | `IDLE`, `THINKING`, `ACTIVE`, `AGENT_ACTIVE`, `VERIFYING`, `WAITING_FOR_USER`, `WARNING`, `BLOCKED`, `COMPLETE`. |
| `activity.agentsWorking`, `agentActivity`, `toolCalls` | How many agents work, how hard, how many tools they call: workers, arms, sparks. |
| `crew` | Each agent, by its tag: its job, its status, the agent it works for and the kind of tool call it has in flight. One character each (see below). |
| `beats` | The last few seconds of tool calls starting and ending, and agents talking, numbered. `onEvent` hears each once. |
| `activity.warning`, `errorIntensity`, `diagnostics` | Problems open: a reject, a pest, smoke. Counts only, never text. |
| `activity.context`, `compacting` | How full the agent's context window is; a refuel. |
| `motion.stopped`, `stopReason` | The car is stopped and why: `waiting`, `blocked`, `your-turn`, `idle`, `refuel`. |
| `moments` | Every moment that holds, in signal-map order (see [signal-map.md](../signal-map.md)). |
| `alerts` | The kinds of alert that hold now: `question`, `plan`, `approval`, `turn`, `problem`, `build`, `pr`. Kinds only. |
| `results.test/build/lint` | `pass` or `fail`. |
| `journey.productiveMs`, `travelMs` | Time worked and time travelled. |

The snapshot never carries file names, diagnostics text, branch names, pull-request titles, the agent's words, an agent's name or id, a tool's name or what it was given, or any key. If you think you need them, you are building a dashboard, not a world; the HUD already is one.

### One character per agent

`crew` lists each agent the display knows about. Draw one character for each and keep it by its `tag`:

| Field | Meaning |
| --- | --- |
| `tag` | `a1`, `a2`…: the same for this agent in every snapshot and event while it is around. It says nothing about the agent, and no other agent ever gets it. |
| `parent` | The tag of the agent it works for. A crew agent (a sub-agent) has one; the agent you talk to (`role: 'copilot'`) has none. Put crew beside their lead. |
| `role` | `copilot`, or a crew agent's job: `nav` (planning), `eng`, `qa` (tests and review), `comms` (search and docs), `ops`, `crew`. Dress them for it. |
| `status` | `working`, `tool`, `waiting` (with `ask`: `question`, `plan`, `approval`), `idle`, `done`, `error`. |
| `tool` | The kind of tool call it has in flight, if any. |
| `since`, `talkedAt`, `compacting` | When its status began, when it last said something (never what), and whether it is compacting its context. |

A tool call comes as a kind, never as the tool: `edit`, `read`, `search`, `run` (a command), `web`, `delegate` (starting a crew agent), `plan`, or `other`. Most calls are over in less than a snapshot, so watch the beats, not just `tool`: give each call a second or so on screen, however quick it was.

`onEvent` turns the crew and beats into events, each heard once, in this order: agents that `join`; agents whose `status` changed (with `was`); each beat (`tool` and `tool-end` with `tool`, and `talk`); then agents that `leave`. Every event has the agent's `tag` and the agent as last heard of (`e.agent`); events come before `onSnapshot` for the same snapshot. `vt.crew` is the crew as of the last snapshot, by tag. In the Harvest Garden, an agent's gardener comes in at the gate on `join`, digs for an edit, waters for a command, takes a messenger bird for a web call, nods on `talk`, and walks out of the gate on `leave`.

Keep the quiet rule: an agent can make several calls a second. Let gestures be small, and hold still while the car is stopped, beats or not.

### Keep things between sessions

`vt.save(data)` keeps plain JSON for your world's next start, on this display or any other, whichever project is open: a garden's harvests, a factory's shipped crates, the names you gave your creatures. The next time the world starts, it is in `init.store` (and `vt.store`). `vt.save(null)` forgets it.

- At most 32 KB of JSON. `save` returns false, and keeps nothing, for more, or for something that isn't JSON.
- Save when something worth keeping changes, not every frame. The display passes on at most one save every two seconds (the latest), and the last one when the world is swapped out.
- It is your world's alone: no other pack can read it, and it never holds anything about the project, because your world never hears anything about the project.
- Two displays running your world at once each save their own; the last save wins.

### Map your world to the readouts

Every readout has a stable ID that names the information, not the widget: `agents.working` is the Agents dial in the car, the robot arms in the Widget Factory and the gardeners in the Harvest Garden. The [Cockpit Map](../site/vibehabitat-cockpit-map.md#one-set-of-readouts-many-habitats) has a table with one row per readout a world can show, and a column for each habitat. Before you draw, write your own column: for each row, what in your world shows it, or nothing, and leave it to the HUD. Keep `attention.stop` (hold still while `motion.stopped`) and let the HUD keep `attention.alerts`. [cockpit-readouts.json](../site/cockpit-readouts.json) has the same table as data: each ID with the fields a world hears (`state.*` is the render state, the rest the snapshot).

### The rules

1. **No words on the stage.** Not a label, not a counter, not a caption. The user reads the HUD; your world is what they feel. The one exception a world may make is a credit line for licensed art, small and at the bottom.
2. **Quiet while things go well.** The user's rule: "the less distractions the better, so users can just sit back and enjoy the scenery, only interrupted when their input is required." Cruising should be calm and regular. Save motion for a change of state.
3. **Slow down and stop with the car.** `targetSpeed` 0 means stopped: hold still, let the attention lamp blink. Nothing else.
4. **Keep your attention cue, and your characters, in view.** The frame can be any shape: a wide editor, a square split, a tall side panel. Scale your drawing to cover it and the edges are cut off; a lamp drawn near an edge disappears exactly when it matters. Work out what the frame shows and keep the cue inside it, and below the top 72 px, where the display keeps its top bar. Both reference worlds do this: see `LAMP_X` in `packs/harvest-garden/world/garden.js`. The same goes for whatever stands for an agent: a gardener working off the edge of a square panel might as well not be there, so keep the places where characters work, arrive and rest inside the frame, or follow them. (The flat Harvest Garden doesn't do this yet: in a square panel its gardeners can be out of sight. The 3D one moves its camera to follow them.)
5. **Honour `onStop`, hidden tabs and Work Mode.** Stop your frame loop on `onStop` and when `document.hidden`. In `mode === 'work'` draw almost nothing (a few frames a second at most). A world that keeps drawing fast in Work Mode is stopped by the display.
6. **Send stats once a second.** The display reads `speed` for its engine sound and `fps` for Settings, and takes six seconds of silence as a hang: it will give your world up and show the scenic drive instead.
7. **Say ready quickly.** `connect` posts `ready` as soon as it runs. A page that takes more than eight seconds to get there is given up.
8. **Stay in your folder.** Fetch nothing from the network unless you declared the origin in the manifest. Everything in the folder is yours by `asset()`.
9. **Capture is optional** but nice: return your canvas from `onCapture` and the user's "Capture my workplace" shows your world.
10. **Save little, and seldom.** Keep what makes the world yours from one session to the next, not its every frame.

## A world in 3D

WebGL 2 works in the frame, so three.js does too: bundle it into your script. WebAssembly, `eval` and `fetch()` of a `blob:` URL are blocked, which rules out WASM physics, compressed models (Draco, Meshopt) and textures packed inside a GLB. `npm run demo` does not block them, so try a 3D world in the companion as well. Ask for the model with `asset('world/my.glb')`. [A 3D toolkit for worlds](3d-toolkit.md) has the details, and [Watchworks](../../prototypes/watchworks/README.md) is a whole one to read.

## Try it

Build VibeHabitat once (`npm install && npm run build`), then run the demo with your pack:

```
npm run demo -- --world ./my-garden
```

Open `http://127.0.0.1:5177/?world=dev&fresh` and your world is booked on the demo's simulated coding session: agents start and stop, tests run and fail, a question stops the car. Reload after you edit. `scripts/worlds/demo-shot.mjs` takes screenshots of a world from the demo; `scripts/worlds/vscode-world-check.mjs --pack "Your Title"` runs it inside a real VS Code and reports whether the frame runs.

To use a pack for real, copy the folder to `~/.vibehabitat/packs/<id>/` (the folder name must equal the manifest's `id`) and restart VS Code or the CLI companion. VibeHabitat logs any pack it skipped and why.

## Licence

Your pack is yours. Put a `LICENSE` file in the folder and say in the manifest's `provenance` where the art came from. The VibeHabitat engine is MIT; a pack may carry any licence its author chooses, including a paid one.
