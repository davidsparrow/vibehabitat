// Renders the Cockpit Map page from the captured states and the readout catalogue. The styling
// follows docs/site/footage-study.html: a night instrument panel, with a light variant.
import { FAMILIES, HABITATS, READOUTS } from './readouts.mjs';

const REPO = 'https://github.com/davidsparrow/vibehabitat/blob/main';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Key text: `R` becomes a key cap, *word* italics. Everything else is plain text. */
const rich = (s) =>
  esc(s)
    .replace(/`([^`]+)`/g, '<kbd>$1</kbd>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>');

const STYLE = `
/* Layout: an owner's manual for the cockpit. One picture per screen, numbered callouts on it, the key right under it. */
:root{
  --bg:#0c0f14; --panel:#131821; --line:#243042; --fg:#e8ecf2; --mute:#98a4b8;
  --amber:#f2b134; --amber-ink:#0c0f14; --chip:#1a2130;
  --display:"Barlow Condensed","Arial Narrow",sans-serif; --body:"Barlow","Helvetica Neue",Arial,sans-serif; --mono:"IBM Plex Mono",Menlo,Consolas,monospace;
  color-scheme:dark;
}
@media (prefers-color-scheme: light){ :root:not([data-theme="dark"]){
  --bg:#f3f1ec; --panel:#ffffff; --line:#d8d3c8; --fg:#1b1f26; --mute:#5c6573;
  --amber:#b8780a; --amber-ink:#ffffff; --chip:#ebe7de; color-scheme:light; } }
:root[data-theme="light"]{
  --bg:#f3f1ec; --panel:#ffffff; --line:#d8d3c8; --fg:#1b1f26; --mute:#5c6573;
  --amber:#b8780a; --amber-ink:#ffffff; --chip:#ebe7de; color-scheme:light; }
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--fg);font-family:var(--body);font-size:16px;line-height:1.5}
.wrap{max-width:1060px;margin:0 auto;padding-inline:20px;padding-block:40px 64px;display:flex;flex-direction:column;gap:44px}
header{display:flex;flex-direction:column;gap:12px;max-width:68ch}
.brand{font-family:var(--display);font-weight:700;font-size:1.05rem;letter-spacing:.14em;text-transform:uppercase;color:var(--amber)}
h1{font-family:var(--display);font-weight:600;font-size:clamp(2.2rem,6vw,3.2rem);line-height:1;margin:0;text-wrap:balance}
.lede{margin:0;font-size:1.08rem;color:var(--fg)}
.meta{font-family:var(--mono);font-size:.78rem;color:var(--mute);display:flex;flex-wrap:wrap;gap:4px 18px}
nav{display:flex;flex-wrap:wrap;gap:8px}
nav a{font-family:var(--display);font-weight:600;font-size:.95rem;letter-spacing:.06em;text-transform:uppercase;color:var(--fg);text-decoration:none;background:var(--chip);border:1px solid var(--line);border-radius:999px;padding:4px 12px}
nav a:hover,nav a:focus-visible{border-color:var(--amber);color:var(--amber);outline:none}
section{display:flex;flex-direction:column;gap:14px;scroll-margin-top:16px}
.eyebrow{font-family:var(--display);font-weight:600;font-size:.85rem;letter-spacing:.16em;text-transform:uppercase;color:var(--amber)}
h2{font-family:var(--display);font-weight:600;font-size:clamp(1.6rem,4vw,2.1rem);line-height:1.05;margin:0;text-wrap:balance}
.intro{margin:0;max-width:68ch;color:var(--mute)}
figure{margin:0}
figure img{display:block;width:100%;max-width:100%;height:auto;border:1px solid var(--line);border-radius:6px;background:#000}
figcaption{font-family:var(--mono);font-size:.75rem;color:var(--mute);margin-top:6px}
.zoom{display:block;border-radius:6px}
.zoom:focus-visible{outline:2px solid var(--amber);outline-offset:3px}
ol.key{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;border-top:1px solid var(--line)}
ol.key li{display:grid;grid-template-columns:30px minmax(0,1.1fr) minmax(0,1.5fr) minmax(0,1.5fr);gap:6px 18px;padding:10px 0;border-bottom:1px solid var(--line);align-items:start}
.n{width:24px;height:24px;border-radius:50%;background:var(--amber);color:var(--amber-ink);font:700 .78rem/24px var(--body);text-align:center;font-variant-numeric:tabular-nums}
.c{font-weight:600;min-width:0}
.f,.k{min-width:0;color:var(--fg);font-size:.95rem}
.f::before,.k::before{display:block;font-family:var(--display);font-weight:600;font-size:.72rem;letter-spacing:.14em;text-transform:uppercase;color:var(--mute)}
.f::before{content:"Fed by"}
.k::before{content:"Click or key"}
.head{display:grid;grid-template-columns:30px minmax(0,1.1fr) minmax(0,1.5fr) minmax(0,1.5fr);gap:18px;font-family:var(--display);font-weight:600;font-size:.75rem;letter-spacing:.14em;text-transform:uppercase;color:var(--mute);padding-bottom:6px}
.head + ol.key .f::before,.head + ol.key .k::before{display:none}
kbd{font-family:var(--mono);font-size:.8em;background:var(--chip);border:1px solid var(--line);border-bottom-width:2px;border-radius:4px;padding:0 5px}
em{font-style:italic}
footer{border-top:1px solid var(--line);padding-top:18px;color:var(--mute);font-size:.92rem;max-width:68ch;display:flex;flex-direction:column;gap:8px}
footer a,.intro a,.way a{color:var(--amber)}
code{font-family:var(--mono);font-size:.85em}
/* Readout IDs: one chip per ID, linking to the index. */
.ids{display:flex;flex-wrap:wrap;gap:4px;margin-top:5px}
.chip{font-family:var(--mono);font-size:.7rem;font-weight:500;line-height:1.5;color:var(--fg);background:var(--chip);border:1px solid var(--line);border-radius:4px;padding:0 6px;text-decoration:none;white-space:nowrap}
a.chip:hover,a.chip:focus-visible{border-color:var(--amber);color:var(--amber);outline:none}
.chip.none{color:var(--mute);font-style:italic;font-family:var(--body)}
ol.key li:target,.ro:target{background:color-mix(in srgb,var(--amber) 12%,transparent)}
h3{font-family:var(--display);font-weight:600;font-size:1.25rem;letter-spacing:.04em;margin:14px 0 0}
.ways{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px}
.way{background:var(--panel);border:1px solid var(--line);border-radius:8px;padding:14px 16px;display:flex;flex-direction:column;gap:6px}
.way b{font-family:var(--display);font-weight:600;font-size:1.05rem;letter-spacing:.06em;text-transform:uppercase;color:var(--amber)}
.way p{margin:0;font-size:.95rem}
.family{display:flex;flex-direction:column;gap:0}
.family .note{margin:2px 0 8px;color:var(--mute);font-size:.92rem}
.ro{display:grid;grid-template-columns:minmax(0,1.05fr) minmax(0,1.6fr) minmax(0,1fr) minmax(0,1.3fr);gap:6px 18px;padding:10px 0;border-top:1px solid var(--line);font-size:.92rem;scroll-margin-top:16px}
.ro:last-child{border-bottom:1px solid var(--line)}
.ro .id code{font-size:.8rem;color:var(--amber);font-weight:500;word-break:break-word}
.ro .what b{display:block}
.ro .lbl{display:block;font-family:var(--display);font-weight:600;font-size:.72rem;letter-spacing:.14em;text-transform:uppercase;color:var(--mute)}
.ro .places a{color:var(--fg);text-decoration:none;border-bottom:1px dotted var(--mute);white-space:nowrap}
.ro .places a:hover{color:var(--amber);border-color:var(--amber)}
.ro .hud{color:var(--mute)}
.ro .set{display:block;margin-top:4px;color:var(--mute)}
.rules{margin:0;padding-left:1.2em;display:flex;flex-direction:column;gap:6px;max-width:80ch}
.scroll{overflow-x:auto;border:1px solid var(--line);border-radius:8px}
table.rosetta{border-collapse:collapse;width:100%;min-width:760px;font-size:.9rem}
table.rosetta th,table.rosetta td{text-align:left;vertical-align:top;padding:8px 12px;border-bottom:1px solid var(--line)}
table.rosetta thead th{font-family:var(--display);font-weight:600;font-size:.8rem;letter-spacing:.12em;text-transform:uppercase;color:var(--mute);background:var(--panel)}
table.rosetta thead th small{display:block;text-transform:none;letter-spacing:0;font-family:var(--body);font-weight:400;font-size:.74rem;line-height:1.3;margin-top:2px}
table.rosetta tbody th{font-weight:600;white-space:nowrap}
table.rosetta tbody th a{display:block;margin-top:3px}
table.rosetta td.no{color:var(--mute)}
table.rosetta tr:last-child th,table.rosetta tr:last-child td{border-bottom:0}
@media (max-width:720px){
  .ro{grid-template-columns:minmax(0,1fr)}
  .head{display:none}
  ol.key li{grid-template-columns:30px minmax(0,1fr)}
  .f,.k{grid-column:2}
  .head + ol.key .f::before,.head + ol.key .k::before{display:block}
}
`;

const GROUPS = { dash: 'Dashboard', tab: 'Console tab', mode: 'Mode', habitat: 'Habitat' };
const BY_ID = new Map(READOUTS.map((r) => [r.id, r]));

/** One chip per ID, each a link to its row in the index; a part of the car with nothing to read says so. */
function chips(ids) {
  if (!ids.length) return '<span class="ids"><span class="chip none">part of the car</span></span>';
  return `<span class="ids">${ids.map((id) => `<a class="chip" href="#ro-${esc(id)}" title="${esc(BY_ID.get(id).name)}">${esc(id)}</a>`).join('')}</span>`;
}

function section(state) {
  const rows = state.items
    .map(
      (it, i) =>
        `      <li id="${esc(state.id)}-${i + 1}"><span class="n">${i + 1}</span><span class="c">${rich(it.name)}${chips(it.ids)}</span><span class="f">${rich(it.fed)}</span><span class="k">${rich(it.click)}</span></li>`,
    )
    .join('\n');
  return `  <section id="${esc(state.id)}">
    <div class="eyebrow">${esc(GROUPS[state.group] ?? state.group)}</div>
    <h2>${esc(state.title)}</h2>
    <p class="intro">${rich(state.intro)}</p>
    <figure>
      <a class="zoom" href="${esc(state.image)}" target="_blank" rel="noopener"><img src="${esc(state.image)}" alt="${esc(state.title)}: the VibeHabitat dashboard with its controls numbered" width="${state.width}" height="${state.height}" loading="lazy"></a>
      <figcaption>${esc(state.caption ?? (state.close ? 'Close-up of the screen, demo display' : 'Demo display, 1280 × 760 at twice the pixels'))}. Open the picture for full size.</figcaption>
    </figure>
    <div class="head" aria-hidden="true"><span></span><span>Control</span><span>Fed by</span><span>Click or key</span></div>
    <ol class="key">
${rows}
    </ol>
  </section>`;
}

/** Every numbered place each ID appears, in page order. */
function placesOf(states) {
  const places = new Map(READOUTS.map((r) => [r.id, []]));
  for (const st of states) st.items.forEach((it, i) => it.ids.forEach((id) => places.get(id).push({ st, n: i + 1 })));
  return places;
}

function index(states) {
  const places = placesOf(states);
  const row = (r) => {
    const where = places.get(r.id);
    const on = where.length
      ? where.map(({ st, n }) => `<a href="#${esc(st.id)}-${n}">${esc(st.short ?? st.title)} ${n}</a>`).join(', ')
      : '<span class="hud">Not on a picture.</span>';
    const hears = r.family === 'control'
      ? '<span class="hud">A control: it stays on the HUD.</span>'
      : r.world.length
      ? `${r.world.map((f) => `<code>${esc(f)}</code>`).join(' ')}${r.worldNote ? `<span class="set">${rich(r.worldNote)}</span>` : ''}`
      : `<span class="hud">Nothing: it stays on the HUD.</span>${r.worldNote ? `<span class="set">${rich(r.worldNote)}</span>` : ''}`;
    return `      <div class="ro" id="ro-${esc(r.id)}">
        <div class="id"><code>${esc(r.id)}</code></div>
        <div class="what"><b>${esc(r.name)}</b>${rich(r.tells)}${r.setting ? `<span class="set">${rich(r.setting)}</span>` : ''}</div>
        <div class="places"><span class="lbl">On the pictures</span>${on}</div>
        <div class="hears"><span class="lbl">A world hears</span>${hears}</div>
      </div>`;
  };
  const families = FAMILIES.map((f) => {
    const rows = READOUTS.filter((r) => r.family === f.id);
    return `    <div class="family">
      <h3>${esc(f.name)}</h3>
      <p class="note">${rich(f.note)}</p>
${rows.map(row).join('\n')}
    </div>`;
  }).join('\n');
  return `  <section id="index">
    <div class="eyebrow">Index</div>
    <h2>Every readout and control by ID</h2>
    <p class="intro">An ID names the information, not the widget, so it stays the same in every habitat and every layout. Each row links to every numbered place it shows on the pictures below, and says what a pack world hears of it. The <a href="${REPO}/docs/signal-map.md">Signal Map</a> has the signals behind each one.</p>
${families}
  </section>`;
}

function habitats() {
  const rows = READOUTS.filter((r) => r.in)
    .map((r) => {
      const cells = HABITATS.map((h) => (r.in[h.id] ? `<td>${rich(r.in[h.id])}</td>` : '<td class="no">—</td>')).join('');
      return `        <tr><th scope="row">${esc(r.name)}<a class="chip" href="#ro-${esc(r.id)}">${esc(r.id)}</a></th>${cells}</tr>`;
    })
    .join('\n');
  const head = HABITATS.map((h) => `<th scope="col">${esc(h.name)}<small>${rich(h.note)}</small></th>`).join('');
  return `  <section id="habitats">
    <div class="eyebrow">Habitats</div>
    <h2>One set of readouts, many habitats</h2>
    <p class="intro">A habitat is what fills the stage: the drawn car journeys, the video tour, or a pack world such as the Widget Factory or the Harvest Garden. Every habitat today shares the car's HUD, folded over a pack world. What changes is how its stage shows the session. Read across a row to see one readout in each habitat. A dash means that habitat leaves it to the HUD.</p>
    <p class="intro">Whatever a habitat looks like, and wherever its maker puts things, it keeps these rules:</p>
    <ol class="rules">
      <li><strong>Attention stays in view.</strong> The bell, the alert badges and the stop pill show over any world, even with the HUD folded, and clicking any of them goes where you act (<a class="chip" href="#ro-attention.alerts">attention.alerts</a> <a class="chip" href="#ro-attention.stop">attention.stop</a>). A world's own cue stays in view too: whatever the frame's shape, the Garden's lamp and the Factory's wall lamp step in from a cropped edge and stay below the HUD's top bar.</li>
      <li><strong>Stop with the car.</strong> While <code>motion.stopped</code> holds, the world holds still: nothing builds while someone waits for you.</li>
      <li><strong>No words on the stage.</strong> Names, numbers and text stay on the HUD. The stage shows readouts as motion and things.</li>
      <li><strong>Quiet while things go well.</strong> Calm, regular motion while cruising; save change for a change of state.</li>
      <li><strong>Only what it hears.</strong> A pack world gets the fields in the index's <em>A world hears</em> column and nothing else: never file names, branch names, PR titles or the agent's words.</li>
    </ol>
    <div class="scroll">
      <table class="rosetta">
        <thead><tr><th scope="col">Readout</th>${head}</tr></thead>
        <tbody>
${rows}
        </tbody>
      </table>
    </div>
    <p class="intro">Making a habitat? Add your own column: for each row, what in your world shows it. <a href="${REPO}/docs/worlds/build-your-own.md">Build your own world</a> has the page, the helper and the rules; <a href="${REPO}/docs/site/cockpit-readouts.json">cockpit-readouts.json</a> has every ID with its world fields and places as data.</p>
  </section>`;
}

export function renderPage(states, { generated, wrap }) {
  const head = `<title>VibeHabitat Cockpit Map</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@500;600;700&family=Barlow:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500&display=swap">
<style>${STYLE}</style>`;
  const body = `<div class="wrap">
  <header>
    <div class="brand">VibeHabitat</div>
    <h1>Cockpit Map</h1>
    <p class="lede">Every readout and control in VibeHabitat, with a stable ID, what feeds it, and where each habitat shows it. The car's dashboard is the reference layout: the numbers on each picture match its key, and every key row carries the IDs it shows.</p>
    <div class="meta"><span>Made ${esc(generated)}</span><span>${READOUTS.length} IDs</span><span>1280 × 760, 2× pixels</span><span>Re-make: npm run cockpit-map</span></div>
  </header>
  <div class="ways">
    <div class="way"><b>By picture</b><p>Each screen below has its controls numbered. The key says what feeds each one, what a click or a key does, and its IDs.</p></div>
    <div class="way"><b>By ID</b><p><code>agents.working</code> is the Agents dial in the car and the gardeners in the Garden. The <a href="#index">index</a> lists every place an ID shows.</p></div>
    <div class="way"><b>Across habitats</b><p>How the car, the video tour, the Factory and the Garden each show the same readout, and the <a href="#habitats">rules</a> every habitat keeps.</p></div>
  </div>
  <nav aria-label="Sections">
    <a href="#index">Index</a>
    <a href="#habitats">Habitats</a>
${states.map((s) => `    <a href="#${esc(s.id)}">${esc(s.short ?? s.title)}</a>`).join('\n')}
  </nav>
${index(states)}
${habitats()}
${states.map(section).join('\n')}
  <footer>
    <p>The <a href="vibehabitat-cockpit-guide.html">Cockpit Customization Guide</a> has the design rules behind these controls and where to change each one.</p>
    <p>The <a href="https://github.com/davidsparrow/vibehabitat/blob/main/docs/signal-map.md">Signal Map</a> has the wiring behind these controls: every signal VibeHabitat listens to, the moment it becomes, and what that moment does to each object.</p>
    <p>Pictures come from the browser demo, which plays a scripted coding session. Behind the car's glass is a still from the California Coast footage, in place of the live scene the app draws today; the Harvest Garden pictures show the live world. The FM radio picture comes from the CLI companion, playing a real station. Made by <code>tools/cockpit-map/</code>: the IDs live in <code>readouts.mjs</code>, the screens in <code>states.mjs</code>.</p>
  </footer>
</div>`;
  if (!wrap) return `${head}\n${body}\n`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${head}
</head>
<body>
${body}
</body>
</html>
`;
}
