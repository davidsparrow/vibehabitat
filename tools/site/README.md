# vibehabitat.net

The website lives in [`site/`](../../site): plain HTML and CSS with no build step. [`.github/workflows/pages.yml`](../../.github/workflows/pages.yml) publishes it to GitHub Pages whenever `site/` changes on `main`. Preview it locally with `python3 -m http.server -d site 8080`.

## Only finished art

Everything on the site, the README and the social card must show finished art. The worlds (Harvest Garden, Widget Factory) and the drawn journeys (Tokyo, Mars and the rest) still have placeholder art, so they stay off the page and the README until their real art lands.

## The hero video

The clip at the top of the page is the real extension, recorded in VS Code:

1. `npm run build && node tools/site/record-hero.mjs --footage <folder with footage.json> --out <dir>`
   opens a clean VS Code with this checkout, plays the video tour in Tour Mode and plays a short Claude Code session through the real hook script. The car drives, stops for "Claude needs approval · Bash", and drives on after the approval. Frames come from Chrome's screencast at about 30 fps.
2. Check the recording on a contact sheet before cutting. AI footage can carry flaws, such as signs with garbled text.
3. `tools/site/make-media.sh <dir>` cuts and encodes the hero video, poster, overlook still and README GIF. The cut points at the top of the script suit the December 2026 recording.
4. `node tools/site/og-card.mjs` renders the social card (`site/media/og.jpg`) from the overlook still, with the line "Every IDE deserves a Habitat."

`node tools/site/record-scene.mjs --pack <title> --variant <theme> --progress <0..1> --seconds 8 --out <dir>` records any other habitat in VS Code the same way, for a future montage once more worlds have finished art. `--progress` books the journey, quits, moves the saved journey on in the project's workspace state, and resumes it, so a world can be shown well along.

## The habitat stills

`npm run build && node tools/site/stills.mjs [name ...]` takes the page's other pictures from the browser demo, which runs the real engine on a simulated session: the destination board and the Map Drive. Name stills to take only those. It starts its own demo server on `PORT` (default 5177); pick another port if a test run is using that one. The Map Drive needs the internet for its map tiles.

Needs ffmpeg, gifsicle, sqlite3 (for `record-scene.mjs`), the Playwright dev dependency and VS Code in `/Applications`.
