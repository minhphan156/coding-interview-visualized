# Setup: live on GitHub Pages, your data on your own machine

This app runs with a split setup:

- **The UI is a static site on GitHub Pages.** No server, no database, nothing to host or pay for. Every push to `main` rebuilds and redeploys it.
- **Your data never leaves your browser.** Notes, done checks, and planning entries are stored in your browser's `localStorage`, on your own machine. The public site serves everyone the same empty app; what you type into it is yours and stays local.

Anyone can fork this repo and have the same setup. This doc is the whole recipe.

## 1. Deploy your own copy

1. **Fork (or clone) this repo** to your own GitHub account.
2. **Enable GitHub Pages** for the repo, with **GitHub Actions** as the source. Either:
   - GitHub web UI: *Settings → Pages → Build and deployment → Source: GitHub Actions*, or
   - Command line: `gh api -X POST repos/<owner>/<repo>/pages -f build_type=workflow`
3. **Push to `main`** (or re-run the *Deploy to GitHub Pages* workflow from the Actions tab). The workflow in `.github/workflows/deploy-pages.yml` builds a static export and publishes it.
4. Your site is live at `https://<owner>.github.io/<repo>/`.

No configuration is needed for the URL path: `next.config.ts` derives the Pages `basePath` from `GITHUB_REPOSITORY`, which GitHub Actions sets automatically, so a fork under any repo name gets the right path. (A repo named `<owner>.github.io` is served from the root and is handled too.) Locally, `npm run dev` is unaffected — the static export only turns on when the workflow sets `GITHUB_PAGES=true`.

### How the static export works

- `next.config.ts`: with `GITHUB_PAGES=true` it sets `output: "export"`, the Pages `basePath`, `trailingSlash: true`, and unoptimized images, and emits the site into `out/`.
- There are **no API routes and no server code**. Anything that needs a server doesn't belong in this app — that's the point of the split.
- Problem pages are prerendered from `generateStaticParams`, and the visualizer runs entirely in the browser.

## 2. Where your data lives

Everything personal is in `localStorage` for the site's origin, under these keys:

| Key | What it holds |
| --- | --- |
| `coding-interview-visualized:done` | Done checks: `{ "<slug>": <ms since epoch>, ... }` |
| `coding-interview-visualized:planning` | Planning entries: a JSON array |
| `coding-interview-visualized:notes:<slug>` | Your note for one problem, as Markdown text |

Consequences worth knowing:

- Data is **per browser, per device**. Chrome on your laptop, Safari, and your phone each have their own copy. Load your data into each one you use (next section).
- Clearing the browser's site data for the site **deletes your notes, progress, and planning**. Back them up first (below) if you care about them.
- One exception to "everything is local": a note file committed in this repo at `notes/<slug>.md` is baked into the site at build time as the *starting* note for that problem — shared, public starter content. The moment you edit that note in the browser, your version lives only in your `localStorage` and overrides the baked-in one.

## 3. Load your data into a browser (import)

The app supports a one-time import through a specially built link. This is how you move data from the old file-based layout into the live site, restore a backup, or set up a second browser/device.

### If your data is in files

The file layout (also a good backup format) is:

```
<data-dir>/
  progress.json        { "<slug>": "<ISO date>", ... }
  planning.json        [ <planning entry>, ... ]
  notes/<slug>.md      one Markdown file per problem
```

Generate the import link with the bundled script:

```bash
node scripts/make-import-url.mjs --site https://<owner>.github.io/<repo>/ --data <data-dir>
```

It prints one long URL. **Open it in the browser you want to load** — on that device, in that browser. The app reads the data, writes it to `localStorage`, strips the link back to the plain site URL, and reloads with your data in place.

### If you want to build the link by hand

The part after `#import=` is base64url-encoded JSON with any of these fields:

```json
{
  "done":     { "<slug>": 1796187164382 },
  "planning": [ { "date": "2026-12-05" } ],
  "notes":    { "<slug>": "# My note\n\nMarkdown…" }
}
```

(`done` values are milliseconds since the epoch. The loader is `src/components/data-import.tsx` — it's short and worth reading before you trust a link with your data.)

### Privacy note

The `#fragment` part of a URL is **never sent to a server**, so your data goes straight from the link into your browser and nowhere else. But the link itself *contains* your notes in readable form: treat it like a private file. Don't post it, share it, or commit it. Use it, then close the tab.

## 4. Back up your data

Your data only exists in your browser, so back it up if losing it would hurt:

1. Open the live site, open DevTools → Console, and run:

   ```js
   copy(JSON.stringify(Object.fromEntries(
     Object.entries(localStorage).filter(([k]) => k.startsWith("coding-interview-visualized:"))
   )))
   ```

2. Paste the result into a private file and keep it somewhere safe.

To restore, either turn that JSON back into an `#import=` payload (same shapes as the table above) or paste the entries back in the console with `localStorage.setItem(...)` and reload.

## 5. Run it locally instead

You don't need Pages at all to use the app:

```bash
npm install
npm run dev   # http://localhost:4317
```

Same rule applies locally: your data is in that browser's `localStorage` for the `localhost:4317` origin, separate from the live site's copy. Use the import link to bring data from one to the other.
