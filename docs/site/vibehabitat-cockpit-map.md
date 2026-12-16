# VibeHabitat Cockpit Map

Every readout and control in VibeHabitat: what feeds it, what a click does, and how each habitat shows it.

Made 2026-12-13 by `tools/cockpit-map/` (`npm run cockpit-map`). 35 IDs, 16 pictures. This is the plain form of the [interactive map](https://vibehabitat.net/cockpit-map/), where every control on a picture is a hotspot; the same IDs are in [cockpit-readouts.json](cockpit-readouts.json) as data.

- **By picture.** Each screen below has its controls numbered. The table under it says what feeds each one, what a click or a key does, and its IDs.
- **By ID.** `agents.working` is the Agents dial in the car and the gardeners in the Garden. The [index](#index-every-readout-and-control-by-id) lists every place an ID shows.
- **Across habitats.** [How each habitat shows the same readout](#one-set-of-readouts-many-habitats), and the rules every habitat keeps.

## The dashboard

### The dashboard

Dash mode, while you code and an agent works. Nothing sits on the windshield. Press <kbd>D</kbd> from anywhere to come here.

![The dashboard: its controls numbered](images/controls/dash.jpg)

| # | Control | IDs | Fed by | Click or key |
| --- | --- | --- | --- | --- |
| 1 | **Display mode** | `control.mode` | Your choice. Each screen remembers its own. | *Tour*: the view, with nothing in front of it. *Dash*: this dashboard. *Work*: your work panels; in VS Code it takes you back to the editor. Keys <kbd>T</kbd> <kbd>D</kbd> <kbd>W</kbd>. |
| 2 | **Destinations** | `control.destinations` | The journey packs. | Opens the destination board, to pick or change a journey. Key <kbd>G</kbd>. |
| 3 | **Passport** | `control.passport` | Your trips, stamps and travel memories. | Opens your Passport. Key <kbd>P</kbd>. |
| 4 | **Capture my workplace** | `control.capture` | The view and the dashboard as they are now. | Saves a picture, with private details left out. Key <kbd>C</kbd>. |
| 5 | **Sound** | `control.sound` | Your sound setting. | Turns the tour's sound on or off: engine, road, weather and the Focus Mix. The radio has its own power and volume. Key <kbd>M</kbd>. |
| 6 | **Settings** | `control.settings` | This screen’s settings. | Opens Settings: display, alerts (a bell colour for each), sound, accessibility and performance. Key <kbd>S</kbd>; <kbd>?</kbd> lists every key. |
| 7 | **Rear-view mirror** | *part of the car* | Nothing. It is a plain mirror, kept clear of text. | Only its bell does anything. |
| 8 | **Alerts bell** | `attention.alerts` | The loudest colour lit. By default *red* when something stopped the car, *orange* when something needs you, *blue* for files not yet committed; open PRs and branches only once you pick them a colour in Settings › Alerts. Dark when there is nothing. | Opens the dashboard on the Alerts tab. |
| 9 | **Activity** | `you.activity` | Your coding: edits, saves, moving around and focus. Each one kicks the needle up; with nothing new the reading halves every 15 s. Like a speedometer, it reads 0 while the car is stopped. Red zone from 75%. | Nothing to press. |
| 10 | **Agents** | `agents.working` | How many agents are at work now: your agent and the sub-agents it starts, until each reports back. 0 to 8; six or more at once is the red zone, where your plan’s usage goes fastest. | Nothing to press. |
| 11 | **Tools** | `agents.tools` | Tool calls and commands started in the last minute. Full at 30. No red zone: a busy agent is no fault. | Nothing to press. |
| 12 | **Screen tabs** | `control.screens` | Nav, Radio, PRs, Trip, Console, and the bell for Alerts. The PRs count turns amber when one needs you. | Switches the screen. Each tab has its own section below. <kbd>R</kbd> opens Radio. |
| 13 | **Context** | `agents.context` | How much of your agent's context window is left, as Claude Code reports it. Red under 25%. | Nothing to press. |
| 14 | **Issues** | `code.issues` | Errors and warnings in Problems, and failing checks. Red past three issues. | Nothing to press. |
| 15 | **Changes** | `code.changes` | Files changed and not committed, from Git, like the Source Control badge. ↑N: commits to push. Red past 20 files. | Opens Source Control in VS Code. |
| 16 | **Journey** | `journey.progress` | How far along the journey is, with the percent done: empty on the left as you set off, full on the right when you arrive. Empty again after you refuel. ∞ on a free drive. | Nothing to press. |
| 17 | **Battery** | `screen.battery` | This computer's battery: five lights, one per fifth of a charge. Amber at 25% and under, red at 10%; the top light pulses while charging. Hidden where the browser reports no battery. | Nothing to press. |
| 18 | **Prompt cache** | `agents.cache` | Claude's prompt cache for this session: how much of its input was read from the cache, and the minutes until the cache goes cold. Each dot turns *orange* under the level you set in Settings (50%, 15 min); the timer turns *red* at 0, when the next reply writes the cache again. | Nothing to press. |
| 19 | **Gear** | `motion.gear` | *P* stopped, *R* reviewing a diff, *N* thinking, *D* coding, an agent at work or verifying. The hint beside it says which. | Nothing to press. |
| 20 | **Glovebox** | `control.docs` | Your project's docs: README, CONTRIBUTING, CHANGELOG and docs/. Pull the handle. | Lists the docs; picking one opens it in VS Code, Markdown in its preview. Hidden on a phone. |

### Stopped for you

Your agent asked a question, so the car pulled over at once, here at a turnout just out of Monterey. At one of the journey’s scenic stops the Nav screen names it. It drives on when you answer.

![Stopped for you: its controls numbered](images/controls/stopped.jpg)

| # | Control | IDs | Fed by | Click or key |
| --- | --- | --- | --- | --- |
| 1 | **Alerts bell** | `attention.alerts` | The loudest colour lit. By default *red* when something stopped the car, *orange* when something needs you, *blue* for files not yet committed; open PRs and branches only once you pick them a colour in Settings › Alerts. Dark when there is nothing. | Opens the dashboard on the Alerts tab. |
| 2 | **Stop pill** | `attention.stop` `attention.alerts` | Why the car stopped, coloured like the bells, and what resumes the drive: a question, a plan or approval, an agent that stopped, a failing build, your turn, a breather, refuelling, or parked. A long message wraps and the pill grows taller. | Takes you where you act: the agent's terminal (else the editor), the PR on GitHub, or Problems. When parked, *Resume journey* sits under it. |
| 3 | **Stop pins** | `attention.stop` | Activity reads 0 while stopped. Each dial on the left leaves a white pin where its needle stood when the car stopped, until the drive resumes. | Nothing to press. |
| 4 | **Gear** | `motion.gear` | *P* while stopped. | Nothing to press. |

## The console screens

### Nav

Where the journey goes and how far along it is.

![Nav: its controls numbered](images/controls/nav.png)

| # | Control | IDs | Fed by | Click or key |
| --- | --- | --- | --- | --- |
| 1 | **Route map** | `journey.place` `journey.progress` | The journey’s route, its towns, and the car on it. | Nothing to press. |
| 2 | **Scenic stops** | `journey.place` | Where the journey’s scenic stops are on the route (green diamonds). The one the car is stopped at lights up. | Nothing to press. |
| 3 | **Route** | `journey.place` | The journey pack and its road. | Nothing to press. |
| 4 | **Where you are** | `journey.place` | The town you are near, and the scene outside. At a scenic stop, its name: *Stopped at Bixby Creek Overlook*. | Nothing to press. |
| 5 | **Trip and progress** | `journey.progress` | The trip length you picked (Coffee Run to Expedition) and how far along you are. | Nothing to press. |
| 6 | **Objective** | `journey.objective` | What you said you would get done, on your ticket. | Nothing to press. |
| 7 | **Arrive** | `control.arrive` | Shown until you arrive. | Marks the objective done: the car takes the final approach and arrives, and you get a stamp. Key <kbd>A</kbd>. |

### Radio, FM, playing

Internet radio. A real station plays through VibeHabitat's local server (the CLI companion here; in VS Code, the extension). Searches and streams go out from there, never from the tour page. A Companion Display keeps playing; in VS Code the radio stops when the panel closes. <kbd>R</kbd> opens it.

![Radio, FM, playing: its controls numbered](images/controls/radio-fm.png)

| # | Control | IDs | Fed by | Click or key |
| --- | --- | --- | --- | --- |
| 1 | **Band: FM and CB** | `screen.radio` `agents.crew` | Your last choice. | *FM* plays internet radio. *CB* lists your agents; an amber dot on it means one is waiting. |
| 2 | **Equalizer lights** | `screen.radio` | The music playing, this radio or the tour’s Focus Mix: columns rise with the level and the beat. | Nothing to press. Off in Settings › Sound. |
| 3 | **LIVE** | `screen.radio` | The stream: OFF, tuning, LIVE (pulsing with the beat), or NO SIGNAL. | Nothing to press. |
| 4 | **Station** | `screen.radio` | The station you tuned. | Nothing to press. |
| 5 | **Song** | `screen.radio` | The song title the station sends inside its stream. | Nothing to press. |
| 6 | **Stream** | `screen.radio` | Codec, bitrate and the station’s country. | Nothing to press. |
| 7 | **Power** | `control.radio` | On or off. | Turns the radio on or off. It plays even with the tour’s sound off. |
| 8 | **Previous preset** | `control.radio` | Your presets. | Tunes the previous saved preset. |
| 9 | **Play / stop** | `control.radio` | Playing or stopped. | Starts or stops the station. |
| 10 | **Next preset** | `control.radio` | Your presets. | Tunes the next saved preset. |
| 11 | **Volume** | `control.radio` | The radio’s own volume, apart from the tour’s. | Drag. Saved when you let go. |
| 12 | **Presets 1–6** | `control.radio` | Six saved stations; SomaFM channels to start. | Tap to tune. Hold, or Shift-click, to save the station playing. |
| 13 | **SET** | `control.radio` | Armed or not. | Press, then press a preset to save the station playing there. |
| 14 | **Tone** | `control.radio` | Bass, treble, fader (rear to front) and balance (left to right). | Drag each one. |
| 15 | **Surround** | `control.radio` | On or off. | Widens the sound around you. |
| 16 | **ST MIX** | `control.radio` | Stereo, wide or mono. | Cycles through the three. |

### Radio, FM, stations nearby

Below the tone controls, the FM screen lists stations near where the journey is.

![Radio, FM, stations nearby: its controls numbered](images/controls/radio-fm-local.png)

| # | Control | IDs | Fed by | Click or key |
| --- | --- | --- | --- | --- |
| 1 | **Local stations** | `screen.radio` | Stations near where the journey is, from the Radio Browser directory. Formats the player cannot decode are left out, with a count. | Click one to tune it. The one playing is marked. |

### Radio, FM, search and SomaFM

Further down: a search of the whole directory, and SomaFM’s own channels. A link to support SomaFM ends the list.

![Radio, FM, search and SomaFM: its controls numbered](images/controls/radio-fm-search.png)

| # | Control | IDs | Fed by | Click or key |
| --- | --- | --- | --- | --- |
| 1 | **Search** | `control.radio` | The Radio Browser directory. | Type a name, or #tag for a genre, and press Enter. Click a result to tune it. |
| 2 | **SomaFM channels** | `screen.radio` | SomaFM's curated channels. | Click one to tune it. |

### Radio, CB

Your agents on the air, with what each is doing.

![Radio, CB: its controls numbered](images/controls/radio-cb.png)

| # | Control | IDs | Fed by | Click or key |
| --- | --- | --- | --- | --- |
| 1 | **CB band** | `agents.crew` | Agents on the air; an amber dot while one waits for you or needs help. | Shows your agents. *FM* goes back to the radio. |
| 2 | **Agent** | `agents.crew` | Each agent: its role, name, what it is doing, and its status: Working, Using tools, Waiting for you, Standing by, Finished or Needs help. | Nothing to press. |

### PRs

The repository's open pull requests, once you connect GitHub. The demo shows a sample list.

![PRs: its controls numbered](images/controls/prs.png)

| # | Control | IDs | Fed by | Click or key |
| --- | --- | --- | --- | --- |
| 1 | **PRs tab** | `repo.prs` `control.screens` | The number of open PRs; amber when one of yours needs you. | Opens this list. |
| 2 | **On your branch** | `repo.prs` | A lit branch: the PR on the branch you are on, listed first. | Opens it on GitHub. |
| 3 | **CI** | `repo.prs` | Its checks: passing, failing, running or none. | Nothing to press. |
| 4 | **Needs you** | `repo.prs` `attention.alerts` | Yours, with failing CI, a conflict or changes requested. It also lights the bells, orange by default. | Opens it on GitHub. |
| 5 | **Pull request** | `repo.prs` | GitHub: number, title, how far ahead and behind, when and by whom it was opened, draft, conflict, review. | Opens it on GitHub. |

### Trip

This journey's numbers so far.

![Trip: its controls numbered](images/controls/trip.png)

| # | Control | IDs | Fed by | Click or key |
| --- | --- | --- | --- | --- |
| 1 | **Coding time** | `journey.trip` | Time you spent coding on this journey. | Nothing to press. |
| 2 | **Time on the road** | `journey.trip` | Time the car was moving. | Nothing to press. |
| 3 | **Sessions** | `journey.trip` | Sittings this journey has spanned. | Nothing to press. |
| 4 | **Files touched** | `journey.trip` | Files you edited or saved. | Nothing to press. |
| 5 | **Test runs passed** | `journey.trip` | Test runs that passed. | Nothing to press. |
| 6 | **Commits** | `journey.trip` | Commits on the way. | Nothing to press. |
| 7 | **Agent time** | `journey.trip` | Time your agents spent working. | Nothing to press. |

### Console

Your terminal at a glance, and what just happened.

![Console: its controls numbered](images/controls/console.png)

| # | Control | IDs | Fed by | Click or key |
| --- | --- | --- | --- | --- |
| 1 | **Running** | `code.runs` | Commands running in your terminal and tasks, with how long they have run. | Nothing to press. |
| 2 | **Last results** | `code.runs` | The last test, build and lint results: passed or failed. | Nothing to press. |
| 3 | **Recent** | `code.recent` | The last eight events: saves, results, commits, branch switches, your agents' questions, finishes and problems, PRs opened. | Nothing to press. |

### Alerts

Everything that needs you on the left, then the open PRs and the branches beside main; the file you are in and the files not yet committed on the right. Each side scrolls on its own. The mirror’s bell opens this tab.

![Alerts: its controls numbered](images/controls/alerts.png)

| # | Control | IDs | Fed by | Click or key |
| --- | --- | --- | --- | --- |
| 1 | **Alerts tab** | `attention.alerts` `control.screens` | Lit like the mirror’s bell. | Opens this tab. |
| 2 | **Needs you** | `attention.alerts` | One pill per alert while it holds, most urgent first: questions, plans, approvals, stops, your turn, PRs. Each kind has a bell colour in Settings › Alerts, and the pill shows it; *Off* hides it. | Takes you where you act: the agent's terminal (else the editor), the PR on GitHub, or Problems. |
| 3 | **Editing** | `code.files` | The file open in your editor. | Opens it in VS Code. |
| 4 | **Changed** | `code.files` `code.changes` | Files changed and not committed, from Git. Names are hidden in Streaming Mode. They light the bells blue by default. | Opens the file in VS Code. |

### Alerts: open PRs and branches

Further down the left side, under what needs you: the open PRs in green and the branches beside main in violet, each with its icon, so neither reads as a file. They light the bells only in a colour you pick for them in Settings › Alerts; both are *Off* to start.

![Alerts: open PRs and branches: its controls numbered](images/controls/alerts-repo.png)

| # | Control | IDs | Fed by | Click or key |
| --- | --- | --- | --- | --- |
| 1 | **Open PRs** | `repo.prs` | GitHub, once you connect it: the repository's open pull requests, in the PRs tab's order. Titles are hidden in Streaming Mode. | Opens it on GitHub. |
| 2 | **Your branch** | `repo.branches` | Git: the branch checked out here, in bold and listed first, with how many commits it is behind main (↓) and ahead of it (↑). | Opens GitHub's comparison with main, once the branch is pushed. |
| 3 | **Branch ahead of main** | `repo.branches` | Git: each local branch with commits main lacks, newest first, as *↓behind \| ↑ahead*. Names are hidden in Streaming Mode. | Opens GitHub's comparison with main. A branch that was never pushed isn't a button. |

## Tour and Work

### Tour mode

The view and nothing in front of it: no dashboard, no strip and no windshield line while the car drives. When the car stops, the dashboard comes up with the stop pill, and goes again when the drive resumes. The top bar shows when you move the mouse and fades after a few seconds. Press <kbd>T</kbd>.

![Tour mode: its controls numbered](images/controls/tour.jpg)

| # | Control | IDs | Fed by | Click or key |
| --- | --- | --- | --- | --- |
| 1 | **Top bar** | `control.topbar` | The same buttons as on the dashboard. | See *The dashboard*, 1–6. |
| 2 | **Alerts bell** | `attention.alerts` | The loudest colour lit. By default *red* when something stopped the car, *orange* when something needs you, *blue* for files not yet committed; open PRs and branches only once you pick them a colour in Settings › Alerts. Dark when there is nothing. | Opens the dashboard on the Alerts tab. |
| 3 | **The view** | `motion.pace` `journey.place` | The drive itself: its pace follows the moment (cruise, an easy pace while you review, gentle while you think, slow, stopped), and the landscape, light and weather follow the journey. Here, a still from the California Coast footage. | Nothing to press. |

### Work mode

Your work in panels over a blurred view. In VS Code, Work mode takes you back to the editor instead, so these panels show on a Companion Display and in the browser. Press <kbd>W</kbd>.

![Work mode: its controls numbered](images/controls/work.jpg)

| # | Control | IDs | Fed by | Click or key |
| --- | --- | --- | --- | --- |
| 1 | **Back to the view** | `control.mode` | — | Back to Tour mode. Key <kbd>T</kbd>. |
| 2 | **Explorer** | `code.files` `code.changes` `repo.branches` | The active file, branch, changes, sync, last commit and files touched. | Nothing to press. |
| 3 | **Problems** | `code.issues` | Errors and warnings from Problems. | Opens the file at that line in VS Code. |
| 4 | **Agents** | `agents.crew` | Your agents and their status. | Nothing to press. |
| 5 | **Terminal** | `code.runs` | Running commands and recent results. | Nothing to press. |
| 6 | **Journey** | `journey.place` `journey.progress` | The route map and where you are. | Nothing to press. |

## Pack worlds on the stage

### Another habitat: the Harvest Garden

A pack world on the stage, an agent at work. Over a pack world the dashboard folds away and leaves the bell, the alert badges and the stop pill. The garden shows the same readouts without a word, and its numbers carry the same IDs as the car’s dials.

![Another habitat: the Harvest Garden: its controls numbered](images/controls/garden.jpg)

| # | Control | IDs | Fed by | Click or key |
| --- | --- | --- | --- | --- |
| 1 | **Alerts bell** | `attention.alerts` | The loudest colour lit. By default *red* when something stopped the car, *orange* when something needs you, *blue* for files not yet committed; open PRs and branches only once you pick them a colour in Settings › Alerts. Dark when there is nothing. | Opens the dashboard on the Alerts tab. |
| 2 | **Fold the HUD** | `control.hud` | Folded: over a pack world, it starts that way. | Brings the dashboard back up, or folds it away again. |
| 3 | **Beds** | `journey.progress` `agents.working` `agents.tools` `code.issues` | The beds fill with the journey, bed by bed, seed to fruit. Gardeners come out while agents work, one per agent, crew beside their lead, and each one’s pose shows the kind of tool call it is making: digging for an edit, watering for a command. Finished gardeners rest on the bench. Pests sit on the plants while problems are open. | Nothing to press. |
| 4 | **Baskets and cart** | `journey.progress` | The harvest: on arrival the baskets fill and the cart rolls out of the gate. | Nothing to press. |
| 5 | **Lamp by the gate** | `attention.stop` | Blinks amber while someone waits for you, red when blocked. | Nothing to press. |

### The Harvest Garden, stopped for you

The agent asked a question. The garden holds still, the lamp by the gate blinks, and the folded HUD says why: the stop pill in the middle, the bell and a badge at the top. Clicking either one takes you where you answer.

![The Harvest Garden, stopped for you: its controls numbered](images/controls/garden-stopped.jpg)

| # | Control | IDs | Fed by | Click or key |
| --- | --- | --- | --- | --- |
| 1 | **Alerts bell** | `attention.alerts` | The loudest colour lit. By default *red* when something stopped the car, *orange* when something needs you, *blue* for files not yet committed; open PRs and branches only once you pick them a colour in Settings › Alerts. Dark when there is nothing. | Opens the dashboard on the Alerts tab. |
| 2 | **Alert badges** | `attention.alerts` | One badge per alert while it holds, in its bell colour. They show whenever the dashboard is away: folded over a pack world, or in Tour mode while the car drives. | Takes you where you act, like the Alerts tab's pills. |
| 3 | **Stop pill** | `attention.stop` `attention.alerts` | Why it stopped and what resumes it, as over the car. | Takes you where you act: the agent's terminal, else the editor. |
| 4 | **Fold the HUD** | `control.hud` | Folded. | Brings the dashboard back up. |
| 5 | **Lamp by the gate** | `attention.stop` | Blinks amber while someone waits for you, red when blocked. | Nothing to press. |

## One set of readouts, many habitats

A habitat is what fills the stage: the drawn car journeys, the video tour, or a pack world such as the Widget Factory or the Harvest Garden. Every habitat today shares the car's HUD, folded over a pack world. What changes is how its stage shows the session.

Whatever a habitat looks like, and wherever its maker puts things, it keeps these rules:

1. **Attention stays in view.** The bell, the alert badges and the stop pill show over any world, even with the HUD folded, and clicking any of them goes where you act (`attention.alerts`, `attention.stop`). A world's own cue stays in view too: whatever the frame's shape, the Garden's lamp and the Factory's wall lamp step in from a cropped edge and stay below the HUD's top bar.
2. **Stop with the car.** While `motion.stopped` holds, the world holds still: nothing builds while someone waits for you.
3. **No words on the stage.** Names, numbers and text stay on the HUD. The stage shows readouts as motion and things.
4. **Quiet while things go well.** Calm, regular motion while cruising; save change for a change of state.
5. **Only what it hears.** A pack world gets the fields in the index's *A world hears* column and nothing else: never file names, branch names, PR titles or the agent's words.

Read across a row to see one readout in each habitat. A dash means that habitat leaves it to the HUD.

- **Car.** The seven drawn journeys. The reference layout: the full dashboard is the HUD.
- **Video tour.** Experimental: driving footage with the car in it. It only cruises or stops.
- **Widget Factory.** A pack world. The HUD folds to the bell, the badges and the stop pill.
- **Harvest Garden.** A pack world. The HUD folds to the bell, the badges and the stop pill.

| Readout | Car | Video tour | Widget Factory | Harvest Garden |
| --- | --- | --- | --- | --- |
| **Stopped for you** `attention.stop` | Pulls over at a scenic stop or onto the shoulder. | Dissolves to the stop scene, and back to the drive when you answer. | The belt halts; the wall lamp blinks amber while someone waits for you, red when blocked. | Nothing grows; the lamp by the gate blinks amber while someone waits for you, red when blocked. |
| **Pace** `motion.pace` | The speed of the drive, and the engine and road sound. | Two speeds only: cruise or stopped. | The belt runs at the journey’s speed. | The plants sway and grow only while it moves. |
| **Agents at work** `agents.working` | — | — | The assembly arms work. | A gardener for each agent, kept by its tag: in at the gate, tending the bed that is growing, out by the gate when the agent goes. A crew agent works beside its lead. |
| **Tool calls** `agents.tools` | — | — | Sparks fly at the arms. | Each call shows as what its gardener does: digs for an edit, looks at a leaf for a read, shades its eyes for a search, waters for a command, takes a messenger bird for a web call. |
| **Issues** `code.issues` | — | — | A bad part drops into the reject chute. | Pests sit on the plants, and fly off when the problems clear. |
| **Runs** `code.runs` | A checkpoint: a tunnel, rock gallery or long straight is staged ahead. | — | The scanner sweeps the line. | A shower passes over the beds. |
| **Progress** `journey.progress` | The road goes by; the arrival scene at 100%. | The arrival clip. | The truck fills, and pulls out on arrival. | The beds fill bed by bed, seed to fruit; the harvest fills the baskets and rolls the cart out. |
| **Place** `journey.place` | The landscape, the time of day and the weather. | The footage. | The sky in the windows; the theme picks what the line makes. | The sky; the theme picks vegetables, flowers, an orchard or a night garden. |

Making a habitat? Add your own column: for each row, what in your world shows it. [Build your own world](https://github.com/davidsparrow/vibehabitat/blob/main/docs/worlds/build-your-own.md) has the page, the helper and the rules.

## Index: every readout and control by ID

An ID names the information, not the widget, so it stays the same in every habitat and every layout. The [Signal Map](https://github.com/davidsparrow/vibehabitat/blob/main/docs/signal-map.md) has the signals behind each one.

### Attention

What needs you. Every habitat keeps these in view, even with the HUD folded away.

| ID | Readout | What it tells | On the pictures | A world hears |
| --- | --- | --- | --- | --- |
| `attention.alerts` | **Alerts** | What needs you, by kind: a question, a plan, an approval, an agent that stopped, a build left failing, your turn, a PR that needs you. With a colour you give them, changed files, open PRs and branches too. Shown as the loudest colour lit. *Settings › Alerts: a bell colour per kind (Off, Blue, Orange, Red), on each screen.* | Dashboard 8, Stopped 1, Stopped 2, PRs 4, Alerts 1, Alerts 2, Tour mode 2, Harvest Garden 1, Garden, stopped 1, Garden, stopped 2, Garden, stopped 3 | `alerts` The kinds only, never the text. |
| `attention.stop` | **Stopped for you** | The car stopped, why, and what resumes the drive. A click goes where you act. *Your turn: keep driving or pull over (the VS Code setting vibehabitat.yourTurn.pullOver, one per window).* | Stopped 2, Stopped 3, Harvest Garden 5, Garden, stopped 3, Garden, stopped 5 | `motion.stopped` `motion.stopReason` `activity.state` `activity.waitingAsk` That it stopped and the kind of reason, never the words. |

### Motion

How the habitat moves: the car drives, the belt runs, the garden grows.

| ID | Readout | What it tells | On the pictures | A world hears |
| --- | --- | --- | --- | --- |
| `motion.pace` | **Pace** | How the habitat moves: cruise, an easy pace while you review, gentle, slow, a checkpoint, the final approach, or stopped. | Tour mode 3 | `state.behavior` `state.targetSpeed` `motion.behavior` `motion.targetSpeed` |
| `motion.gear` | **Gear** | The kind of moment: *P* stopped, *R* reviewing a diff, *N* thinking, *D* coding or an agent at work. | Dashboard 19, Stopped 4 | `activity.gear` `activity.state` |

### Agents

Your coding agents and how hard they work.

| ID | Readout | What it tells | On the pictures | A world hears |
| --- | --- | --- | --- | --- |
| `agents.working` | **Agents at work** | How many agents are at work now: your agent and the sub-agents it starts, until each reports back. | Dashboard 10, Harvest Garden 3 | `activity.agentsWorking` `activity.agentActivity` `agents.working` `crew` |
| `agents.tools` | **Tool calls** | Tool calls and commands started in the last minute. | Dashboard 11, Harvest Garden 3 | `activity.toolCalls` `beats` |
| `agents.context` | **Context left** | How much of the agent's context window is left, and a refuel sweep while it compacts. *Settings › Display: show or hide it, on each screen.* | Dashboard 13 | `activity.context` `activity.compacting` |
| `agents.cache` | **Prompt cache** | The share of Claude's input read from its prompt cache, and the minutes until the cache goes cold. *Settings › Display: the two thresholds (50%, 15 min), on each screen.* | Dashboard 18 | Nothing: it stays on the HUD. |
| `agents.crew` | **Crew** | Each agent by role and name, what it is doing, and its status; a talk light when it speaks; an amber dot while one waits. | Radio FM 1, Radio CB 1, Radio CB 2, Work mode 4 | `agents.waiting` `agents.blocked` `agents.total` `crew` Counts by status, and each agent by a tag with its job, status, lead and the kind of tool call it has in flight. Names and words stay on the HUD. |

### You

Your own coding.

| ID | Readout | What it tells | On the pictures | A world hears |
| --- | --- | --- | --- | --- |
| `you.activity` | **Your activity** | How busy your own coding is: edits, saves, moving around and focus. Reads 0 while stopped. | Dashboard 9 | `activity.devActivity` |

### Code

The project on disk: problems, changes, runs.

| ID | Readout | What it tells | On the pictures | A world hears |
| --- | --- | --- | --- | --- |
| `code.issues` | **Issues** | Errors and warnings in Problems, and failing checks: here, or the CI and deployment of your branch’s PR. | Dashboard 14, Work mode 3, Harvest Garden 3 | `diagnostics.errors` `diagnostics.warnings` `activity.errorIntensity` `activity.warning` Counts only, never the messages. |
| `code.runs` | **Runs** | Commands running now, and the last test, build and lint results. | Console 1, Console 2, Work mode 5 | `results.test` `results.build` `results.lint` `activity.state` Pass or fail, and that a check is running (*VERIFYING*). Never the command. |
| `code.changes` | **Changes** | How many files are changed and not committed, and commits to push. *Settings › Display: show or hide it. Settings › Alerts: a bell colour for changed files.* | Dashboard 15, Alerts 4, Work mode 2 | Nothing: it stays on the HUD. |
| `code.files` | **Files** | The file you are in, and the changed files by name. Names are hidden in Streaming Mode. | Alerts 3, Alerts 4, Work mode 2 | Nothing: it stays on the HUD. |
| `code.recent` | **Recent** | The last eight events: saves, results, commits, branch switches, your agents’ questions and finishes, PRs opened. | Console 3 | Nothing: it stays on the HUD. |

### Repository

GitHub and Git: pull requests and branches.

| ID | Readout | What it tells | On the pictures | A world hears |
| --- | --- | --- | --- | --- |
| `repo.prs` | **Pull requests** | The open pull requests once you connect GitHub: CI, review, conflicts, and the ones that need you. *Settings › Alerts: a bell colour for PRs that need you, and for open PRs.* | PRs 1, PRs 2, PRs 3, PRs 4, PRs 5, Alerts: PRs, branches 1 | Nothing: it stays on the HUD. Heard only as the *pr* kind in <kbd>alerts</kbd>. |
| `repo.branches` | **Branches** | The branch checked out and each branch with commits main lacks, with how far behind and ahead. *Settings › Alerts: a bell colour for branches (Off to start).* | Alerts: PRs, branches 2, Alerts: PRs, branches 3, Work mode 2 | Nothing: it stays on the HUD. |

### Journey

Where the session is going and how far it has come.

| ID | Readout | What it tells | On the pictures | A world hears |
| --- | --- | --- | --- | --- |
| `journey.progress` | **Progress** | How far along the journey is, and the arrival. | Dashboard 16, Nav 1, Nav 5, Work mode 6, Harvest Garden 3, Harvest Garden 4 | `state.progress` `journey.progress` `journey.phase` |
| `journey.place` | **Place** | The route with its towns and scenic stops, where you are, and the light and weather. | Nav 1, Nav 2, Nav 3, Nav 4, Tour mode 3, Work mode 6 | `journey.scene` `journey.timeOfDay` `journey.weather` `state.timeOfDay` `state.weather` `state.variantId` The scene kind, light, weather and theme; town names stay on the HUD. |
| `journey.objective` | **Objective** | What you said you would get done, on your ticket. | Nav 6 | Nothing: it stays on the HUD. |
| `journey.trip` | **Trip log** | This journey's numbers: coding time, time on the road, sessions, files touched, test runs passed, commits, agent time. | Trip 1, Trip 2, Trip 3, Trip 4, Trip 5, Trip 6, Trip 7 | `journey.productiveMs` `journey.travelMs` Time worked and time travelled only. |

### This screen

Read or played by each screen on its own.

| ID | Readout | What it tells | On the pictures | A world hears |
| --- | --- | --- | --- | --- |
| `screen.battery` | **Battery** | This computer's battery, where the browser reports one. *Settings › Display: show or hide it.* | Dashboard 17 | Nothing: it stays on the HUD. |
| `screen.radio` | **Radio** | Internet radio on FM, played through VibeHabitat’s local server; the CB band is the crew. *Its own power and volume; Settings › Sound for the equalizer lights.* | Radio FM 1, Radio FM 2, Radio FM 3, Radio FM 4, Radio FM 5, Radio FM 6, FM nearby 1, FM search 2 | Nothing: it stays on the HUD. |

### Controls

Things you press. They name an action, not a place.

| ID | Readout | What it tells | On the pictures | A world hears |
| --- | --- | --- | --- | --- |
| `control.mode` | **Display mode** | Tour, Dash or Work. Keys <kbd>T</kbd> <kbd>D</kbd> <kbd>W</kbd>. | Dashboard 1, Work mode 1 | A control: it stays on the HUD. |
| `control.topbar` | **Top bar** | The six buttons: display mode, destinations, passport, capture, sound and settings. | Tour mode 1 | A control: it stays on the HUD. |
| `control.destinations` | **Destinations** | Pick or change a journey. Key <kbd>G</kbd>. | Dashboard 2 | A control: it stays on the HUD. |
| `control.passport` | **Passport** | Your trips, stamps and travel memories. Key <kbd>P</kbd>. | Dashboard 3 | A control: it stays on the HUD. |
| `control.capture` | **Capture** | Saves a picture of the habitat, private details left out. Key <kbd>C</kbd>. | Dashboard 4 | A control: it stays on the HUD. |
| `control.sound` | **Sound** | The habitat's sound on or off. Key <kbd>M</kbd>. | Dashboard 5 | A control: it stays on the HUD. |
| `control.settings` | **Settings** | This screen's settings. Key <kbd>S</kbd>; <kbd>?</kbd> lists every key. | Dashboard 6 | A control: it stays on the HUD. |
| `control.screens` | **Screen tabs** | Nav, Radio, PRs, Trip, Console and Alerts. | Dashboard 12, PRs 1, Alerts 1 | A control: it stays on the HUD. |
| `control.hud` | **Fold the HUD** | Folds the dashboard away over a pack world, leaving the bell, the badges and the stop pill; unfolds it again. | Harvest Garden 2, Garden, stopped 4 | A control: it stays on the HUD. |
| `control.arrive` | **Arrive** | Marks the objective done: the final approach, then the arrival. Key <kbd>A</kbd>. | Nav 7 | A control: it stays on the HUD. |
| `control.docs` | **Project docs** | Your project's README, CONTRIBUTING, CHANGELOG and docs/, opened in the editor. | Dashboard 20 | A control: it stays on the HUD. |
| `control.radio` | **Radio controls** | Power, play, presets, tuning, volume and tone. | Radio FM 7, Radio FM 8, Radio FM 9, Radio FM 10, Radio FM 11, Radio FM 12, Radio FM 13, Radio FM 14, Radio FM 15, Radio FM 16, FM search 1 | A control: it stays on the HUD. |

---

Pictures come from the browser demo, which plays a scripted coding session. Behind the car's glass is a still from the California Coast footage, in place of the live scene the app draws today; the Harvest Garden pictures show the live world. The FM radio pictures come from the CLI companion, playing a real station.
