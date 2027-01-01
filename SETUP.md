# Setup: local-only

This app runs entirely on your own machine. GitHub Pages deployment was
removed on 2026-12-31 (backup export at
`data/backups/export-before-pages-removal-2026-12-31.json`).

## Ports

| Process | Address |
|---------|---------|
| Frontend (Next.js) | `http://127.0.0.1:4320` |
| Backend (progress ledger) | `http://127.0.0.1:4780` |

---

## 1. Start the app

### Development mode (hot-reload)

```bash
npm install
npm run server:dev   # backend — http://127.0.0.1:4780
npm run dev          # frontend — http://127.0.0.1:4320
```

Open **http://127.0.0.1:4320** in your browser.

The backend is optional — the frontend works in "Browser only" mode when it
is not running. Start it to enable the progress ledger, due-review dashboard,
and SQLite-backed notes.

### Production mode

> **Stale Pages export guard:** a previous `out/` directory from the old
> GitHub Pages build will cause incorrect asset paths. Before your first
> local production build (and after any `GITHUB_PAGES`-era build), run:
>
> ```bash
> rm -rf out/
> ```
>
> Also ensure `.next/` was not built with `GITHUB_PAGES=true`. When in doubt,
> delete both and build fresh:
>
> ```bash
> rm -rf out/ .next/
> npm run build           # frontend
> npm run server:build    # backend (only needed if server/ changed)
> ```

```bash
npm start               # frontend — http://127.0.0.1:4320
npm run server:start    # backend  — http://127.0.0.1:4780
```

Stop either process with `Ctrl+C`. Do not start the backend at `0.0.0.0`.

---

## 2. Where your data lives

| Key | What it holds |
|-----|---------------|
| `coding-interview-visualized:done` | Done checks: `{ "<slug>": <ms since epoch>, ... }` |
| `coding-interview-visualized:notes:<slug>` | Your note for one problem, as Markdown text |
| `coding-interview-visualized:flash-cards:v1` | Flash-card round attempts and completion |

All of the above are in your browser's `localStorage` for the
`127.0.0.1:4320` origin. Clearing the browser's site data for that origin
deletes them.

When the backend is running, progress is also stored in `data/progress.db`
(SQLite, gitignored). On connect the client merges browser and SQLite
snapshots automatically.

---

## 3. Load data from files (import link)

The app supports a one-time import for done checks and notes via a URL
fragment. Flash-card progress is not included.

### File layout (also a good backup format)

```
<data-dir>/
  progress.json        { "<slug>": "<ISO date>" | <ms since epoch>, ... }
  notes/<slug>.md      one Markdown file per problem
```

Generate the import link:

```bash
node scripts/make-import-url.mjs --site http://127.0.0.1:4320 [--data .]
```

Open the printed URL in the browser at **127.0.0.1:4320**. The app reads the
data, writes it to `localStorage`, strips the fragment, and reloads.

The `#fragment` is never sent to any server, but the link contains your notes
in readable form. Treat it like a private file.

---

## 4. Back up your data

### Browser data

Open DevTools → Console at `127.0.0.1:4320` and run:

```js
copy(JSON.stringify(Object.fromEntries(
  Object.entries(localStorage).filter(([k]) => k.startsWith("coding-interview-visualized:"))
)))
```

Paste the result into a file. To restore, write each key back with
`localStorage.setItem(key, value)` and reload.

### Full backup (browser + SQLite + ledger)

Use **Storage → Export backup** on the home page while the backend is running.
This exports all progress, notes, Stride, and the SQLite learning ledger into
one JSON file. Restore with **Storage → Restore backup** on any browser at
this origin.

---

## 5. Stride study tracker

Open **Stride** on the home page. Its data lives in IndexedDB under
`coding-interview-visualized:stride` — separate from `localStorage`. Use
**Storage → Export backup** before clearing browser data, and
**Storage → Restore backup** to move it to another browser or machine.
