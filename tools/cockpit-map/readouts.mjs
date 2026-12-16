// The readouts and controls of VibeHabitat, by a stable ID that names the information, not
// the widget: `agents.working` is "how many agents are at work", whether a habitat shows it as
// a dial, a gardener or a robot arm. The car's dashboard is the reference layout; states.mjs
// tags each numbered control with the IDs it shows, and the Cockpit Map cross-references them.
//
// `world` lists the fields a pack world hears for a readout (src/core/worldProtocol.ts):
// `state.*` is the render state, the rest the snapshot. An empty list means the readout stays on
// the HUD: it carries names, text or numbers a stranger's page should not see.
// `in` says how each habitat shows the readout on its stage, for readouts a world can show.
// In every string, `X` is a key cap and *word* is italic.

export const HABITATS = [
  { id: 'car', name: 'Car', note: 'The seven drawn journeys. The reference layout: the full dashboard is the HUD.' },
  { id: 'video', name: 'Video tour', note: 'Experimental: driving footage with the car in it. It only cruises or stops.' },
  { id: 'factory', name: 'Widget Factory', note: 'A pack world. The HUD folds to the bell, the badges and the stop pill.' },
  { id: 'garden', name: 'Harvest Garden', note: 'A pack world. The HUD folds to the bell, the badges and the stop pill.' },
];

export const FAMILIES = [
  { id: 'attention', name: 'Attention', note: 'What needs you. Every habitat keeps these in view, even with the HUD folded away.' },
  { id: 'motion', name: 'Motion', note: 'How the habitat moves: the car drives, the belt runs, the garden grows.' },
  { id: 'agents', name: 'Agents', note: 'Your coding agents and how hard they work.' },
  { id: 'you', name: 'You', note: 'Your own coding.' },
  { id: 'code', name: 'Code', note: 'The project on disk: problems, changes, runs.' },
  { id: 'repo', name: 'Repository', note: 'GitHub and Git: pull requests and branches.' },
  { id: 'journey', name: 'Journey', note: 'Where the session is going and how far it has come.' },
  { id: 'screen', name: 'This screen', note: 'Read or played by each screen on its own.' },
  { id: 'control', name: 'Controls', note: 'Things you press. They name an action, not a place.' },
];

export const READOUTS = [
  // ---------------------------------------------------------------- attention
  {
    id: 'attention.alerts',
    family: 'attention',
    name: 'Alerts',
    tells: 'What needs you, by kind: a question, a plan, an approval, an agent that stopped, a build left failing, your turn, a PR that needs you. With a colour you give them, changed files, open PRs and branches too. Shown as the loudest colour lit.',
    world: ['alerts'],
    worldNote: 'The kinds only, never the text.',
    setting: 'Settings › Alerts: a bell colour per kind (Off, Blue, Orange, Red), on each screen.',
  },
  {
    id: 'attention.stop',
    family: 'attention',
    name: 'Stopped for you',
    tells: 'The car stopped, why, and what resumes the drive. A click goes where you act.',
    world: ['motion.stopped', 'motion.stopReason', 'activity.state', 'activity.waitingAsk'],
    worldNote: 'That it stopped and the kind of reason, never the words.',
    setting: 'Your turn: keep driving or pull over (the VS Code setting vibehabitat.yourTurn.pullOver, one per window).',
    in: {
      car: 'Pulls over at a scenic stop or onto the shoulder.',
      video: 'Dissolves to the stop scene, and back to the drive when you answer.',
      factory: 'The belt halts; the wall lamp blinks amber while someone waits for you, red when blocked.',
      garden: 'Nothing grows; the lamp by the gate blinks amber while someone waits for you, red when blocked.',
    },
  },
  // ---------------------------------------------------------------- motion
  {
    id: 'motion.pace',
    family: 'motion',
    name: 'Pace',
    tells: 'How the habitat moves: cruise, an easy pace while you review, gentle, slow, a checkpoint, the final approach, or stopped.',
    world: ['state.behavior', 'state.targetSpeed', 'motion.behavior', 'motion.targetSpeed'],
    in: {
      car: 'The speed of the drive, and the engine and road sound.',
      video: 'Two speeds only: cruise or stopped.',
      factory: 'The belt runs at the journey’s speed.',
      garden: 'The plants sway and grow only while it moves.',
    },
  },
  {
    id: 'motion.gear',
    family: 'motion',
    name: 'Gear',
    tells: 'The kind of moment: *P* stopped, *R* reviewing a diff, *N* thinking, *D* coding or an agent at work.',
    world: ['activity.gear', 'activity.state'],
  },
  // ---------------------------------------------------------------- agents
  {
    id: 'agents.working',
    family: 'agents',
    name: 'Agents at work',
    tells: 'How many agents are at work now: your agent and the sub-agents it starts, until each reports back.',
    world: ['activity.agentsWorking', 'activity.agentActivity', 'agents.working', 'crew'],
    in: {
      factory: 'The assembly arms work.',
      garden: 'A gardener for each agent, kept by its tag: in at the gate, tending the bed that is growing, out by the gate when the agent goes. A crew agent works beside its lead.',
    },
  },
  {
    id: 'agents.tools',
    family: 'agents',
    name: 'Tool calls',
    tells: 'Tool calls and commands started in the last minute.',
    world: ['activity.toolCalls', 'beats'],
    in: {
      factory: 'Sparks fly at the arms.',
      garden: 'Each call shows as what its gardener does: digs for an edit, looks at a leaf for a read, shades its eyes for a search, waters for a command, takes a messenger bird for a web call.',
    },
  },
  {
    id: 'agents.context',
    family: 'agents',
    name: 'Context left',
    tells: "How much of the agent's context window is left, and a refuel sweep while it compacts.",
    world: ['activity.context', 'activity.compacting'],
    setting: 'Settings › Display: show or hide it, on each screen.',
  },
  {
    id: 'agents.cache',
    family: 'agents',
    name: 'Prompt cache',
    tells: "The share of Claude's input read from its prompt cache, and the minutes until the cache goes cold.",
    world: [],
    setting: 'Settings › Display: the two thresholds (50%, 15 min), on each screen.',
  },
  {
    id: 'agents.crew',
    family: 'agents',
    name: 'Crew',
    tells: 'Each agent by role and name, what it is doing, and its status; a talk light when it speaks; an amber dot while one waits.',
    world: ['agents.waiting', 'agents.blocked', 'agents.total', 'crew'],
    worldNote: 'Counts by status, and each agent by a tag with its job, status, lead and the kind of tool call it has in flight. Names and words stay on the HUD.',
  },
  // ---------------------------------------------------------------- you
  {
    id: 'you.activity',
    family: 'you',
    name: 'Your activity',
    tells: 'How busy your own coding is: edits, saves, moving around and focus. Reads 0 while stopped.',
    world: ['activity.devActivity'],
  },
  // ---------------------------------------------------------------- code
  {
    id: 'code.issues',
    family: 'code',
    name: 'Issues',
    tells: 'Errors and warnings in Problems, and failing checks: here, or the CI and deployment of your branch’s PR.',
    world: ['diagnostics.errors', 'diagnostics.warnings', 'activity.errorIntensity', 'activity.warning'],
    worldNote: 'Counts only, never the messages.',
    in: {
      factory: 'A bad part drops into the reject chute.',
      garden: 'Pests sit on the plants, and fly off when the problems clear.',
    },
  },
  {
    id: 'code.runs',
    family: 'code',
    name: 'Runs',
    tells: 'Commands running now, and the last test, build and lint results.',
    world: ['results.test', 'results.build', 'results.lint', 'activity.state'],
    worldNote: 'Pass or fail, and that a check is running (*VERIFYING*). Never the command.',
    in: {
      car: 'A checkpoint: a tunnel, rock gallery or long straight is staged ahead.',
      factory: 'The scanner sweeps the line.',
      garden: 'A shower passes over the beds.',
    },
  },
  {
    id: 'code.changes',
    family: 'code',
    name: 'Changes',
    tells: 'How many files are changed and not committed, and commits to push.',
    world: [],
    setting: 'Settings › Display: show or hide it. Settings › Alerts: a bell colour for changed files.',
  },
  {
    id: 'code.files',
    family: 'code',
    name: 'Files',
    tells: 'The file you are in, and the changed files by name. Names are hidden in Streaming Mode.',
    world: [],
  },
  {
    id: 'code.recent',
    family: 'code',
    name: 'Recent',
    tells: 'The last eight events: saves, results, commits, branch switches, your agents’ questions and finishes, PRs opened.',
    world: [],
  },
  // ---------------------------------------------------------------- repo
  {
    id: 'repo.prs',
    family: 'repo',
    name: 'Pull requests',
    tells: 'The open pull requests once you connect GitHub: CI, review, conflicts, and the ones that need you.',
    world: [],
    worldNote: 'Heard only as the *pr* kind in `alerts`.',
    setting: 'Settings › Alerts: a bell colour for PRs that need you, and for open PRs.',
  },
  {
    id: 'repo.branches',
    family: 'repo',
    name: 'Branches',
    tells: 'The branch checked out and each branch with commits main lacks, with how far behind and ahead.',
    world: [],
    setting: 'Settings › Alerts: a bell colour for branches (Off to start).',
  },
  // ---------------------------------------------------------------- journey
  {
    id: 'journey.progress',
    family: 'journey',
    name: 'Progress',
    tells: 'How far along the journey is, and the arrival.',
    world: ['state.progress', 'journey.progress', 'journey.phase'],
    in: {
      car: 'The road goes by; the arrival scene at 100%.',
      video: 'The arrival clip.',
      factory: 'The truck fills, and pulls out on arrival.',
      garden: 'The beds fill bed by bed, seed to fruit; the harvest fills the baskets and rolls the cart out.',
    },
  },
  {
    id: 'journey.place',
    family: 'journey',
    name: 'Place',
    tells: 'The route with its towns and scenic stops, where you are, and the light and weather.',
    world: ['journey.scene', 'journey.timeOfDay', 'journey.weather', 'state.timeOfDay', 'state.weather', 'state.variantId'],
    worldNote: 'The scene kind, light, weather and theme; town names stay on the HUD.',
    in: {
      car: 'The landscape, the time of day and the weather.',
      video: 'The footage.',
      factory: 'The sky in the windows; the theme picks what the line makes.',
      garden: 'The sky; the theme picks vegetables, flowers, an orchard or a night garden.',
    },
  },
  {
    id: 'journey.objective',
    family: 'journey',
    name: 'Objective',
    tells: 'What you said you would get done, on your ticket.',
    world: [],
  },
  {
    id: 'journey.trip',
    family: 'journey',
    name: 'Trip log',
    tells: "This journey's numbers: coding time, time on the road, sessions, files touched, test runs passed, commits, agent time.",
    world: ['journey.productiveMs', 'journey.travelMs'],
    worldNote: 'Time worked and time travelled only.',
  },
  // ---------------------------------------------------------------- screen
  {
    id: 'screen.battery',
    family: 'screen',
    name: 'Battery',
    tells: "This computer's battery, where the browser reports one.",
    world: [],
    setting: 'Settings › Display: show or hide it.',
  },
  {
    id: 'screen.radio',
    family: 'screen',
    name: 'Radio',
    tells: 'Internet radio on FM, played through VibeHabitat’s local server; the CB band is the crew.',
    world: [],
    setting: 'Its own power and volume; Settings › Sound for the equalizer lights.',
  },
  // ---------------------------------------------------------------- controls
  { id: 'control.mode', family: 'control', name: 'Display mode', tells: 'Tour, Dash or Work. Keys `T` `D` `W`.', world: [] },
  { id: 'control.topbar', family: 'control', name: 'Top bar', tells: 'The six buttons: display mode, destinations, passport, capture, sound and settings.', world: [] },
  { id: 'control.destinations', family: 'control', name: 'Destinations', tells: 'Pick or change a journey. Key `G`.', world: [] },
  { id: 'control.passport', family: 'control', name: 'Passport', tells: 'Your trips, stamps and travel memories. Key `P`.', world: [] },
  { id: 'control.capture', family: 'control', name: 'Capture', tells: 'Saves a picture of the habitat, private details left out. Key `C`.', world: [] },
  { id: 'control.sound', family: 'control', name: 'Sound', tells: "The habitat's sound on or off. Key `M`.", world: [] },
  { id: 'control.settings', family: 'control', name: 'Settings', tells: "This screen's settings. Key `S`; `?` lists every key.", world: [] },
  { id: 'control.screens', family: 'control', name: 'Screen tabs', tells: 'Nav, Radio, PRs, Trip, Console and Alerts.', world: [] },
  { id: 'control.hud', family: 'control', name: 'Fold the HUD', tells: 'Folds the dashboard away over a pack world, leaving the bell, the badges and the stop pill; unfolds it again.', world: [] },
  { id: 'control.arrive', family: 'control', name: 'Arrive', tells: 'Marks the objective done: the final approach, then the arrival. Key `A`.', world: [] },
  { id: 'control.docs', family: 'control', name: 'Project docs', tells: "Your project's README, CONTRIBUTING, CHANGELOG and docs/, opened in the editor.", world: [] },
  { id: 'control.radio', family: 'control', name: 'Radio controls', tells: 'Power, play, presets, tuning, volume and tone.', world: [] },
];

/** Every ID, for checks. */
export const IDS = new Set(READOUTS.map((r) => r.id));
