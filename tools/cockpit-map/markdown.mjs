// The Cockpit Map as Markdown: the numbered pictures and plain tables. It renders on GitHub as
// it is, and is the form to hand to a coding agent. Same data as the page (page.mjs).
import { FAMILIES, HABITATS, READOUTS } from './readouts.mjs';
import { SITE } from './page.mjs';

const REPO = 'https://github.com/davidsparrow/vibehabitat/blob/main';

/** Key text for a table cell: `R` becomes a key cap, *word* stays italic, a pipe is escaped. */
const cell = (s) =>
  String(s)
    .replace(/\|/g, '\\|')
    .replace(/`([^`]+)`/g, '<kbd>$1</kbd>')
    .replace(/\n/g, ' ');
const code = (s) => `\`${s}\``;
const table = (head, rows) => [`| ${head.join(' | ')} |`, `|${head.map(() => ' --- ').join('|')}|`, ...rows.map((r) => `| ${r.join(' | ')} |`)].join('\n');

const GROUPS = [
  ['dash', 'The dashboard'],
  ['tab', 'The console screens'],
  ['mode', 'Tour and Work'],
  ['habitat', 'Pack worlds on the stage'],
];

export function renderMarkdown(states, { generated }) {
  const places = new Map(READOUTS.map((r) => [r.id, []]));
  for (const st of states) st.items.forEach((it, i) => it.ids.forEach((id) => places.get(id).push(`${st.short ?? st.title} ${i + 1}`)));

  const view = (st) => `### ${st.title}

${cell(st.intro)}

![${st.title}: its controls numbered](${st.image})

${table(
  ['#', 'Control', 'IDs', 'Fed by', 'Click or key'],
  st.items.map((it, i) => [i + 1, `**${cell(it.name)}**`, it.ids.length ? it.ids.map(code).join(' ') : '*part of the car*', cell(it.fed), cell(it.click)]),
)}`;

  const pictures = GROUPS.map(([group, title]) => `## ${title}\n\n${states.filter((s) => s.group === group).map(view).join('\n\n')}`).join('\n\n');

  const hears = (r) =>
    r.family === 'control'
      ? 'A control: it stays on the HUD.'
      : `${r.world.length ? r.world.map(code).join(' ') : 'Nothing: it stays on the HUD.'}${r.worldNote ? ` ${cell(r.worldNote)}` : ''}`;
  const index = FAMILIES.map((f) => {
    const rows = READOUTS.filter((r) => r.family === f.id);
    return `### ${f.name}

${cell(f.note)}

${table(
  ['ID', 'Readout', 'What it tells', 'On the pictures', 'A world hears'],
  rows.map((r) => [code(r.id), `**${cell(r.name)}**`, `${cell(r.tells)}${r.setting ? ` *${cell(r.setting)}*` : ''}`, places.get(r.id).join(', ') || 'Not on a picture.', hears(r)]),
)}`;
  }).join('\n\n');

  const across = table(
    ['Readout', ...HABITATS.map((h) => h.name)],
    READOUTS.filter((r) => r.in).map((r) => [`**${cell(r.name)}** ${code(r.id)}`, ...HABITATS.map((h) => (r.in[h.id] ? cell(r.in[h.id]) : '—'))]),
  );

  return `# VibeHabitat Cockpit Map

Every readout and control in VibeHabitat: what feeds it, what a click does, and how each habitat shows it.

Made ${generated} by \`tools/cockpit-map/\` (\`npm run cockpit-map\`). ${READOUTS.length} IDs, ${states.length} pictures. This is the plain form of the [interactive map](${SITE}), where every control on a picture is a hotspot; the same IDs are in [cockpit-readouts.json](cockpit-readouts.json) as data.

- **By picture.** Each screen below has its controls numbered. The table under it says what feeds each one, what a click or a key does, and its IDs.
- **By ID.** \`agents.working\` is the Agents dial in the car and the gardeners in the Garden. The [index](#index-every-readout-and-control-by-id) lists every place an ID shows.
- **Across habitats.** [How each habitat shows the same readout](#one-set-of-readouts-many-habitats), and the rules every habitat keeps.

${pictures}

## One set of readouts, many habitats

A habitat is what fills the stage: the drawn car journeys, the video tour, or a pack world such as the Widget Factory or the Harvest Garden. Every habitat today shares the car's HUD, folded over a pack world. What changes is how its stage shows the session.

Whatever a habitat looks like, and wherever its maker puts things, it keeps these rules:

1. **Attention stays in view.** The bell, the alert badges and the stop pill show over any world, even with the HUD folded, and clicking any of them goes where you act (\`attention.alerts\`, \`attention.stop\`). A world's own cue stays in view too: whatever the frame's shape, the Garden's lamp and the Factory's wall lamp step in from a cropped edge and stay below the HUD's top bar.
2. **Stop with the car.** While \`motion.stopped\` holds, the world holds still: nothing builds while someone waits for you.
3. **No words on the stage.** Names, numbers and text stay on the HUD. The stage shows readouts as motion and things.
4. **Quiet while things go well.** Calm, regular motion while cruising; save change for a change of state.
5. **Only what it hears.** A pack world gets the fields in the index's *A world hears* column and nothing else: never file names, branch names, PR titles or the agent's words.

Read across a row to see one readout in each habitat. A dash means that habitat leaves it to the HUD.

${HABITATS.map((h) => `- **${h.name}.** ${cell(h.note)}`).join('\n')}

${across}

Making a habitat? Add your own column: for each row, what in your world shows it. [Build your own world](${REPO}/docs/worlds/build-your-own.md) has the page, the helper and the rules.

## Index: every readout and control by ID

An ID names the information, not the widget, so it stays the same in every habitat and every layout. The [Signal Map](${REPO}/docs/signal-map.md) has the signals behind each one.

${index}

---

Pictures come from the browser demo, which plays a scripted coding session. Behind the car's glass is a still from the California Coast footage, in place of the live scene the app draws today; the Harvest Garden pictures show the live world. The FM radio pictures come from the CLI companion, playing a real station.
`;
}
