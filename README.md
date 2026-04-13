# SVG Hand-Drawn Preview Skill

An agent-oriented skill for turning an SVG into a hand-drawn animation deliverable.

This repository is intentionally small. It contains the skill definition, reusable assets, and deploy-ready static demos.

![Hand-drawn preview](docs/hand-drawn-preview.gif)

Default deliverables:
- `preview.html`
- `player.js`

Default behavior:
- draw SVG paths first
- reveal fills afterward
- preserve source colors as closely as possible
- auto-detect animatable stroke/fill targets when SVG has no `data-draw` / `data-fill`

## Repository Structure

```text
.
├── README.md
├── .gitignore
├── examples
│   └── svg-player-demo
│       ├── 975549_OGFB9T1.svg
│       ├── bilingual-player-demo.html
│       └── svg-player-demo.html
└── skills
    └── svg-hand-drawn-preview
        ├── SKILL.md
        ├── assets
        │   ├── player.js
        │   └── preview-template.html
        └── references
            ├── html-preview-guidelines.md
            └── output-contract.md
```

## Main Files

- Skill entry: `skills/svg-hand-drawn-preview/SKILL.md`
- Reusable player asset: `skills/svg-hand-drawn-preview/assets/player.js`
- Preview template: `skills/svg-hand-drawn-preview/assets/preview-template.html`
- Output contract: `skills/svg-hand-drawn-preview/references/output-contract.md`

## How To Use This Skill

Typical agent-driven usage:

1. Provide a local SVG file path or an SVG URL.
2. Ask the agent to generate the final deliverables.
3. Expect these default outputs:
   - `preview.html`
   - `player.js`

Typical request examples:

- "Turn this SVG into a hand-drawn preview page."
- "Generate a preview.html and player.js from this SVG."
- "Apply a hand-drawn path and fill animation to this SVG."

## Run It Locally (No Build Needed)

This repo is static HTML/JS. You can run it directly:

1. Open:
   - `examples/svg-player-demo/svg-player-demo.html` (full CN demo)
   - `examples/svg-player-demo/bilingual-player-demo.html` (Traditional Chinese + English)
2. Or start a local static server:

```bash
cd /path/to/svg-hand-drawn-skill
python3 -m http.server 5173
```

Then visit:
- `http://localhost:5173/examples/svg-player-demo/bilingual-player-demo.html`

## Cloudflare Pages Auto Deploy

Recommended setup (Git integration):

1. Push this repo to GitHub.
2. In Cloudflare Dashboard, create a **Pages** project from that GitHub repo.
3. Build settings:
   - Framework preset: `None`
   - Build command: *(leave empty)*
   - Build output directory: `.`
4. Deploy branch: `main`

After deploy:
- root entry: `/`
- bilingual studio: `/examples/svg-player-demo/bilingual-player-demo.html`

## Example

A concrete example is included in:

- `examples/svg-player-demo/975549_OGFB9T1.svg`
- `examples/svg-player-demo/svg-player-demo.html`

This example is useful for showing the intended result shape of the skill output and for quick manual inspection in a browser.

## What The Skill Produces

By default, the agent should generate:

1. `preview.html`
2. `player.js`

`preview.html` is for direct preview.

`player.js` is for embedding the playback core into another webpage.

## Minimal Web Embed

```html
<div id="svg-player"></div>
<script src="./player.js"></script>
<script>
  createSvgHanddrawPlayer("#svg-player", {
    svgMarkup: "<svg>...</svg>",
    speed: 1
  });
</script>
```

Current player API:
- `play()`
- `pause()`
- `seek(ratio)`
- `setSpeed(value)`
- `setLocale(locale)`
- `setLoop(enabled)`
- `load(svgMarkup, options?)`
- `getMeta()`
- `destroy()`

Language option in player:

```html
<script>
  createSvgHanddrawPlayer("#svg-player", {
    svgMarkup: "<svg>...</svg>",
    speed: 1,
    locale: "zh-TW", // or "en"
    autoDetect: true,
    autoplay: false,
    loop: false
  });
</script>
```

## Notes

- This repository keeps the skill independent from any project-specific demo page.
- The intended workflow is agent-driven output generation.
- End users should not need Python, Node, or another local build step unless a self-serve workflow is added later.
- The example demo is included for quick manual inspection, not as a required runtime dependency of the skill.
