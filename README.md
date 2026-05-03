# BHEESHUT_STUDIO // 3D Price Check

Single-screen 3D printing price estimator for **Bheeshut Studio**.
Upload an STL / OBJ / G-code / 3MF, inspect the model + risk heatmap, get an
initial THB quote, and export a brutalist-styled PDF estimate to send via
Instagram DM **@bheeshut**.

## Tech
- Plain HTML / CSS / JavaScript (no build step, no framework)
- [Three.js](https://threejs.org/) (loaded from CDN at runtime) — 3D viewer
- [JSZip](https://stuk.github.io/jszip/) (CDN) — 3MF parsing
- [jsPDF](https://github.com/parallax/jsPDF) (CDN) — PDF export
- Inter + Material Symbols (Google Fonts)

## Local development
```bash
npm run dev          # or: node server.js
```
Then open <http://localhost:5500>.

## Deploy (Vercel — static)
This is a fully static site. Vercel serves `index.html`, `style.css`, and
`script.js` directly from the repo root. `server.js` is for local use only and
is ignored by Vercel.

See [`PUBLISHING_GUIDE.md`](./PUBLISHING_GUIDE.md) for step-by-step GitHub +
Vercel publishing instructions.

## Project layout
```
.
├── index.html          # Markup
├── style.css           # Brutalist theme
├── script.js           # Viewer, slicer parsing, pricing, PDF export
├── server.js           # Local Node static server (dev only)
├── package.json
├── vercel.json
├── .gitignore
└── archive/            # NOT deployed — backups, references, test files
    ├── backup_original/    # Pre-redesign snapshot
    ├── reference/          # Design reference (Tectonic Brutalist)
    ├── test_files/         # Sample 3MF/G-code dumps
    ├── REDESIGN_PLAN.md
    └── UI_REDESIGN_TASK.md
```

## Contacts
- Instagram → <https://www.instagram.com/bheeshut>
- YouTube → <https://www.youtube.com/@Bheeshutstudio>
- MakerWorld → <https://makerworld.com/en/@bheeshut_studio>
