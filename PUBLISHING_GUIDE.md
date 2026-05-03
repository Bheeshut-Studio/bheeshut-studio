# Publishing Guide — GitHub + Vercel Handoff

Read this end-to-end before running any commands. The site is **already
production-ready** as a static deploy; this doc is just the publishing recipe.

## Project state at handoff
- **Framework:** none. Plain HTML/CSS/JS, no build step.
- **Entry:** `index.html` at repo root.
- **External libraries:** Three.js, JSZip, jsPDF — all loaded dynamically from
  CDN inside `script.js`. Nothing to bundle, nothing to install.
- **Local dev server:** `server.js` (Node, port 5500). Used only for local
  preview; **Vercel does not need it**.
- **`archive/`** holds the pre-redesign backup, design references, and 3MF
  test dumps. It is git-ignored and **must not be deployed**.
- All UI work is done. User said: *"I've done with the UI, everything is
  perfect."* Do not redesign without explicit request.

## Critical files (do not move or rename)
| File | Purpose |
|---|---|
| `index.html` | Markup — every element `id` is wired to `script.js`. Renaming any id breaks the app. |
| `style.css` | Brutalist theme. Self-contained, no preprocessor. |
| `script.js` | Viewer + STL/OBJ/G-code/3MF parsing + pricing + PDF export. ~75KB. |
| `server.js` | Local static server. Keep for `npm run dev`. |
| `vercel.json` | Static deploy config (clean URLs, no-cache headers). |
| `package.json` | Provides the `npm run dev` script. No production deps. |
| `.gitignore` | Excludes `archive/`, `node_modules/`, OS junk. |

## Step 1 — Verify locally one more time
```bash
cd "D:\Testin Codex Project"
node server.js
```
Open <http://localhost:5500> and smoke-test: upload an STL, check the heatmap,
adjust infill + quantity, export the PDF, confirm the IG/YT/MakerWorld links
in the PDF and footer all open the correct URLs.

If anything is off, **fix locally before publishing**.

## Step 2 — Initialize the git repo
```bash
cd "D:\Testin Codex Project"
git init
git add .
git status         # Confirm `archive/` is NOT staged (it's git-ignored).
git commit -m "Initial commit: Bheeshut Studio 3D Price Check"
```

If `archive/` shows up in `git status`, stop and double-check `.gitignore`
exists at the repo root.

## Step 3 — Create the GitHub repo
1. Go to <https://github.com/new>.
2. Suggested name: `bheeshut-3d-price-check` (or whatever the user prefers).
3. **Do not** add a README, .gitignore, or license on GitHub — they already
   exist locally and would conflict.
4. Set visibility (Public is fine; Private also works with Vercel).
5. After creating, GitHub shows the remote URL. Then:
```bash
git branch -M main
git remote add origin https://github.com/<USER>/<REPO>.git
git push -u origin main
```

## Step 4 — Deploy on Vercel
1. Go to <https://vercel.com/new>.
2. Import the GitHub repo created in Step 3 (Vercel will ask for GitHub
   permission the first time).
3. **Framework Preset:** `Other` (it's a plain static site).
4. **Root Directory:** leave blank (repo root).
5. **Build Command:** leave blank.
6. **Output Directory:** leave blank (Vercel will serve from root).
7. **Install Command:** leave blank.
8. Click **Deploy**.

`vercel.json` already disables aggressive caching on HTML/CSS/JS so future
pushes show up immediately without needing a hard refresh.

## Step 5 — Verify the live site
After Vercel finishes (usually <30s):
- Open the `*.vercel.app` URL.
- Repeat the smoke test from Step 1 in the browser.
- Confirm Three.js, JSZip, jsPDF load (DevTools → Network) — these are CDN
  fetches, so they require a working internet connection but no server-side
  install.
- Confirm the contact links (IG / YT / MakerWorld) open in new tabs.
- Export a PDF and confirm the SEND_VIA_INSTAGRAM_DM block + contact strip
  render correctly.

## Step 6 — (Optional) Custom domain
In Vercel → Project → Settings → Domains, add the user's domain and follow
the DNS instructions. No code changes needed.

## Things to NOT do
- Do **not** add a build step or framework. The site is intentionally
  zero-build. Adding Vite / Next / React would bloat it for no gain.
- Do **not** bundle Three.js / JSZip / jsPDF locally unless the user asks
  to support offline use. CDN loading is fine.
- Do **not** delete `archive/`. The user wants it kept locally as a rollback
  safety net even though it's not deployed.
- Do **not** rename `index.html`, `style.css`, `script.js`, or any element
  `id`. They are coupled.
- Do **not** modify pricing math, slicer parsing, or the PDF export layout
  unless explicitly asked. The user has signed off on the UI.

## If something breaks on Vercel
- **Blank page** → open DevTools console. Likely a 404 on `style.css` or
  `script.js`. Check that they're at the repo root and were committed.
- **Three.js fails to load** → check CDN URL inside `script.js`
  (`ensureThreeLoaded` etc.). CDN may be blocked on some networks.
- **PDF export errors** → check that `jsPDF` CDN is reachable; the failure
  surfaces as `Failed to export PDF.` in the file-status line.

## Quick reference — contacts already in the site
- Instagram: <https://www.instagram.com/bheeshut> (`@bheeshut`)
- YouTube: <https://www.youtube.com/@Bheeshutstudio>
- MakerWorld: <https://makerworld.com/en/@bheeshut_studio>

The PDF tells clients to send the exported file via Instagram DM to
`@bheeshut` — keep that messaging consistent if asked to add other channels.
