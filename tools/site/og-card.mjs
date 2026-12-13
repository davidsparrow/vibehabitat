// Renders the site's social card (site/media/og.jpg, 1200x630): the overlook stop from the hero
// clip with the name and the line under it. Re-run after changing the still or the wording.
//
//   node tools/site/og-card.mjs
import { chromium } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const site = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'site');
const still = readFileSync(join(site, 'media', 'stop.jpg')).toString('base64');
const icon = readFileSync(join(site, 'favicon.svg')).toString('base64');

const html = `<!doctype html><html><head><style>
  html, body { margin: 0; width: 1200px; height: 630px; overflow: hidden; background: #0b0d13; }
  .still { position: absolute; inset: 0; background: url(data:image/jpeg;base64,${still}) center 38% / cover; }
  .shade { position: absolute; inset: 0; background: linear-gradient(180deg, rgba(11,13,19,0) 42%, rgba(11,13,19,0.9) 70%, rgba(11,13,19,0.97) 84%); }
  .text { position: absolute; left: 56px; right: 56px; bottom: 44px; color: #f4f1ea;
    font-family: Inter, system-ui, -apple-system, 'Helvetica Neue', Arial, sans-serif; }
  .name { display: flex; align-items: center; gap: 14px; font-size: 30px; font-weight: 700; letter-spacing: -0.01em; }
  .name img { width: 40px; height: 40px; }
  .line { font-size: 58px; font-weight: 700; letter-spacing: -0.035em; line-height: 1.05; margin-top: 10px; }
</style></head><body>
  <div class="still"></div><div class="shade"></div>
  <div class="text">
    <div class="name"><img src="data:image/svg+xml;base64,${icon}" alt="">VibeHabitat</div>
    <div class="line">Every IDE deserves a Habitat.</div>
  </div>
</body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
await page.setContent(html, { waitUntil: 'load' });
await page.screenshot({ path: join(site, 'media', 'og.jpg'), type: 'jpeg', quality: 86 });
await browser.close();
console.log('wrote site/media/og.jpg');
