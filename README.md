# Coding Interview Visualized

Animated, line-by-line walkthroughs of coding interview solutions, built for learning and memorization.

Each problem page shows:

- **The animation**: arrays with moving pointers, linked lists with directed edges, bar charts, hash maps, stacks, grids and variables, updated at every step of the solution.
- **The code**, with the line that is currently executing highlighted.
- **A plain-English message** for every step that explains what just happened and why.
- **Playback controls**: play/pause, step forward and back, a scrubber, and speeds from 0.5× to 4×. Keyboard: `space` plays or pauses, `←` and `→` step, and `r` toggles recall mode.
- **Recall mode**: code lines stay blurred until the walkthrough reaches them, so you can practise saying the next line from memory.
- **A study guide** for each problem: WHY it exists, WHAT it asks, HOW to solve it (with the code), its COMPLEXITY, and the PITFALL to avoid.
- **Custom input**: try your own test cases or one of the presets.
- **Notes**: a Notes tab per problem for your own notes. They save as you type, in your browser's local storage only (see below).

## Running locally

Requires Node.js 20 or newer.

### Development

```bash
npm install
npm run dev        # frontend at http://127.0.0.1:4320
```

For the full-stack experience (progress ledger, learning dashboard, notes sync):

```bash
npm run server:dev   # backend at http://127.0.0.1:4780
npm run dev          # frontend at http://127.0.0.1:4320
```

### Production build

> **Important — stale Pages export guard:** if a `out/` directory exists from
> a previous GitHub Pages build, delete it before building locally:
>
> ```bash
> rm -rf out/
> ```
>
> A stale Pages static export in `out/` or a `.next` cache built with
> `GITHUB_PAGES=true` will produce incorrect paths. Always run a fresh local
> build after removing `out/`.

```bash
rm -rf out/             # remove any stale Pages export
npm run build           # build the frontend
npm start               # serve on http://127.0.0.1:4320
```

For the backend in production mode:

```bash
npm run server:build
npm run server:start    # serves on http://127.0.0.1:4780
```

## Where your data lives

Your notes, done checks, and flash-card progress are stored in your browser's local storage at the `127.0.0.1:4320` origin. Clearing the browser's site data for that origin clears them. Back them up with the export on the home page before clearing.

When the local backend (`127.0.0.1:4780`) is running, progress is also persisted to SQLite at `data/progress.db` and synced on connect. That file is gitignored — it never leaves your machine.

## Adding a problem

Each problem is one file in `src/problems/`, registered in `src/problems/index.ts`.

A problem (the `Problem` type in `src/lib/viz/types.ts`) contains:

- metadata: `number` (optional, for numbered problems), `title`, `difficulty`, `pattern`, `tags`, `description`, and optionally `examples` and `constraints` (the full statement as pasted)
- `keyIdeas` (the general idea, step by step), `guide` (why, what, how and pitfalls) and `complexity`, all shown on the Guide tab
- `code`, the solution exactly as you want to learn it (TypeScript)
- `inputs` and `presets`, the editable test cases
- `trace(input)`, which re-implements the solution and records a `Frame` at each step. A frame holds the 1-based code line, a message, and a snapshot of the data structures to draw (`array`, `linked-list`, `map`, `stack`, `grid`, `tree` or `vars`).

`src/problems/merge-strings-alternately.ts` is a short example to copy from.

## Tech

Next.js (App Router), TypeScript, Tailwind CSS, shadcn/ui and Motion for the animations.
