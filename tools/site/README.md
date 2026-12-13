# vibehabitat.net

The website lives in [`site/`](../../site): plain HTML and CSS with no build step. [`.github/workflows/pages.yml`](../../.github/workflows/pages.yml) publishes it to GitHub Pages whenever `site/` changes on `main`. Preview it locally with `python3 -m http.server -d site 8080`.

## The hero video

The clip at the top of the page is a montage of the real extension, recorded in VS Code: the Harvest Garden, the Widget Factory, the Mars rover, then the California Coast video tour pulling into the Bixby Bridge overlook when Claude asks to run a command. Each recording opens a clean VS Code with this checkout in Tour Mode and plays a short Claude Code session through the real hook script; frames come from Chrome's screencast.

1. **The worlds:** `npm run build`, then for each scene `node tools/site/record-scene.mjs --pack <title> --variant <theme> --progress <0..1> --seconds 8 --out <scenes>/<name>`. The December 2026 cut used `garden` (Harvest Garden, vegetables, 0.8), `factory` (Widget Factory, skateboards, 0.5) and `mars` (Mars Colony Drive, sol-day, 0.6). `--progress` books the journey, quits, moves the saved journey on in the project's workspace state, and resumes it, so the garden has grown.
2. **The coast:** `node tools/site/record-hero.mjs --footage <folder with footage.json> --out <dir>`. The car drives, stops for "Claude needs approval · Bash", and drives on after the approval. Then `tools/site/make-media.sh <dir>` cuts it into `<dir>/coast.mp4` and the overlook still; copy `coast.mp4` into `<scenes>`. AI footage can carry flaws, such as signs with garbled text, so check the recording on a contact sheet first; the cut points at the top of the script suit the December 2026 recording.
3. `tools/site/make-montage.sh <scenes>` joins the four scenes with dissolves into the hero video, its WebM copy, the poster and the README GIF. The in and out points at the top of the script suit the December 2026 recordings.
4. `node tools/site/og-card.mjs` renders the social card (`site/media/og.jpg`): the garden, factory and Mars stills and the overlook still side by side, over the line "Every IDE deserves a Habitat."

## The habitat stills

`npm run build && node tools/site/stills.mjs [name ...]` takes the page's other pictures from the browser demo, which runs the real engine on a simulated session: the destination board, Tokyo, the Harvest Garden, the Widget Factory, the Mars rover, the Map Drive and the factory halted for a question. Name stills to take only those. It starts its own demo server on `PORT` (default 5177); pick another port if a test run is using that one. The Map Drive needs the internet for its map tiles.

Needs ffmpeg, gifsicle, sqlite3, the Playwright dev dependency and VS Code in `/Applications`.
