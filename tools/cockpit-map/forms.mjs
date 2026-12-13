// Writes every form of the Cockpit Map into docs/site/ from the captured states: the page, the
// same page as one offline file, a PDF printed from the page, and a Markdown copy. With
// `artifact`, also the folder that is published as the shareable page.
import { cpSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';
import { renderMarkdown } from './markdown.mjs';
import { FILES, SITE, renderPage } from './page.mjs';

/** The logo, with no words in it. */
const MARK = 'images/vibehabitat-mark.webp';
/** The shareable page links to the shareable Cockpit Customization Guide. */
const GUIDE_SHARED = 'https://claude.ai/artifact/6Xq9NCpVPQce2ztQFL2EPc';
const SEARCH_NOTE =
  '<meta name="claude:search" content="A field guide to the VibeHabitat coding cockpit. The dashboard picture at the top is a map: point at a control and it lights up, click it to read what feeds it and what a click does, beside a crop of that control. A sticky bar jumps between the dashboard, its console screens, the display modes, the habitats and an index of every readout by stable ID, and searches the page. Light, dark and auto themes. Also called the Dashboard Source Map.">\n';

/** Prints the page to a PDF: letter pages, light, the bar and the downloads left out (the page's print rules). */
async function printPdf(file, path) {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1100, height: 1400 } });
    await page.emulateMedia({ media: 'print', colorScheme: 'light' });
    await page.goto(pathToFileURL(file).href, { waitUntil: 'networkidle' });
    // Pictures load as the reader reaches them; a printer reaches them all at once.
    await page.evaluate(async () => {
      const imgs = [...document.images];
      for (const img of imgs) img.loading = 'eager';
      await Promise.all(imgs.map((img) => img.decode().catch(() => {})));
      await document.fonts.ready;
    });
    const foot = '<div style="width:100%;padding:0 13mm;font:7.5px Helvetica,Arial,sans-serif;color:#8a8d98;display:flex;justify-content:space-between"><span>VibeHabitat Cockpit Map</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>';
    await page.pdf({ path, preferCSSPageSize: true, printBackground: true, displayHeaderFooter: true, headerTemplate: '<span></span>', footerTemplate: foot });
  } finally {
    await browser.close();
  }
}

export async function writeForms(states, { generated, root, pdf, artifact }) {
  const dir = join(root, 'docs/site');
  const at = (name) => join(dir, name);
  const put = (name, text) => {
    writeFileSync(at(name), text);
    console.log(`wrote ${at(name)}`);
  };
  const dataUri = (file, type) => `data:${type};base64,${readFileSync(at(file)).toString('base64')}`;
  const files = Object.fromEntries(states.map((s) => [s.id, s.clean]));
  const numbered = (s) => s.image;

  put(FILES.md, renderMarkdown(states, { generated }));

  // One file, each picture inside it once; anything beside the page is linked on the website.
  put(
    FILES.offline,
    renderPage(states, {
      generated,
      shots: Object.fromEntries(states.map((s) => [s.id, dataUri(s.clean, 'image/jpeg')])),
      mark: dataUri(MARK, 'image/webp'),
      inline: true,
      href: (file) => SITE + file,
      guide: `${SITE}vibehabitat-cockpit-guide.html`,
    }),
  );

  // The page twice: the PDF is printed from it, and then it can say how big each download is.
  const page = (more) => renderPage(states, { generated, shots: files, mark: MARK, numbered, ...more });
  writeFileSync(at(FILES.page), page());
  if (pdf) {
    await printPdf(at(FILES.page), at(FILES.pdf));
    console.log(`wrote ${at(FILES.pdf)}`);
  }
  const sizes = Object.fromEntries(Object.entries(FILES).filter(([, file]) => existsSync(at(file))).map(([key, file]) => [key, statSync(at(file)).size]));
  put(FILES.page, page({ sizes }));

  if (artifact) {
    mkdirSync(artifact, { recursive: true });
    // Its pictures and the JSON travel with it; the other downloads are on the website.
    const html = page({ sizes, head: SEARCH_NOTE, guide: GUIDE_SHARED, href: (file) => (file === FILES.json ? file : SITE + file) });
    writeFileSync(join(artifact, 'index.html'), html);
    cpSync(at(FILES.json), join(artifact, FILES.json));
    cpSync(at('images/controls'), join(artifact, 'images/controls'), { recursive: true });
    cpSync(at(MARK), join(artifact, MARK));
    console.log(`wrote ${artifact} (the shareable page: index.html, its pictures and ${FILES.json})`);
  }
}
