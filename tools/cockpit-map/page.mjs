// Renders the Cockpit Map page from the captured states and the readout catalogue.
//
// The page is a field guide: a sticky bar to jump and search, the dashboard itself as the way in
// (every control on it a hotspot), then one control per row, its words in two thirds of the
// width and its crop of the picture in the last third. A hotspot picture, a tile and every crop
// of one screen are the same clean picture, placed by percentages: an <img> where the page sits
// among its files (so pictures load as the reader reaches them, and a PDF holds each one once),
// a CSS background named once on :root (--shot-<id>) in the offline form, which carries each
// picture a single time as a data: URI.
import { FAMILIES, HABITATS, READOUTS } from './readouts.mjs';

const REPO = 'https://github.com/davidsparrow/vibehabitat/blob/main';
/** Where the map is served from the website; the offline and shareable forms link here. */
export const SITE = 'https://vibehabitat.net/cockpit-map/';
export const FILES = {
  page: 'vibehabitat-cockpit-map.html',
  offline: 'vibehabitat-cockpit-map-offline.html',
  pdf: 'vibehabitat-cockpit-map.pdf',
  md: 'vibehabitat-cockpit-map.md',
  json: 'cockpit-readouts.json',
};
const NONE = 'Nothing to press.';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Key text: `R` becomes a key cap, *word* italics. Everything else is plain text. */
const rich = (s) =>
  esc(s)
    .replace(/`([^`]+)`/g, '<kbd>$1</kbd>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>');

/** Key text with its marks taken off, for labels and tooltips. */
const plain = (s) => String(s).replace(/[`*]/g, '');

const STYLE = `
/* Layout: a field guide. A sticky bar to jump and search; the dashboard as the way in, every control a hotspot;
   then one control per row, words in two thirds, its crop in the last third. No rules between sections:
   space and a soft glow at the top of each chapter do that work. */
:root{
  --bg:#f6f1e7; --sunk:#ece5d5; --raised:#fffdf7; --ink:#191a21; --ink-2:#474a57; --ink-3:#6a6d7c;
  --line:rgba(25,26,33,.12); --accent:#a3470b; --accent-ink:#fffaf2; --glow:rgba(226,118,36,.17);
  --hot:#ffb35c; --shade:0 28px 60px -34px rgba(70,44,10,.55);
  --display:"Fraunces",Georgia,"Times New Roman",serif; --body:"Montserrat","Helvetica Neue",Arial,sans-serif; --mono:"IBM Plex Mono",Menlo,Consolas,monospace;
  --head:60px; --wrap:1120px;
  color-scheme:light;
}
@media (prefers-color-scheme: dark){ :root:not([data-theme="light"]){
  --bg:#0b0d13; --sunk:#07090d; --raised:#151924; --ink:#f4f1ea; --ink-2:#c4c2bf; --ink-3:#8d91a0;
  --line:rgba(255,255,255,.11); --accent:#ffb35c; --accent-ink:#1d1206; --glow:rgba(255,154,100,.13);
  --shade:0 30px 70px -34px rgba(0,0,0,.95); color-scheme:dark; } }
:root[data-theme="dark"]{
  --bg:#0b0d13; --sunk:#07090d; --raised:#151924; --ink:#f4f1ea; --ink-2:#c4c2bf; --ink-3:#8d91a0;
  --line:rgba(255,255,255,.11); --accent:#ffb35c; --accent-ink:#1d1206; --glow:rgba(255,154,100,.13);
  --shade:0 30px 70px -34px rgba(0,0,0,.95); color-scheme:dark; }
*{box-sizing:border-box}
html{scroll-padding-top:calc(var(--head) + 22px);-webkit-text-size-adjust:100%}
@media (prefers-reduced-motion: no-preference){ html{scroll-behavior:smooth} }
body{margin:0;background:var(--bg);color:var(--ink);font-family:var(--body);font-size:16.5px;line-height:1.65;-webkit-font-smoothing:antialiased}
a{color:inherit}
:focus-visible{outline:2px solid var(--accent);outline-offset:3px;border-radius:6px}
h1,h2,h3,h4,p,ol,ul,dl,dd,figure{margin:0}
h1,h2,h3{font-family:var(--display);text-wrap:balance;letter-spacing:-.015em}
code,kbd{font-family:var(--mono);font-size:.86em}
kbd{background:var(--raised);box-shadow:inset 0 0 0 1px var(--line),0 1.5px 0 var(--line);border-radius:5px;padding:1px 6px;white-space:nowrap}
.wrap{max-width:var(--wrap);margin-inline:auto;padding-inline:24px}
.eyebrow{font-weight:600;font-size:.74rem;letter-spacing:.17em;text-transform:uppercase;color:var(--accent)}
.skip{position:absolute;left:-999px}
.skip:focus{left:12px;top:12px;z-index:99;background:var(--raised);padding:8px 14px;border-radius:8px}

/* The bar: brand, the chapters, search, theme. It stays; the page, logo and all, scrolls behind it. */
.bar{position:sticky;top:0;z-index:60;background:color-mix(in srgb,var(--bg) 88%,transparent);-webkit-backdrop-filter:saturate(1.5) blur(20px);backdrop-filter:saturate(1.5) blur(20px)}
.bar-in{max-width:1360px;margin-inline:auto;padding-inline:20px;min-height:var(--head);display:flex;align-items:center;gap:8px 16px}
.brand{display:flex;align-items:center;gap:10px;text-decoration:none;font-family:var(--display);font-weight:800;font-size:1.1rem;letter-spacing:-.01em;white-space:nowrap}
.mark{display:block;background:var(--mark) center / contain no-repeat}
.brand .mark{width:32px;height:32px}
.tabs{display:flex;gap:2px;margin-inline:auto;overflow-x:auto;scrollbar-width:none;min-width:0}
.tabs::-webkit-scrollbar{display:none}
.tabs a{padding:7px 13px;border-radius:999px;font-weight:600;font-size:.86rem;color:var(--ink-2);text-decoration:none;white-space:nowrap}
.tabs a:hover{color:var(--ink);background:var(--sunk)}
.tabs a[aria-current="true"]{color:var(--accent);background:var(--raised);box-shadow:inset 0 0 0 1px var(--line)}
.find{display:flex;align-items:center;gap:2px;height:36px;padding:0 4px 0 12px;border-radius:999px;background:var(--raised);box-shadow:inset 0 0 0 1px var(--line);color:var(--ink-3)}
.find:focus-within{box-shadow:inset 0 0 0 2px var(--accent)}
.find svg{width:15px;height:15px;flex:none}
.find input{width:148px;min-width:0;border:0;outline:0;background:transparent;color:var(--ink);font:inherit;font-size:.88rem;padding:0 6px}
.find input::placeholder{color:var(--ink-3)}
.find input::-webkit-search-cancel-button{display:none}
.find-count{font-family:var(--mono);font-size:.72rem;white-space:nowrap;font-variant-numeric:tabular-nums}
.find button{width:28px;height:28px;display:grid;place-items:center;padding:0;border:0;border-radius:50%;background:transparent;color:var(--ink-2);cursor:pointer}
.find button:hover{background:var(--sunk);color:var(--ink)}
.find:not(.has-hits) button,.find:not(.has-query) .find-count{display:none}
.theme{flex:none;width:36px;height:36px;display:grid;place-items:center;padding:0;border:0;border-radius:10px;background:transparent;color:var(--ink-2);cursor:pointer;box-shadow:inset 0 0 0 1px var(--line)}
.theme:hover{color:var(--ink);background:var(--sunk)}
.theme svg{display:none;width:17px;height:17px}
.theme[data-mode="light"] .ic-light,.theme[data-mode="dark"] .ic-dark,.theme[data-mode="auto"] .ic-auto{display:block}
mark.hit{background:color-mix(in srgb,var(--hot) 55%,transparent);color:inherit;border-radius:3px;padding:0 1px}
mark.hit.cur{background:var(--hot);color:#1d1206;box-shadow:0 0 0 3px color-mix(in srgb,var(--hot) 45%,transparent)}

/* Home: the logo, the name, and the dashboard as a picture you can point at. */
.home{background:radial-gradient(1100px 560px at 50% -120px,var(--glow),transparent 70%)}
.home .wrap{max-width:1240px;display:flex;flex-direction:column;align-items:center;gap:16px;padding-block:26px 84px;text-align:center}
.home .mark{width:clamp(170px,19vw,250px);aspect-ratio:1}
h1{font-weight:900;font-size:clamp(2.9rem,7.4vw,5.2rem);line-height:.95}
.lede{max-width:60ch;font-size:1.1rem;color:var(--ink-2)}
.meta{display:flex;flex-wrap:wrap;gap:4px 20px;font-family:var(--mono);font-size:.76rem}
.home .shot{width:100%;margin-top:22px}

/* A picture with its controls as hotspots. Each lights up under the pointer and names itself below. */
.shot{display:flex;flex-direction:column;gap:12px}
.shot-pan{overflow-x:auto;border-radius:16px;box-shadow:var(--shade)}
.shot-img{position:relative;isolation:isolate;overflow:hidden;min-width:640px;container-type:inline-size;background-color:#05070c;background-repeat:no-repeat}
.pic{position:absolute;display:block;max-width:none;height:auto;left:0;top:0}
.hs{position:absolute;border-radius:6px;transition:box-shadow .16s ease,background-color .16s ease}
.hs-n{position:absolute;z-index:400;pointer-events:none;transform:translate(-50%,-50%);min-width:1.75em;height:1.75em;padding:0 .3em;border-radius:999px;background:var(--hot);color:#1d1206;font:normal 700 clamp(8.5px,1.05cqw,11.5px)/1.75em var(--body);text-align:center;font-variant-numeric:tabular-nums;box-shadow:0 1px 4px rgba(0,0,0,.65);transition:transform .16s ease}
.hs-n.hs-in{transform:translate(35%,35%)}
.hs:hover,.hs:focus-visible,.hs.lit{outline:0;background-color:rgba(255,179,92,.1);box-shadow:0 0 0 2px var(--hot),0 0 26px 5px rgba(255,179,92,.5),0 0 0 200vmax rgba(5,7,12,.45)}
.hs:hover + .hs-n,.hs:focus-visible + .hs-n,.hs.lit + .hs-n{transform:translate(-50%,-50%) scale(1.25)}
.hs:hover + .hs-in,.hs:focus-visible + .hs-in,.hs.lit + .hs-in{transform:translate(35%,35%) scale(1.25)}
.shot figcaption{display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;gap:4px 24px;text-align:left;font-size:.84rem;color:var(--ink-3)}
.shot-read{font-weight:600;color:var(--ink-2);min-height:1.65em}
.shot-read b{color:var(--ink);font-weight:700}
.shot-read code{color:var(--accent);margin-left:.6em}
.shot-note a{color:var(--ink-2)}

/* Three ways in. */
.ways .wrap{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:36px 56px;padding-block:28px 96px}
.way{display:flex;flex-direction:column;gap:8px}
.way h2{font-size:1.5rem;font-weight:700}
.way p{color:var(--ink-2);font-size:.98rem}
.way a,.prose a,.entry-text a:not(.chip),.foot a,.shot-note a{text-decoration-color:color-mix(in srgb,var(--accent) 60%,transparent);text-underline-offset:3px}
.way a:hover,.prose a:hover,.entry-text a:not(.chip):hover,.foot a:hover,.shot-note a:hover{color:var(--accent)}

/* A chapter: a soft glow where it begins, a title, and its pictures as tiles to jump by. */
.chapter{background:radial-gradient(900px 300px at 50% 0,var(--glow),transparent 72%);padding-block:104px 40px}
.chapter > .wrap{display:flex;flex-direction:column;gap:96px}
.chapter-head{display:flex;flex-direction:column;gap:16px}
.chapter-head h2{font-weight:800;font-size:clamp(2.3rem,5.4vw,3.7rem);line-height:1}
.prose{max-width:64ch;color:var(--ink-2)}
.prose strong{color:var(--ink)}
.tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(168px,1fr));gap:22px 18px;margin-top:22px}
.tile{display:flex;flex-direction:column;gap:6px;text-decoration:none}
.tile-img{position:relative;overflow:hidden;display:block;aspect-ratio:16/10;border-radius:12px;background-color:#05070c;box-shadow:var(--shade);transition:transform .18s ease,box-shadow .18s ease}
.tile:hover .tile-img,.tile:focus-visible .tile-img{transform:translateY(-3px);box-shadow:0 0 0 2px var(--hot),var(--shade)}
.tile-name{font-weight:600;font-size:.93rem;line-height:1.3;margin-top:4px}
.tile-meta{font-size:.78rem;color:var(--ink-3)}

/* One picture and its controls. */
.view{display:flex;flex-direction:column;gap:30px}
.view-head{display:flex;flex-direction:column;gap:12px}
.view-head h3{font-weight:700;font-size:clamp(1.7rem,3.4vw,2.3rem);line-height:1.08}
.entries{list-style:none;padding:0;display:flex;flex-direction:column;gap:14px}

/* One control: its words on the left, never wider than two thirds; its crop of the picture on the right. */
.entry{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,1fr);gap:20px 48px;align-items:start;padding:22px 0;border-radius:18px;transition:background-color .3s ease,box-shadow .3s ease}
.entry:target{background-color:color-mix(in srgb,var(--hot) 13%,transparent);box-shadow:0 0 0 18px color-mix(in srgb,var(--hot) 13%,transparent)}
.entry-text{display:flex;flex-direction:column;gap:12px;max-width:62ch;min-width:0}
.entry-name{display:flex;align-items:center;gap:12px}
.entry-name h4{font-size:1.16rem;font-weight:700;line-height:1.3}
.n{flex:none;min-width:26px;height:26px;padding:0 6px;border-radius:999px;background:var(--accent);color:var(--accent-ink);font:700 .8rem/26px var(--body);text-align:center;font-variant-numeric:tabular-nums}
.ids{display:flex;flex-wrap:wrap;gap:6px}
.chip{font-family:var(--mono);font-size:.74rem;font-weight:500;line-height:1.7;color:var(--ink-2);background:var(--raised);box-shadow:inset 0 0 0 1px var(--line);border-radius:6px;padding:0 8px;text-decoration:none;white-space:nowrap}
a.chip:hover,a.chip:focus-visible{color:var(--accent);box-shadow:inset 0 0 0 1px var(--accent)}
.chip.none{font-family:var(--body);font-style:italic;color:var(--ink-3)}
.facts{display:flex;flex-direction:column;gap:10px}
.facts.pair{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:14px 32px}
.facts dt{font-weight:600;font-size:.7rem;letter-spacing:.15em;text-transform:uppercase;color:var(--ink-3)}
.facts dd{color:var(--ink-2);font-size:.97rem}
.facts dd.quiet,.quiet{color:var(--ink-3)}
.crop{position:relative;display:block;aspect-ratio:16/10;overflow:hidden;border-radius:14px;background-color:#05070c;background-repeat:no-repeat;box-shadow:var(--shade)}
.spot{position:absolute;border-radius:5px;box-shadow:0 0 0 2px var(--hot),0 0 18px 3px rgba(255,179,92,.45),0 0 0 999px rgba(5,7,12,.5);transition:box-shadow .18s ease}
a.crop:hover .spot,a.crop:focus-visible .spot{box-shadow:0 0 0 2px var(--hot),0 0 26px 6px rgba(255,179,92,.7),0 0 0 999px rgba(5,7,12,.28)}

/* The index: one readout per row, the same shape as a control. */
.family{display:flex;flex-direction:column;gap:14px}
.family-head{display:flex;flex-direction:column;gap:6px}
.family-head h3{font-weight:700;font-size:clamp(1.7rem,3.4vw,2.3rem);line-height:1.08}
.ro-id{font-size:.95rem;font-weight:500;color:var(--accent);word-break:break-word}
.ro .entry-name{flex-direction:column;align-items:flex-start;gap:4px}
.ro .set{color:var(--ink-3);font-size:.93rem}
.ro .facts dd a{white-space:nowrap}
.ro .facts dd code{color:var(--ink)}
.ro .facts .set{display:block;margin-top:4px}

/* Habitats: the rules every habitat keeps, and one readout across them all. */
.rules{padding-left:1.3em;display:flex;flex-direction:column;gap:14px;max-width:64ch;color:var(--ink-2)}
.rules strong{color:var(--ink)}
.rules li::marker{font-family:var(--display);font-weight:800;color:var(--accent)}
.scroll{overflow-x:auto;border-radius:16px;background:var(--raised);box-shadow:inset 0 0 0 1px var(--line)}
table.rosetta{border-collapse:collapse;width:100%;min-width:820px;font-size:.92rem}
table.rosetta th,table.rosetta td{text-align:left;vertical-align:top;padding:14px 18px;border-bottom:1px solid var(--line)}
table.rosetta thead th{font-weight:700;font-size:.95rem}
table.rosetta thead th small{display:block;font-weight:400;font-size:.78rem;line-height:1.45;color:var(--ink-3);margin-top:4px}
table.rosetta tbody th{font-weight:600;white-space:nowrap}
table.rosetta tbody th .chip{display:block;width:fit-content;margin-top:6px}
table.rosetta td{color:var(--ink-2)}
table.rosetta td.no{color:var(--ink-3)}
table.rosetta tbody tr:last-child th,table.rosetta tbody tr:last-child td{border-bottom:0}

/* Take it with you. */
.gets{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:18px}
.get{display:flex;flex-direction:column;gap:8px;padding:22px 22px 20px;border-radius:16px;background:var(--raised);box-shadow:inset 0 0 0 1px var(--line);text-decoration:none;transition:box-shadow .18s ease,transform .18s ease}
.get:hover,.get:focus-visible{box-shadow:inset 0 0 0 2px var(--accent);transform:translateY(-2px)}
.get b{font-family:var(--display);font-weight:800;font-size:1.5rem;line-height:1.1}
.get span{color:var(--ink-2);font-size:.93rem}
.get small{margin-top:auto;padding-top:8px;font-family:var(--mono);font-size:.74rem;color:var(--ink-3)}

.foot{padding-block:40px 96px}
.foot .wrap{display:flex;flex-direction:column;gap:12px;color:var(--ink-3);font-size:.9rem}
.foot p{max-width:72ch}

@media (max-width:1060px){
  :root{--head:104px}
  .bar-in{flex-wrap:wrap;padding-block:8px 6px}
  .brand{margin-right:auto}
  .tabs{order:3;flex-basis:100%;margin-inline:-8px}
}
@media (max-width:760px){
  body{font-size:16px}
  .entry{grid-template-columns:minmax(0,1fr);padding-block:18px}
  .crop{order:-1;max-width:440px}
  .chapter{padding-top:72px}
  .chapter > .wrap{gap:68px}
  .brand span{display:none}
  .find input{width:96px}
}
@media (prefers-reduced-motion: reduce){ *{transition:none!important} }

/* On paper: light, no bar, one picture to a page with its controls after it. */
@page{size:letter;margin:14mm 13mm}
@media print{
  :root{--bg:#fff;--sunk:#f3f0e9;--raised:#fff;--ink:#16171d;--ink-2:#3b3e4a;--ink-3:#676a78;--line:rgba(25,26,33,.16);--accent:#a3470b;--accent-ink:#fff;--glow:transparent;--shade:none}
  *{-webkit-print-color-adjust:exact;print-color-adjust:exact}
  body{font-size:10.5pt;line-height:1.5}
  .bar,.skip,.no-print,.shot-read{display:none!important}
  .home .wrap{padding-block:0 24px}
  .home .mark{width:150px}
  .chapter{padding-block:0;background:none;break-before:page}
  /* Plain blocks break across pages most reliably; margins stand in for the gaps. */
  .chapter > .wrap,.view,.entries,.family,.chapter-head,.view-head,.family-head{display:block}
  .chapter-head > * + *,.view-head > * + *,.family-head > * + *{margin-top:8px}
  .chapter-head,.view-head,.family-head{margin-bottom:16px;break-after:avoid}
  .view{break-before:page}
  .chapter-head + .view{break-before:auto}
  .family{margin-top:26px}
  .tiles{display:none}
  .shot{margin-bottom:14px;break-inside:avoid}
  .shot-pan{overflow:visible;box-shadow:none}
  .shot-img{min-width:0}
  .hs:not(:has(+ .hs-n)){display:none}
  .entry{padding:9px 0;break-inside:avoid;grid-template-columns:minmax(0,2.4fr) minmax(0,1fr);gap:10px 26px}
  .crop,tr{break-inside:avoid}
  .scroll{overflow:visible;margin-block:14px}
  .rules{margin-bottom:8px}
  table.rosetta{min-width:0;font-size:8.5pt}
  table.rosetta th,table.rosetta td{padding:7px 8px}
  .ways .wrap{grid-template-columns:repeat(3,minmax(0,1fr));gap:20px;padding-block:8px 0}
  .way{break-inside:avoid}
  .way h2{font-size:1.15rem}
  a{text-decoration:none}
}
`;

/** Runs in <head>, so a saved Light or Dark is on before the first paint. */
const THEME_HEAD = `(function(){try{var m=localStorage.getItem('vibehabitat-theme');if(m==='light'||m==='dark')document.documentElement.setAttribute('data-theme',m)}catch(e){}})();`;

const SCRIPT = `
(function () {
  var root = document.documentElement;
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var all = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); };
  var calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* Theme: one button, one icon. Each press steps Light, Dark, Auto. */
  var ORDER = ['light', 'dark', 'auto'], LABEL = { light: 'Light', dark: 'Dark', auto: 'Auto' };
  var themeBtn = $('.theme');
  function mode() { var t = root.getAttribute('data-theme'); return t === 'light' || t === 'dark' ? t : 'auto'; }
  function next(m) { return ORDER[(ORDER.indexOf(m) + 1) % 3]; }
  function paintTheme() {
    var m = mode();
    themeBtn.setAttribute('data-mode', m);
    themeBtn.setAttribute('aria-label', 'Theme: ' + LABEL[m] + '. Switch to ' + LABEL[next(m)]);
    themeBtn.title = 'Theme: ' + LABEL[m];
  }
  themeBtn.addEventListener('click', function () {
    var m = next(mode());
    if (m === 'auto') root.removeAttribute('data-theme'); else root.setAttribute('data-theme', m);
    try { if (m === 'auto') localStorage.removeItem('vibehabitat-theme'); else localStorage.setItem('vibehabitat-theme', m); } catch (e) {}
    paintTheme();
  });
  paintTheme();

  /* Hotspots name themselves under their picture. */
  function read(hs) {
    var out = $('.shot-read', hs.closest('.shot'));
    if (!out) return;
    if (!out.idle) out.idle = out.textContent;
    out.textContent = '';
    if (hs.dataset.n) out.appendChild(document.createTextNode(hs.dataset.n + '  '));
    var b = document.createElement('b'); b.textContent = hs.dataset.name; out.appendChild(b);
    if (hs.dataset.ids) { var c = document.createElement('code'); c.textContent = hs.dataset.ids; out.appendChild(c); }
  }
  function unread(hs) { var out = $('.shot-read', hs.closest('.shot')); if (out && out.idle) out.textContent = out.idle; }
  ['mouseover', 'focusin'].forEach(function (ev) { document.addEventListener(ev, function (e) { var hs = e.target.closest && e.target.closest('.hs'); if (hs) read(hs); }); });
  ['mouseout', 'focusout'].forEach(function (ev) { document.addEventListener(ev, function (e) { var hs = e.target.closest && e.target.closest('.hs'); if (hs) unread(hs); }); });

  /* A crop leads back to its picture, and lights its hotspot there for a moment. */
  document.addEventListener('click', function (e) {
    var crop = e.target.closest && e.target.closest('a.crop[data-hs]');
    if (!crop) return;
    var hs = $('.hs[href="#' + crop.dataset.hs + '"]');
    if (!hs) return;
    hs.classList.add('lit'); read(hs);
    setTimeout(function () { hs.classList.remove('lit'); unread(hs); }, 2600);
  });

  /* The bar shows which chapter is on screen. */
  var links = all('.tabs a');
  var chapters = links.map(function (a) { return document.getElementById(a.getAttribute('href').slice(1)); });
  function spy() {
    var line = innerHeight * 0.35, on = 0;
    chapters.forEach(function (c, i) { if (c && c.getBoundingClientRect().top <= line) on = i; });
    links.forEach(function (a, i) { if (i === on) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
  }
  var ticking = false;
  addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(function () { ticking = false; spy(); }); } }, { passive: true });
  spy();

  /* Search: every match on the page is marked; Enter and the arrows step through them. */
  var main = $('main'), box = $('.find'), input = $('#find-q'), count = $('.find-count');
  var hits = [], cur = -1, timer = 0;
  function clear() {
    hits.forEach(function (m) { var p = m.parentNode; if (!p) return; p.replaceChild(document.createTextNode(m.textContent), m); p.normalize(); });
    hits = []; cur = -1;
  }
  function paintFind() {
    box.classList.toggle('has-query', input.value.trim().length > 1);
    box.classList.toggle('has-hits', hits.length > 0);
    count.textContent = hits.length ? (cur + 1) + ' / ' + hits.length : 'No match';
  }
  function go(i, quiet) {
    if (!hits.length) return;
    if (cur >= 0) hits[cur].classList.remove('cur');
    cur = (i + hits.length) % hits.length;
    hits[cur].classList.add('cur');
    if (!quiet) hits[cur].scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' });
    paintFind();
  }
  function search() {
    clear();
    var q = input.value.trim().toLowerCase();
    if (q.length < 2) { paintFind(); return; }
    var walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT, { acceptNode: function (n) {
      var p = n.parentElement;
      if (!p || p.closest('script,style,.shot-read')) return NodeFilter.FILTER_REJECT;
      return n.nodeValue.toLowerCase().indexOf(q) >= 0 ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
    } });
    var nodes = [], n;
    while ((n = walker.nextNode())) nodes.push(n);
    nodes.forEach(function (node) {
      var rest = node, i;
      while (rest && (i = rest.nodeValue.toLowerCase().indexOf(q)) >= 0) {
        var hit = rest.splitText(i);
        rest = hit.splitText(q.length);
        var m = document.createElement('mark'); m.className = 'hit';
        hit.parentNode.replaceChild(m, hit); m.appendChild(hit);
        hits.push(m);
      }
    });
    /* Start from the first match at or below where the reader is. */
    var first = 0;
    for (var k = 0; k < hits.length; k++) { if (hits[k].getBoundingClientRect().bottom > 80) { first = k; break; } }
    if (hits.length) go(first); else paintFind();
  }
  input.addEventListener('input', function () { clearTimeout(timer); timer = setTimeout(search, 180); });
  input.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { e.preventDefault(); clearTimeout(timer); if (!hits.length) search(); else go(cur + (e.shiftKey ? -1 : 1)); }
    if (e.key === 'Escape') { input.value = ''; clear(); paintFind(); input.blur(); }
  });
  $('.find-prev').addEventListener('click', function () { go(cur - 1); });
  $('.find-next').addEventListener('click', function () { go(cur + 1); });
  box.addEventListener('submit', function (e) { e.preventDefault(); });
  document.addEventListener('keydown', function (e) {
    if (e.key === '/' && !e.metaKey && !e.ctrlKey && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) { e.preventDefault(); input.focus(); input.select(); }
  });
})();
`;

const ICONS = {
  search: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="8.8" cy="8.8" r="5.3"/><path d="m13 13 4 4"/></svg>',
  up: '<svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 5-5 5 5"/></svg>',
  down: '<svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 8 5 5 5-5"/></svg>',
  light: '<svg class="ic-light" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="10" cy="10" r="3.4"/><path d="M10 2.5v1.8M10 15.7v1.8M2.5 10h1.8M15.7 10h1.8M4.7 4.7l1.3 1.3M14 14l1.3 1.3M4.7 15.3 6 14M14 6l1.3-1.3"/></svg>',
  dark: '<svg class="ic-dark" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="M16 12.2A6.5 6.5 0 0 1 7.8 4a6.5 6.5 0 1 0 8.2 8.2z"/></svg>',
  auto: '<svg class="ic-auto" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5a3 3 0 1 0-5.997.125 4 4 0 0 0-2.526 5.77 4 4 0 0 0 .556 6.588A4 4 0 1 0 12 18Z"/><path d="M12 5a3 3 0 1 1 5.997.125 4 4 0 0 1 2.526 5.77 4 4 0 0 1-.556 6.588A4 4 0 1 1 12 18Z"/><path d="M15 13a4.5 4.5 0 0 1-3-4 4.5 4.5 0 0 1-3 4"/><path d="M17.6 6.5a3 3 0 0 0 .4-1.375M6.003 5.125A3 3 0 0 0 6.401 6.5M3.477 10.896a4 4 0 0 1 .585-.396M19.938 10.5a4 4 0 0 1 .585.396M6 18a4 4 0 0 1-1.967-.516M19.967 17.484A4 4 0 0 1 18 18"/></svg>',
};

/** The chapters of the page, in order. `group` picks the pictures that belong to one. */
const CHAPTERS = [
  { id: 'dashboard', nav: 'Dashboard', group: 'dash', eyebrow: 'The reference layout', title: 'On the dashboard', lede: "The car's dashboard shows every readout at once, so it is the layout the others are measured against. A habitat may show the same things its own way." },
  { id: 'screens', nav: 'Screens', group: 'tab', eyebrow: 'In the middle of the dash', title: 'The console screens', lede: 'Six tabs share the screen in the middle of the dashboard: Nav, Radio, PRs, Trip, Console and Alerts.' },
  { id: 'modes', nav: 'Modes', group: 'mode', eyebrow: 'How much is in front of the view', title: 'Tour and Work', lede: 'Three display modes. Dash is the dashboard above; Tour clears everything off the view; Work puts your work in panels. Keys `T` `D` `W`.' },
  { id: 'habitats', nav: 'Habitats', group: 'habitat', eyebrow: 'Across habitats', title: 'One set of readouts, many habitats' },
  { id: 'index', nav: 'Index', eyebrow: 'By ID', title: 'Every readout and control' },
  { id: 'get-the-map', nav: 'Download', eyebrow: 'Take it with you', title: 'Download the map' },
];

const BY_ID = new Map(READOUTS.map((r) => [r.id, r]));
const pct = (n) => `${Math.round(n * 1e4) / 100}%`;
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const controls = (n) => `${n} ${n === 1 ? 'control' : 'controls'}`;

/** One chip per ID, each a link to its row in the index; a part of the car with nothing to read says so. */
function chips(ids) {
  if (!ids.length) return '<div class="ids"><span class="chip none">part of the car</span></div>';
  return `<div class="ids">${ids.map((id) => `<a class="chip" href="#ro-${esc(id)}" title="${esc(BY_ID.get(id).name)}">${esc(id)}</a>`).join('')}</div>`;
}

/**
 * A control's crop of its clean picture: 16:10, wide enough to show what is around the control,
 * with the control itself lit. The picture is a background, placed by percentages.
 */
function crop(ctx, state, box) {
  const [W, H, A] = [state.cleanWidth, state.cleanHeight, 16 / 10];
  const [bx, by, bw, bh] = [box[0] * W, box[1] * H, box[2] * W, box[3] * H];
  // At least this much of the picture, so a small control keeps its surroundings: less of a close-up, which is all screen.
  let cw = Math.max(bw * 1.5, Math.min(760, W * 0.45));
  let ch = cw / A;
  if (ch < bh * 1.4) [ch, cw] = [bh * 1.4, bh * 1.4 * A];
  const k = Math.min(1, W / cw, H / ch);
  [cw, ch] = [cw * k, ch * k];
  const cx = clamp(bx + bw / 2 - cw / 2, 0, W - cw);
  const cy = clamp(by + bh / 2 - ch / 2, 0, H - ch);
  const picture = pic(ctx, state, { size: W / cw, x: cx / cw, y: cy / ch, roomX: (W - cw) / cw, roomY: (H - ch) / ch });
  const [l, t] = [Math.max(0, (bx - cx) / cw), Math.max(0, (by - cy) / ch)];
  const [r, b] = [Math.min(1, (bx + bw - cx) / cw), Math.min(1, (by + bh - cy) / ch)];
  // A control that fills its crop needs no light on it.
  const spot = r - l > 0.94 && b - t > 0.94 ? '' : `<span class="spot" style="left:${pct(l)};top:${pct(t)};width:${pct(r - l)};height:${pct(b - t)}"></span>`;
  return { ...picture, spot };
}

/**
 * One clean picture inside a box that clips it. `size` is the picture's width in box widths; `x`
 * and `y` how far its left and top are pushed out, in box widths and heights. With no place, it
 * fills the box. Gives the box's style and what goes inside it.
 */
function pic(ctx, state, place, { eager, cover } = {}) {
  const n = (v) => (v * 100).toFixed(2);
  if (ctx.inline) {
    const where = cover
      ? 'background-size:cover;background-position:center'
      : place
      ? `background-size:${n(place.size)}% auto;background-position:${place.roomX < 0.002 ? 0 : n(place.x / place.roomX)}% ${place.roomY < 0.002 ? 0 : n(place.y / place.roomY)}%`
      : 'background-size:100% 100%';
    return { style: `background-image:var(--shot-${state.id});${where}`, img: '' };
  }
  const where = cover ? 'width:100%;height:100%;object-fit:cover' : place ? `width:${n(place.size)}%;left:-${n(place.x)}%;top:-${n(place.y)}%` : 'width:100%;height:100%';
  return { style: '', img: `<img class="pic" src="${esc(ctx.shots[state.id])}" alt="" width="${state.cleanWidth}" height="${state.cleanHeight}" style="${where}"${eager ? ' fetchpriority="high"' : ' loading="lazy" decoding="async"'}>` };
}

/** The clean picture with every control on it as a link to its row, and the jumps to other sections. */
function shot(ctx, state, { id, note, eager }) {
  const spots = [
    ...state.items.map((it, i) => ({ box: it.box, n: i + 1, name: plain(it.name), ids: it.ids.join('  '), href: `#${state.id}-${i + 1}` })),
    ...(state.jumps ?? []).map((j) => ({ box: j.box, name: j.name, ids: '', href: `#${j.to}` })),
  ];
  // The smaller a hotspot, the higher it sits, so one inside another can still be reached.
  const order = [...spots].sort((a, b) => b.box[2] * b.box[3] - a.box[2] * a.box[3]);
  const links = spots
    .map((s) => {
      const [x, y, w, h] = s.box;
      const label = s.n ? `${s.n}. ${s.name}` : `Go to ${s.name}`;
      const link = `        <a class="hs" href="${esc(s.href)}" style="left:${pct(x)};top:${pct(y)};width:${pct(w)};height:${pct(h)};z-index:${order.indexOf(s) + 1}" data-name="${esc(s.n ? s.name : `${s.name} →`)}"${s.n ? ` data-n="${s.n}"` : ''}${s.ids ? ` data-ids="${esc(s.ids)}"` : ''} aria-label="${esc(label)}"></a>`;
      // Its number rides on the corner, above every hotspot; at the picture's edge it steps inside.
      const badge = s.n ? `<i class="hs-n${x < 0.012 || y < 0.02 ? ' hs-in' : ''}" style="left:${pct(x)};top:${pct(y)}" aria-hidden="true">${s.n}</i>` : '';
      return link + badge;
    })
    .join('\n');
  const p = pic(ctx, state, null, { eager });
  return `    <figure class="shot" id="${esc(id)}">
      <div class="shot-pan">
      <div class="shot-img" role="group" aria-label="${esc(plain(state.title))}: the picture, each control a link to its description" style="aspect-ratio:${state.cleanWidth}/${state.cleanHeight}${p.style ? `;${p.style}` : ''}">
        ${p.img}
${links}
      </div>
      </div>
      <figcaption><span class="shot-read" aria-hidden="true">Point at a control to name it. Click to read about it.</span><span class="shot-note">${note}</span></figcaption>
    </figure>`;
}

function entry(ctx, state, it, i, backTo) {
  const c = crop(ctx, state, it.box);
  const none = it.click === NONE;
  return `      <li class="entry" id="${esc(state.id)}-${i + 1}">
        <div class="entry-text">
          <div class="entry-name"><span class="n">${i + 1}</span><h4>${rich(it.name)}</h4></div>
          ${chips(it.ids)}
          <dl class="facts">
            <div><dt>Fed by</dt><dd>${rich(it.fed)}</dd></div>
            <div><dt>Click or key</dt><dd${none ? ' class="quiet"' : ''}>${rich(it.click)}</dd></div>
          </dl>
        </div>
        <a class="crop" href="#${esc(backTo)}" data-hs="${esc(state.id)}-${i + 1}"${c.style ? ` style="${c.style}"` : ''} aria-label="Show ${esc(plain(it.name))} on the picture">${c.img}${c.spot}</a>
      </li>`;
}

function view(ctx, state) {
  const splash = state.id === 'dash';
  const figure = splash ? 'splash' : `shot-${state.id}`;
  const caption = `${esc(state.caption ?? (state.close ? 'Close-up of the screen, demo display' : 'Demo display, 1280 × 760 at twice the pixels'))}.`;
  const numbered = ctx.numbered ? ` <a href="${esc(ctx.numbered(state))}">Numbered picture, full size</a>` : '';
  return `    <article class="view" id="${esc(state.id)}">
      <div class="view-head">
        <h3>${esc(state.title)}</h3>
        <p class="prose">${rich(state.intro)}${splash ? ' Its picture is the one at the <a href="#splash">top of this page</a>.' : ''}</p>
      </div>
${splash ? '' : `${shot(ctx, state, { id: figure, note: `${caption}${numbered}` })}\n`}      <ol class="entries">
${state.items.map((it, i) => entry(ctx, state, it, i, figure)).join('\n')}
      </ol>
    </article>`;
}

/** A chapter's pictures as tiles to jump by. */
function tiles(ctx, states) {
  return `      <nav class="tiles" aria-label="Pictures in this chapter">
${states.map((s) => { const p = pic(ctx, s, null, { cover: true }); return `        <a class="tile" href="#${esc(s.id)}"><span class="tile-img"${p.style ? ` style="${p.style}"` : ''}>${p.img}</span><span class="tile-name">${esc(s.short ?? s.title)}</span><span class="tile-meta">${controls(s.items.length)}</span></a>`; }).join('\n')}
      </nav>`;
}

/** Every numbered place each ID appears, in page order. */
function placesOf(states) {
  const places = new Map(READOUTS.map((r) => [r.id, []]));
  for (const st of states) st.items.forEach((it, i) => it.ids.forEach((id) => places.get(id).push({ st, it, n: i + 1 })));
  return places;
}

function index(ctx, states) {
  const places = placesOf(states);
  const row = (r) => {
    const where = places.get(r.id);
    const on = where.length
      ? where.map(({ st, n }) => `<a href="#${esc(st.id)}-${n}">${esc(st.short ?? st.title)} ${n}</a>`).join(', ')
      : '<span class="quiet">Not on a picture.</span>';
    const hears = r.family === 'control'
      ? '<span class="quiet">A control: it stays on the HUD.</span>'
      : r.world.length
      ? `${r.world.map((f) => `<code>${esc(f)}</code>`).join(' ')}${r.worldNote ? `<span class="set">${rich(r.worldNote)}</span>` : ''}`
      : `<span class="quiet">Nothing: it stays on the HUD.</span>${r.worldNote ? `<span class="set">${rich(r.worldNote)}</span>` : ''}`;
    // Its picture: the first place it shows.
    const first = where[0];
    const c = first && crop(ctx, first.st, first.it.box);
    return `      <div class="entry ro" id="ro-${esc(r.id)}">
        <div class="entry-text">
          <div class="entry-name"><code class="ro-id">${esc(r.id)}</code><h4>${esc(r.name)}</h4></div>
          <p>${rich(r.tells)}</p>${r.setting ? `\n          <p class="set">${rich(r.setting)}</p>` : ''}
          <dl class="facts pair">
            <div><dt>On the pictures</dt><dd>${on}</dd></div>
            <div><dt>A world hears</dt><dd>${hears}</dd></div>
          </dl>
        </div>${c ? `\n        <a class="crop" href="#${esc(first.st.id)}-${first.n}"${c.style ? ` style="${c.style}"` : ''} aria-label="${esc(r.name)}: ${esc(first.st.short ?? first.st.title)} ${first.n}">${c.img}${c.spot}</a>` : ''}
      </div>`;
  };
  return FAMILIES.map((f) => {
    const rows = READOUTS.filter((r) => r.family === f.id);
    return `    <div class="family" id="family-${esc(f.id)}">
      <div class="family-head">
        <h3>${esc(f.name)}</h3>
        <p class="prose">${rich(f.note)}</p>
      </div>
${rows.map(row).join('\n')}
    </div>`;
  }).join('\n');
}

function habitatsTable() {
  const rows = READOUTS.filter((r) => r.in)
    .map((r) => {
      const cells = HABITATS.map((h) => (r.in[h.id] ? `<td>${rich(r.in[h.id])}</td>` : '<td class="no">—</td>')).join('');
      return `          <tr><th scope="row">${esc(r.name)}<a class="chip" href="#ro-${esc(r.id)}">${esc(r.id)}</a></th>${cells}</tr>`;
    })
    .join('\n');
  const head = HABITATS.map((h) => `<th scope="col">${esc(h.name)}<small>${rich(h.note)}</small></th>`).join('');
  return `    <div class="view" id="habitat-rules">
      <div class="view-head">
        <h3>The rules every habitat keeps</h3>
        <p class="prose">Whatever a habitat looks like, and wherever its maker puts things:</p>
      </div>
      <ol class="rules">
        <li><strong>Attention stays in view.</strong> The bell, the alert badges and the stop pill show over any world, even with the HUD folded, and clicking any of them goes where you act (<a class="chip" href="#ro-attention.alerts">attention.alerts</a> <a class="chip" href="#ro-attention.stop">attention.stop</a>). A world's own cue stays in view too: whatever the frame's shape, the Garden's lamp and the Factory's wall lamp step in from a cropped edge and stay below the HUD's top bar.</li>
        <li><strong>Stop with the car.</strong> While <code>motion.stopped</code> holds, the world holds still: nothing builds while someone waits for you.</li>
        <li><strong>No words on the stage.</strong> Names, numbers and text stay on the HUD. The stage shows readouts as motion and things.</li>
        <li><strong>Quiet while things go well.</strong> Calm, regular motion while cruising; save change for a change of state.</li>
        <li><strong>Only what it hears.</strong> A pack world gets the fields in the index's <em>A world hears</em> column and nothing else: never file names, branch names, PR titles or the agent's words.</li>
      </ol>
    </div>
    <div class="view" id="habitat-table">
      <div class="view-head">
        <h3>One readout in each habitat</h3>
        <p class="prose">Read across a row. A dash means that habitat leaves the readout to the HUD.</p>
      </div>
      <div class="scroll">
        <table class="rosetta">
          <thead><tr><th scope="col">Readout</th>${head}</tr></thead>
          <tbody>
${rows}
          </tbody>
        </table>
      </div>
      <p class="prose">Making a habitat? Add your own column: for each row, what in your world shows it. <a href="${REPO}/docs/worlds/build-your-own.md">Build your own world</a> has the page, the helper and the rules; <a href="#get-the-map">cockpit-readouts.json</a> has every ID with its world fields and places as data.</p>
    </div>`;
}

/** The other forms of the map. `sizes` gives each file's size where it is known. */
function downloads({ href, sizes }) {
  const size = (key) => (sizes?.[key] ? `${(sizes[key] / 1e6).toFixed(sizes[key] < 1e6 ? 2 : 1)} MB` : '');
  const card = (key, name, what, kind) => `      <a class="get" href="${esc(href(FILES[key]))}"><b>${name}</b><span>${what}</span><small>${esc([kind, size(key)].filter(Boolean).join(' · '))}</small></a>`;
  return `    <div class="gets">
${card('pdf', 'PDF', 'To print or read offline. Light pages, every picture numbered, one control per row.', FILES.pdf)}
${card('offline', 'One HTML file', 'This page in a single file, pictures inside it. Hotspots, search and themes work with no connection.', FILES.offline)}
${card('md', 'Markdown', 'Plain tables with the numbered pictures. Reads well on GitHub and is easy to hand to a coding agent.', FILES.md)}
${card('json', 'JSON', 'Every ID as data: what a world hears of it, how each habitat shows it, and each place it is numbered.', FILES.json)}
    </div>`;
}

/**
 * The page. `shots` maps a state's id to the URL of its clean picture, `mark` is the logo's;
 * with `inline` they are data: URIs, each written once. `href` turns a file beside the page into a link:
 * relative where the page sits among its files, the website's address elsewhere. `numbered`
 * gives the link to a state's numbered picture, or is left out. `head` adds lines to <head>.
 */
export function renderPage(states, { generated, shots, mark, inline = false, href = (file) => file, numbered, guide = 'vibehabitat-cockpit-guide.html', sizes, head = '' }) {
  const ctx = { inline, shots, numbered };
  const dash = states.find((s) => s.id === 'dash');
  const inGroup = (g) => states.filter((s) => s.group === g);
  const vars = `:root{--mark:url("${mark}")${inline ? `;${states.map((s) => `--shot-${s.id}:url("${shots[s.id]}")`).join(';')}` : ''}}`;
  const chapterHead = (c, extra = '') => `      <header class="chapter-head">
        <div class="eyebrow">${esc(c.eyebrow)}</div>
        <h2>${esc(c.title)}</h2>
${c.lede ? `        <p class="prose">${rich(c.lede)}</p>\n` : ''}${extra}      </header>`;
  const pictureChapter = (c) => {
    const mine = inGroup(c.group);
    return `  <section class="chapter" id="${c.id}">
    <div class="wrap">
${chapterHead(c, `${tiles(ctx, mine)}\n`)}
${mine.map((s) => view(ctx, s)).join('\n')}
    </div>
  </section>`;
  };
  const [cDash, cScreens, cModes, cHabitats, cIndex, cGet] = CHAPTERS;
  const total = states.reduce((n, s) => n + s.items.length, 0);

  const body = `<a class="skip" href="#main">Skip to the map</a>
<header class="bar">
  <div class="bar-in">
    <a class="brand" href="#top"><i class="mark" aria-hidden="true"></i><span>VibeHabitat</span></a>
    <nav class="tabs" aria-label="Chapters">
      <a href="#top">Home</a>
${CHAPTERS.map((c) => `      <a href="#${c.id}">${esc(c.nav)}</a>`).join('\n')}
    </nav>
    <form class="find" role="search">
      ${ICONS.search}
      <input id="find-q" type="search" placeholder="Search the map" aria-label="Search the map" autocomplete="off" spellcheck="false">
      <span class="find-count" aria-live="polite"></span>
      <button type="button" class="find-prev" aria-label="Previous match">${ICONS.up}</button>
      <button type="button" class="find-next" aria-label="Next match">${ICONS.down}</button>
    </form>
    <button type="button" class="theme" data-mode="auto" aria-label="Theme: Auto. Switch to Light" title="Theme: Auto">${ICONS.light}${ICONS.dark}${ICONS.auto}</button>
  </div>
</header>
<main id="main">
  <section class="home" id="top">
    <div class="wrap">
      <div class="mark" role="img" aria-label="VibeHabitat"></div>
      <h1>Cockpit Map</h1>
      <p class="lede">Every readout and control in VibeHabitat: what feeds it, what a click does, and how each habitat shows it.</p>
${shot(ctx, dash, { id: 'splash', eager: true, note: 'The dashboard, on the demo display. The tabs open their own screens.' })}
    </div>
  </section>
  <section class="ways" aria-label="Three ways to read this map">
    <div class="wrap">
      <div class="way"><h2>By picture</h2><p>Point at the dashboard above, or pick a screen from the bar. Each control has a number, what feeds it, and what a click or a key does.</p></div>
      <div class="way"><h2>By ID</h2><p><code>agents.working</code> is the Agents dial in the car and the gardeners in the Garden. The <a href="#index">index</a> lists every place an ID shows.</p></div>
      <div class="way"><h2>Across habitats</h2><p>How the car, the video tour, the Factory and the Garden each show the same readout, and the <a href="#habitats">rules</a> every habitat keeps.</p></div>
    </div>
  </section>
${pictureChapter(cDash)}
${pictureChapter(cScreens)}
${pictureChapter(cModes)}
  <section class="chapter" id="${cHabitats.id}">
    <div class="wrap">
${chapterHead(cHabitats, `        <p class="prose">A habitat is what fills the stage: the drawn car journeys, the video tour, or a pack world such as the Widget Factory or the Harvest Garden. Every habitat today shares the car's HUD, folded over a pack world. What changes is how its stage shows the session.</p>\n${tiles(ctx, inGroup('habitat'))}\n`)}
${habitatsTable()}
${inGroup('habitat').map((s) => view(ctx, s)).join('\n')}
    </div>
  </section>
  <section class="chapter" id="${cIndex.id}">
    <div class="wrap">
${chapterHead(cIndex, `        <p class="prose">An ID names the information, not the widget, so it stays the same in every habitat and every layout. Each row links to every numbered place it shows on the pictures, and says what a pack world hears of it. The <a href="${REPO}/docs/signal-map.md">Signal Map</a> has the signals behind each one.</p>\n`)}
${index(ctx, states)}
    </div>
  </section>
  <section class="chapter no-print" id="${cGet.id}">
    <div class="wrap">
${chapterHead(cGet, `        <p class="prose">The same map in four other forms, made together with this page.</p>\n`)}
${downloads({ href, sizes })}
    </div>
  </section>
</main>
<footer class="foot">
  <div class="wrap">
    <p>The <a href="${esc(guide)}">Cockpit Customization Guide</a> has the design rules behind these controls and where to change each one. The <a href="${REPO}/docs/signal-map.md">Signal Map</a> has the wiring: every signal VibeHabitat listens to, the moment it becomes, and what that moment does to each object.</p>
    <p>Pictures come from the browser demo, which plays a scripted coding session. Behind the car's glass is a still from the California Coast footage, in place of the live scene the app draws today; the Harvest Garden pictures show the live world. The FM radio pictures come from the CLI companion, playing a real station. Made by <code>tools/cockpit-map/</code>: the IDs live in <code>readouts.mjs</code>, the screens in <code>states.mjs</code>. Re-make it with <code>npm run cockpit-map</code>.</p>
    <p class="meta"><span>${READOUTS.length} IDs</span><span>${states.length} pictures</span><span>${total} numbered controls</span><span>Made ${esc(generated)}</span></p>
  </div>
</footer>
<script>${SCRIPT}</script>`;

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>VibeHabitat Cockpit Map</title>
${head}<script>${THEME_HEAD}</script>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,600..900&family=Montserrat:wght@400;500;600;700&family=IBM+Plex+Mono:wght@400;500&display=swap">
<style>${vars}
${STYLE}</style>
</head>
<body>
${body}
</body>
</html>
`;
}
