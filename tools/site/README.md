# vibehabitat.net

The website lives in [`site/`](../../site): plain HTML and CSS with no build step. [`.github/workflows/pages.yml`](../../.github/workflows/pages.yml) publishes it to GitHub Pages whenever `site/` changes on `main`. Preview it locally with `python3 -m http.server -d site 8080`.

## The hero video

The clip at the top of the page is the real extension, recorded in VS Code:

1. `npm run build && node tools/site/record-hero.mjs --footage <folder with footage.json> --out <dir>`
   opens a clean VS Code with this checkout, plays the video tour in Tour Mode and plays a short Claude Code session through the real hook script. The car drives, stops for "Claude needs approval · Bash", and drives on after the approval. Frames come from Chrome's screencast at about 30 fps.
2. Check the recording on a contact sheet before cutting. AI footage can carry flaws, such as signs with garbled text.
3. `tools/site/make-media.sh <dir>` cuts and encodes the hero video, poster, overlook still and README GIF. The cut points at the top of the script suit the December 2026 recording.
4. `node tools/site/og-card.mjs` renders the social card (`site/media/og.jpg`) from the overlook still.

Needs ffmpeg, gifsicle, the Playwright dev dependency and VS Code in `/Applications`.
