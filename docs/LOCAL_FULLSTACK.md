# Local full-stack progress and learning ledger

This project has two processes:

1. The **static frontend** is the coding interview site. GitHub Pages serves its exported HTML, JavaScript, CSS, and `public/` files.
2. The **local backend** is a separate Next.js app under `server/`. It listens only on `127.0.0.1:4780` and stores data in SQLite.

The static frontend cannot talk to Next.js Route Handlers at runtime. GitHub Pages is only a file server. It cannot run `server/src/app/api/**`. A separate local server is therefore the cleanest design for this one-person build.

## Architecture

```text
Browser localStorage + Stride IndexedDB
               |
               | HTTPS? no: local HTTP on 127.0.0.1
               v
src/lib/progress-store.ts
               |
               v
Next.js Route Handler
               |
               v
Zod validates the request
               |
               v
server/src/lib/repository.ts
               |
               v
better-sqlite3 prepared SQL
               |
               v
data/progress.db (repository root; gitignored)
```

LocalStorage is the instant browser cache and works when the server is asleep. SQLite is the durable source for progress when the local backend is connected: a PUT cannot replace a row with an older `updatedAt`, while equal timestamps use last-request-wins. On reconnect, the client merges browser and SQLite snapshots before writing them back. The UI shows whether the backend is connected, or whether it is using browser-only mode.

## Concept map

| Part | System-design interview concept |
|---|---|
| Static frontend + local API server | Client/server split and two-process deployment |
| Next.js Route Handlers | REST-style HTTP boundary and resource methods |
| Zod and key allowlists | Validation at the boundary; never trust client input |
| SQLite | Small single-user database tradeoff |
| `progress_entries` | Key/value cache plus explicit merge timestamps |
| `concepts` + `learning_events` | Current-state table plus append-only event history; standalone daily-note saves are `note` events with no concept id |
| `notes` + `meta.last_visit_at` | Agent-readable Markdown learning evidence, soft-delete tombstones, and previous-visit tracking |
| localStorage cache | Fast offline read/write; SQLite is the durable store and rejects older-timestamp progress PUTs |
| First-connect merge | Reconnect consistency and conflict rules |
| CORS + custom header | Browser-origin security boundary |
| Idempotent PUT | Repeating a write produces the same final row |
| JSON export/restore | Recoverability and portable backup |

## Storage inventory

| Key or store | Original location | Behavior now |
|---|---|---|
| `coding-interview-visualized:done` | `src/lib/progress.ts` | Live sync. Done-map union and max timestamp per problem. |
| `coding-interview-visualized:done-tombstones:v1` | Added for unmark tracking | Live sync. A newer tombstone removes only that matching done item during merge. |
| `coding-interview-visualized:networking-study:v1` | `src/components/networking-study.tsx` | Live sync. Object merge keeps keys from both sides. |
| `coding-interview-visualized:networking-study:v1:why` | Networking “why” answers | Live sync. Each answer updates only its step id; other answers are retained in the object. |
| `coding-interview-visualized:flash-cards:v1` | `src/components/flash-card-quiz.tsx` | Live sync. Saves stay browser-first, then the adapter debounces PUTs by key for 150 ms. |
| `coding-interview-visualized:problem-sort` | `src/lib/problem-sort.ts` | Live sync; UI preference. |
| `coding-interview-visualized:sidebar-collapsed:v1` | `src/components/app-shell.tsx` | Live sync; UI preference. |
| `coding-interview-visualized:nav-groups:v1` | `src/components/app-shell.tsx` | Live sync; object-shaped UI preference. |
| `coding-interview-visualized:notes:<slug>` | `src/components/notes-panel.tsx` | Live sync on edit. Legacy `leetcode-visualization:notes:<slug>` is read as a fallback and moved to the new key on the next edit. |
| `coding-interview-visualized:daily-notes:v1` | `src/components/daily-notepad.tsx` | UUID-keyed notes cache; merges by `updated_at`, with a tombstone winning same-time conflicts. |
| `coding-interview-visualized:last-visit:v1` | `src/components/daily-notepad.tsx` | Browser fallback for previous-visit display when the local server is unavailable. |
| `coding-interview-visualized:sync-meta:v1` | Added metadata | Local timestamps used for deterministic merge; never sent as a progress key. |
| Stride IndexedDB `coding-interview-visualized:stride`, store `study`, key `plan` | `public/stride.html` | Backup/restore only; the current adapter does not live-sync IndexedDB to SQLite. Backup restore merges days and cards instead of blindly replacing rich state. The reserved `...:stride:v1` progress key is allowlisted but is not currently written by Stride. |

SessionStorage and other browser persistence: no additional key was found in the source inventory.

## Module map

### Local Next.js server

- `server/src/app/layout.tsx`: minimal HTML shell for the server app.
- `server/src/app/page.tsx`: tiny local-server status page; it is not the frontend.
- `server/src/lib/db.ts`: opens SQLite, enables WAL and foreign keys, and runs idempotent migrations. Schema version 5 adds append-only exam timing events and leadership/scope behavioral question formats. Version 4 added Exam V1 artifacts, questions, sessions, attempts, judgments/evidence, profiles, scheduling, idempotency, candidates, reteach, agent-run, and audit tables. Version 3 allows standalone note events and adds UUID-keyed notes; version 2 added stable unique event keys for safe backup restore. `meta` keeps the database ID and last-visit timestamp.
- `server/src/lib/schemas.ts`: Zod request validation and progress-key allowlists.
- `server/src/lib/http.ts`: CORS, custom write-header gate, 1 MB payload limit, and consistent JSON errors.
- `server/src/lib/repository.ts`: prepared SQL for progress entries, concept seeding, ledger events, queries, and export.
- `server/src/app/api/health/route.ts`: opens/checks the DB and returns only `ok` and `schemaVersion` (never the database path).
- `server/src/app/api/progress/route.ts`: reads every saved progress entry.
- `server/src/app/api/progress/[key]/route.ts`: validates and writes one progress entry.
- `server/src/app/api/export/route.ts`: returns the student snapshot (progress, ledger, notes, last visit). It omits rubrics, reference answers, judgments, evidence, idempotency keys, and the audit log.
- `server/src/app/api/export/full/route.ts`: returns that snapshot plus the exam tables. Requires the `export_full` agent permission; denials are audited.
- `server/src/app/api/learning/route.ts`: returns concepts, state counts, due items, and recent items.
- `server/src/app/api/learning/seed/route.ts`: idempotently adds registry concepts and imports done timestamps.
- `server/src/app/api/learning/events/route.ts`: validates and records study/recall events.
- `server/src/app/api/learning/restore/route.ts`: validates ledger backups and merges concept snapshots plus deduplicated event history.
- `server/src/app/api/notes/route.ts`, `notes/[id]/route.ts`, `notes/visit/route.ts`, and `notes/restore/route.ts`: create/read/update/soft-delete Markdown notes, record visits, and merge backup notes.
- `server/src/lib/routes.test.cjs`: exercises HTTP handlers, validation, CORS, export shape, notes, and DB persistence.
- `server/src/lib/repository.test.cjs`: exercises seeding, state transitions, intervals, due ordering, and counts.
- `server/src/lib/exam-service.ts`: owns Exam V1 planning, question QC, candidate review, student-safe views, attempts, evidence checks, grading, appeal history, deterministic scheduling, reports, and SQLite backups.
- `server/src/lib/exam-schemas.ts` and `server/src/lib/agent-auth.ts`: validate exam requests and enforce configured per-agent HTTP permissions.
- `server/src/lib/exams.test.cjs`: uses temporary SQLite files to test migration, student-view privacy, idempotency, grading transitions, appeals, backup restore, and MCP authorization.
- `server/src/mcp-server.mjs`: 13-tool stdio adapter to the same repository/service operations; no SQL or unrestricted delete/mastery tool.

### Static frontend

- `src/lib/progress-store.ts`: browser cache, backend health/sync with a fresh local re-merge before write-back, 150 ms per-key write debounce, backup/restore, and Stride backup support. Problem-note values remain raw strings even when their text is valid JSON.
- `src/lib/progress-merge.ts`: deterministic snapshot merge rules.
- `src/lib/progress.ts`: done-map state and `toggleDone()` behavior; calls the adapter.
- `src/lib/problem-sort.ts`: problem-sort preference; writes through the adapter.
- `src/components/app-shell.tsx`: starts sync and shows connected/browser-only status in the sidebar footer.
- `src/components/notes-panel.tsx`, `networking-study.tsx`, and `flash-card-quiz.tsx`: retain their feature UI and save changes through the adapter.
- `src/components/learning-dashboard.tsx`: home-page ledger counts, due/recent lists, recall controls, and browser-progress/Stride backup controls.
- `src/components/daily-notepad.tsx`: home-page Markdown editor, timestamped note list, preview, previous-visit display, and offline/server sync.
- `src/lib/daily-notes.ts`: note record validation, browser storage, and deterministic id/timestamp merge rules.
- `src/components/markdown-view.tsx`: shared `react-markdown` renderer; raw HTML is not enabled, so pasted HTML is shown as text rather than injected markup.
- `src/components/data-import.tsx`: keeps the existing `#import=` fragment loader and passes imported data through the adapter.
- `src/lib/progress-merge.test.cjs`: proves merge behavior for done maps, tombstones, timestamp conflicts, notes, and object-shaped data.

## Marking a problem done: request journey

1. The problem page calls `toggleDone(slug)`.
2. `src/lib/progress.ts` updates the browser cache immediately, then calls `saveProgressValue()`.
3. `src/lib/progress-store.ts` writes `coding-interview-visualized:done` to localStorage and records a timestamp.
4. If connected, it sends `PUT /api/progress/coding-interview-visualized%3Adone`.
5. The headers include `Content-Type: application/json` and `X-CIV-Client: 1`.
6. The body is `{ "value": { "two-sum": 1700000000000 }, "updatedAt": 1700000000000 }`.
7. The Route Handler decodes the key, validates it with Zod, and calls the repository.
8. SQL runs an `INSERT ... ON CONFLICT(key) DO UPDATE` guarded by `excluded.updated_at >= progress_entries.updated_at`.
9. The API returns the stored entry; an older PUT leaves the row unchanged and returns the newer stored value.
10. The UI status remains honest even if the later ledger event fails.

At the same time, a connected client sends `POST /api/learning/events` with `eventType: "marked_done"` and the same timestamp. A first import makes a problem `seen`, never `solid`. A later recall may make it `solid`.

## Sync and merge rules

- The browser is still usable when the backend is down.
- On connect, browser and SQLite snapshots are merged by key. The client re-reads local progress after awaited writes before writing the merged snapshot back, and publishes any still-newer local edits after connection is established.
- Progress PUTs only replace a stored row when the incoming `updatedAt` is equal to or newer than the row. An older request returns the row that remained stored; an equal timestamp is accepted.
- Done-map entries are unioned; matching slugs keep the greater timestamp.
- Newer explicit unmark tombstones remove matching completed slugs.
- Daily notes union by UUID. The greater `updated_at` wins; if timestamps tie, a tombstone wins, then a stable body/deletion timestamp comparison breaks remaining ties. Deletes are retained as tombstones so offline clients cannot silently resurrect notes.
- `last_visit_at` merges by keeping the later timestamp.
- For a normal scalar or array with two timestamps, the larger entry timestamp wins (a shorter newer array replaces a longer stale one).
- For legacy arrays without timestamps, the longer array wins. For notes and nested objects, non-empty keys and richer structures are preserved.
- Backend-empty plus browser-full uploads; browser-empty plus backend-full downloads.
- A backup restore merges rather than blindly overwriting local progress.
- Stride restores merge days and cards. Existing review state is preserved conservatively.

## Learning ledger

### SQLite schema

```sql
concepts (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  kind TEXT NOT NULL,
  state TEXT NOT NULL,
  last_learned_at INTEGER,
  next_review_at INTEGER,
  updated_at INTEGER NOT NULL
)

learning_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  concept_id TEXT NULL REFERENCES concepts(id),
  event_type TEXT NOT NULL,
  detail TEXT,
  created_at INTEGER NOT NULL,
  event_key TEXT UNIQUE
)

notes (
  id TEXT PRIMARY KEY,            -- client-generated UUID
  body_md TEXT NOT NULL,
  created_at TEXT NOT NULL,        -- ISO timestamp
  updated_at TEXT NOT NULL,        -- ISO timestamp
  deleted_at TEXT NULL             -- non-null means tombstoned
)
```

`concepts` is the fast “current answer” table. `learning_events` is the append-only history: marked done, studied, pass, fail, or note. `event_key` makes importing the same event from a backup idempotent. A daily-note save has `event_type = 'note'` and a null `concept_id`; the version 3 migration rebuilds that table to make the foreign-key column nullable while preserving existing event ids and keys. `meta.last_visit_at` stores the latest recorded visit.

### Seeding

The 20 registry problems become concepts. The first-connect seed sends the browser done-map and all problem concepts. It is idempotent:

- `INSERT ... ON CONFLICT DO NOTHING` does not replace existing ledger state.
- A done problem becomes `seen` with its original timestamp.
- If it is already `solid` or `shaky`, seeding preserves its state, `last_learned_at`, and `next_review_at`, even when a newer done-map timestamp is imported.
- Re-running the seed does not create duplicate `marked_done` events for an already-imported timestamp.
- A newer done-map timestamp does not reset a reviewed concept's recall schedule. A historical `marked_done` event likewise preserves the schedule on `solid`/`shaky` concepts and cannot move `updated_at` backward.

There is no clean registry for system-design lessons in this initial build, so it does not invent a separate lesson registry. Networking and flash-card progress remain in the key/value store until a separate registry is added.

### State machine

```text
not_learned
    | studied or marked done
    v
seen -------- recall fail --------> shaky
  |                                  |
  | recall pass                      | recall pass
  v                                  v
solid <----------------------------- solid
```

Suggested intervals are 1, 3, 7, and 16 days after passes, reset when a failure starts a new pass sequence. A recall fail schedules review in 1 day and sets `shaky`. A `studied` or `marked_done` event moves a not-learned concept to `seen` and schedules 1 day. A `marked_done` event on an already `solid` or `shaky` concept leaves its review timestamps alone and takes the maximum of the prior `updated_at`, current processing time, and event time. The event API accepts recall results for any seeded concept, so a direct pass can move `not_learned` straight to `solid`; the dashboard normally offers recall buttons only for due items.

### APIs

- `GET /api/health`
- `GET /api/progress`
- `PUT /api/progress/:key`
- `GET /api/export` — student snapshot; no rubric, reference answer, judgment, evidence, idempotency key, or audit log
- `GET /api/export/full` — full snapshot for an agent with `export_full`
- `GET /api/learning`
- `POST /api/learning/seed`
- `POST /api/learning/events`
- `POST /api/learning/restore`
- `GET /api/notes` — returns `notes` (including tombstones) and `last_visit_at`; agents should use only records whose `deleted_at` is null.
- `POST /api/notes` — create or merge a UUID-keyed note.
- `PUT /api/notes/:id` — update/merge a note; body `id` must match the path.
- `DELETE /api/notes/:id` — writes a soft-delete tombstone.
- `POST /api/notes/visit` — records the current visit and returns `previous_at` and `current_at`.
- `POST /api/notes/restore` — merge notes and last-visit metadata from a backup.

Note bodies are limited to 200,000 characters (the shared request limit is 1 MB). `body_md` is raw Markdown; timestamps are ISO 8601 strings. New notes get automatic `created_at`/`updated_at` values unless an offline client supplies its original timestamps. The raw `GET /api/export` response includes `exportedAt`, `schemaVersion`, `entries`, learning concepts/counts/due/recent/events, `notes`, and `lastVisitAt`. It does not include the exam-table dump. `GET /api/export/full` adds that dump for an authorized agent. The home-page JSON backup combines browser/backend key/value entries, the learning ledger, Stride, notes, and last-visit metadata. `POST /api/learning/restore` merges concept snapshots by `updatedAt` and imports events by unique `eventKey`, so restoring the same file twice does not duplicate its events. `POST /api/notes/restore` unions notes by UUID, keeps the record with the newer `updated_at`, lets a tombstone win equal-time conflicts, and keeps the later visit timestamp. Restore is a merge, never a whole-table replacement. Offline restore applies progress entries, Stride, notes, and last-visit metadata to browser storage first; if the backup includes learning-ledger data, it then reports that the local backend is required for that ledger portion. The raw backend endpoint does not include Stride because Stride stays in browser IndexedDB. Each API request is capped at 1 MB, so a very large ledger backup may need chunked restore in a future version.

### UI

The home page puts the Daily notes notepad directly below the learning dashboard in a wide laptop column. It has a generously sized paste-friendly Markdown editor, 44px-target save/edit/delete controls, `⌘/Ctrl+Enter` save, focus returned to the editor after save, newest-updated-first previews, automatic timestamps shown in America/Los_Angeles, a last-visit line, and a notes-this-week count. At 390px the card and controls wrap instead of requiring desktop width. The preview uses the shared `react-markdown` renderer with no raw-HTML plugin, so pasted HTML cannot execute. The note list is hidden until the browser cache loads and then merges with SQLite when connected. Browser-only mode keeps edits and deletes locally and retries the merge on reconnection.

The learning dashboard shows `solid`, `shaky`, `seen`, `not learned`, due-now count, due items, recently learned items, recall pass/fail buttons, export, and restore. When the server is off, it says “Ledger tracking needs the local backend.”

## Run and stop

```bash
npm install
npm run server:dev
npm run dev
```

`server:dev` binds `127.0.0.1:4780`. The static frontend remains on `4317`. Stop either process with `Ctrl+C`.

When using the live HTTPS site (`https://minhphan156.github.io`) in Chrome, if the backend is running on this computer, allow **Apps on device** for this site in Chrome site settings so it can reach `127.0.0.1:4780`. If the backend is running but the site still shows “Browser only,” check this permission and reload.

For a production-style local server:

```bash
npm run server:build
npm run server:start
```

Stop it with `Ctrl+C`. Do not start it at `0.0.0.0`.

The database is at `data/progress.db`. It and WAL/shm files are gitignored. Personal browser data was not copied or seeded by the build.

## Curl examples

```bash
curl -H 'Host: 127.0.0.1' http://127.0.0.1:4780/api/health
curl -H 'Host: 127.0.0.1' http://127.0.0.1:4780/api/progress
curl -H 'Host: 127.0.0.1' -H 'X-CIV-Client: 1' -H 'Content-Type: application/json' \
  -X PUT 'http://127.0.0.1:4780/api/progress/coding-interview-visualized%3Adone' \
  -d '{"value":{"two-sum":1700000000000},"updatedAt":1700000000000}'
curl -H 'Host: 127.0.0.1' http://127.0.0.1:4780/api/export
curl -H 'Host: 127.0.0.1' http://127.0.0.1:4780/api/learning

# Agent-readable active learning notes (the endpoint also includes tombstones).
curl -s -H 'Host: 127.0.0.1' http://127.0.0.1:4780/api/notes \
  | jq '.notes[] | select(.deleted_at == null) | {id, created_at, updated_at, body_md}'

# Create, edit, and soft-delete a note. Use a fresh UUID for each new note.
curl -H 'Host: 127.0.0.1' -H 'X-CIV-Client: 1' -H 'Content-Type: application/json' \
  -X POST http://127.0.0.1:4780/api/notes \
  -d '{"id":"88888888-8888-4888-8888-888888888888","body_md":"## Today\n- Learned offline merge rules"}'
curl -H 'Host: 127.0.0.1' -H 'X-CIV-Client: 1' -H 'Content-Type: application/json' \
  -X PUT http://127.0.0.1:4780/api/notes/88888888-8888-4888-8888-888888888888 \
  -d '{"id":"88888888-8888-4888-8888-888888888888","body_md":"Updated Markdown learning note"}'
curl -H 'Host: 127.0.0.1' -H 'X-CIV-Client: 1' \
  -X DELETE http://127.0.0.1:4780/api/notes/88888888-8888-4888-8888-888888888888

# Record a visit. `previous_at` is what the UI displays as Last visit.
curl -H 'Host: 127.0.0.1' -H 'X-CIV-Client: 1' -H 'Content-Type: application/json' \
  -X POST http://127.0.0.1:4780/api/notes/visit -d '{}'
```

A browser on a phone cannot reach the Mac’s `127.0.0.1:4780` server because that address means the phone itself. It will correctly show Browser only and keep local browser progress.

## Security choices

- The server binds loopback only, so another machine should not reach it.
- CORS allows GitHub Pages and local `localhost`/`127.0.0.1` origins on any local port; allowed Private Network Access preflights receive `Access-Control-Allow-Private-Network: true`. Chrome also requires the user to allow **Apps on device** for `https://minhphan156.github.io` in site settings before the live site can reach the loopback server.
- Cross-origin writes (including `DELETE`) require `X-CIV-Client: 1`, preventing ordinary simple cross-site writes.
- Unknown progress keys are rejected. Daily notes require UUID ids and non-empty Markdown.
- Note Markdown is capped at 200,000 characters; JSON bodies larger than 1 MB are rejected before database work.
- Zod checks body shape, UUIDs, timestamps, and field lengths.
- Errors use `{ "error": { "code": "...", "message": "..." } }`.

## Tradeoffs

| Decision | Alternative | Why this one for 1 local user | What changes at scale |
|---|---|---|---|
| SQLite | Postgres | One file, zero database server, enough for KB-scale progress | Postgres with replicas and backups |
| One Next process | Load balancer + stateless APIs | Simpler local setup and one database | Shared database plus multiple stateless servers; sticky state removed |
| localStorage cache | CDN/Redis | Local browser survives server sleep and keeps instant UI | CDN/Redis for shared cache, but Redis is not a durable source of truth |
| No auth | Sessions/tokens | Loopback only and one local user | OAuth/JWT/session service and authorization |
| One SQLite file | Replicated/sharded database | Easy backup and migration | Replication for reads; sharding for huge partitions |
| Health polling every 20 seconds | WebSockets/SSE | The page does not need real-time sync | Push presence/change events for multi-device realtime |

## Capacity sanity

### The real scale

- About 20 registered problems.
- One local browser and one local user.
- Each done-map entry and note is roughly KB-sized.
- SQLite plus WAL is likely only a few MB, including ledger events.
- The 20-second health poll makes 3 checks/minute, plus one debounced PUT per changed key.

Arithmetic: 20,000 bytes of progress × 1 browser is 20 KB, not including browser overhead. SQLite and WAL can remain tiny even after many review events. There is no need for sharding or a cache cluster.

### Interview scale

For 1 million users with one 20 KB progress record each:

- User data: `1M × 20 KB = 20 GB`.
- 100 writes/s average: `100 × 20 KB = 2 MB/s`, plus protocol overhead.
- Peak 5× average: approximately `10 MB/s`.
- 365 days of event history could be larger than the 20 KB snapshot, so the system would need retention/partitioning and compaction decisions.

At this scale, put SQLite behind one local desktop story and use Postgres or another managed database. Add indexes, replication, backups, authenticated sessions, rate limits, API caching, and an event queue or realtime channel for cross-device updates.

## If the interviewer asks

**1. “Your site is static but data is dynamic — how?”**

The GitHub Pages site remains static. It calls a separate Next.js server on `127.0.0.1:4780`. The browser owns a localStorage cache, and the server owns SQLite.

**2. “Two devices edit offline, then reconnect — who wins?”**

Done maps union by slug and keep the latest per-slug timestamp. Scalars and arrays use the larger entry timestamp when both sides have one; legacy arrays without timestamps keep the longer side. Nested objects preserve non-empty keys. The merge is explicit rather than “last whole object wins”; the server rejects older progress PUTs and accepts equal-timestamp writes as last-request-wins.

**3. “Why not just localStorage?”**

LocalStorage is easy, but it is per origin/browser and is not a queryable ledger. SQLite gives prepared SQL, stable backups, event history, due queries, and server-side merge behavior.

**4. “How do you scale this to 1M users?”**

Move to Postgres, add auth, partition or shard by user, index due/recent queries, add replicas/backups, and run stateless servers behind a load balancer. Keep a cache separate from the durable store.

**5. “Where can this lose data and how do you prevent it?”**

The browser cache can be cleared or quota can fail. The home-page JSON backup includes browser key/value progress and Stride, and fetches ledger history from `/api/export` while connected. Restore validates and merges entries, Stride days/cards, and ledger snapshots/events; event keys prevent duplicate history on repeated restore. Offline restore still merges entries, Stride, notes, and last visit locally before reporting that ledger restore needs the backend. Offline exports cannot include the server-only ledger. SQLite WAL helps recovery, but backups are still best-effort and private.

**6. “Why keep an event table and a current-state table?”**

`concepts` answers “what is its state now?” quickly. `learning_events` answers “what happened and when?” The event log supports due review, audit, and future interval changes.

**7. “Why is PUT used for progress?”**

A progress key is an addressable resource. Repeated PUTs with the same key/body restore the same row, and a PUT with an older `updatedAt` cannot overwrite a newer row, so stale retries are safe.

**8. “How do CORS and the custom header protect the server?”**

CORS rejects disallowed origins. The custom header is required for writes, plus loopback binding. This is a local convenience boundary, not authentication for an internet deployment.

## Read the code in this order

1. `src/lib/progress.ts` — the browser done map.
2. `src/lib/progress-merge.ts` — merge rules.
3. `src/lib/progress-store.ts` — cache and HTTP adapter.
4. `server/src/lib/db.ts` — SQLite lifecycle and migrations.
5. `server/src/lib/schemas.ts` — validation rules.
6. `server/src/lib/http.ts` — CORS and JSON errors.
7. `server/src/lib/repository.ts` — raw SQL and ledger state.
8. `server/src/app/api/**/route.ts` — each HTTP endpoint.
9. `src/components/learning-dashboard.tsx` — user-facing learning view.
10. `src/lib/progress-merge.test.cjs` and `server/src/lib/*.test.cjs` — behavior proof.

## Self-check

<details>
<summary>1. Why can’t the GitHub Pages static export contain API route handlers?</summary>

GitHub Pages serves generated files. It has no Next.js server runtime to execute `route.ts` handlers.
</details>

<details>
<summary>2. Which table stores “now,” and which stores history?</summary>

`concepts` stores current state and due time. `learning_events` stores append-only history.
</details>

<details>
<summary>3. What happens if the Mac server is asleep but the browser is open?</summary>

Progress continues in localStorage and shows “Browser only.” It uploads on the next successful health/sync check after the client re-reads local progress; done maps and objects merge, newer timestamps win for scalars and arrays, and the server refuses an older-timestamp PUT.
</details>

## Exam V1

Exam V1 extends the existing SQLite ledger; it does not replace the learning, progress, or notes APIs. The agreed workflow and product constraints are in [`EXAM-DESIGN.md`](./EXAM-DESIGN.md). The core service is `server/src/lib/exam-service.ts`; HTTP routes and the MCP adapter use its validation and transaction rules. Schema v5 stores the v4 Exam V1 ledger plus append-only `exam_timing_events`, with question type/difficulty snapshots and verdicts.

### Exam endpoints

All paths are relative to `http://127.0.0.1:4780/api`.

| Method and path | Use |
|---|---|
| `GET /exams/context` | Read planning and generation context. Requires `read_context`; unauthorized calls are audited. |
| `GET /exams`, `POST /exams` | List sessions; create a 15/30/60-minute plan with a request ID. |
| `GET /exams/:id` | Return a student-safe exam; rubrics and reference answers are omitted. |
| `POST /exams/:id/start` | Start/resume a session and establish its deadline. |
| `POST /exams/:id/items` | Import proposed source-grounded question versions. |
| `POST /exams/:id/attempts` | Store the answer and confidence before grading feedback. Includes stable `requestId`; exact retry replays, changed body under the same key conflicts. |
| `GET /exams/:id/grading-context` | Read grading-only material for an authorized grader. Do not call this from the student UI. |
| `POST /exams/:id/grade` | Validate answer evidence and transactionally record judgments, events, and schedules. |
| `GET /exams/:id/report` | Read judgment history, current bucket counts, reteach, next actions, and session timing data. |
| `GET /exams/timing` | Read raw timing events and medians grouped by question type and difficulty. |
| `GET /readiness` | Read the provisional Senior Full-Stack readiness report. Rules are in [`BENCHMARK-DESIGN.md`](./BENCHMARK-DESIGN.md). |
| `GET /exams/:id/timing`, `POST /exams/:id/timing` | Read a session's timing data or append a validated timing event. `requestId` replays the same body and conflicts if the body changes. `eventId` still dedupes the stored row. |
| `GET /concepts/candidates`, `POST /concepts/candidates` | List or propose concepts with exact supporting artifact quotes. |
| `POST /concepts/candidates/:id` | Approve, rename, merge, or reject a proposal. |
| `POST /questions/:id/qc` | Review a proposed question version. |
| `POST /judgments/:id/revise` | Append an appeal correction that supersedes the prior judgment. Requires `revise_judgment`; a client header alone is not enough, and denials are audited. |
| `GET /reviews/today` | Read currently due concepts and open reteach items. |
| `GET /agents/contract`, `GET /capabilities` | Read agent contract/capabilities. |
| `POST /backup` | Create a SQLite snapshot with `VACUUM INTO`. |

The server rejects fake evidence: non-null evidence quotes must exactly occur in the submitted answer; a missed rubric criterion uses a null quote and must identify the expected detail. A `forgot` judgment needs prior independent success. Hints or a cue force `independent` false even when the grader sends true, so that attempt cannot count as an independent pass. Three independent passes on separate days are required for `solid`, and at least one of those passes must use a different question id or version from the others. The grader's `variantPass` flag does not grant that. The ladder is 1 → 3 → 7 → 14 → 30 → 60 → 90 days. A `doesnt_understand` judgment routes to reteaching instead of a normal interval. Appeal history is retained rather than overwritten.

HTTP agent operations that grade, propose questions/concepts, review QC, read generation context, revise a judgment, or export the full database use the private `server/agent-permissions.json` config (copy `server/agent-permissions.example.json` and replace the example token locally). Set request headers `X-CIV-Agent` and `X-CIV-Agent-Token`; grant only the needed permission names (`read_context`, `revise_judgment`, and `export_full` among them). Unauthorized attempts fail closed and are audited. The loopback-only API and browser custom header are not internet-grade authentication. Never check in tokens or connect the unauthenticated server to a public interface.

### MCP stdio adapter

Run `npm run mcp` in an MCP client configuration. It serves 13 tools: `get_learning_state`, `read_daily_notes`, `get_concepts`, `get_due_concepts`, `create_daily_exam`, `propose_questions`, `start_exam`, `submit_answer`, `submit_judgment`, `review_judgment`, `finalize_exam`, `get_schedule`, and `append_daily_note`. It is a thin adapter over the same SQLite/repository and exam service, not a second implementation. `submit_answer` forwards the caller's `hintsUsed` and `cueLevel`. `submit_judgment` forwards the full grade contract, one judgment per concept including `variantPass`; independence and the unfamiliar-variant check stay in the exam service. Configure `CIV_MCP_AGENT` and one of `CIV_MCP_PERMISSIONS` or `CIV_MCP_PERMISSIONS_FILE`; the default file path is `server/mcp-permissions.json` (copy from `server/mcp-permissions.example.json`). Denied calls are logged. No SQL, `set_mastery`, or delete tool is exposed.

### Offline behavior and backup

`/exam` can display a cached student-safe session without the local server. Local drafts use `civ-exam-v1:draft`; answer submissions and raw timing events that cannot sync are stored in separate IndexedDB stores in `civ-exam-outbox-v1`, then replayed on reconnect with stable request and event IDs. Laptop is the primary exam surface: the wide answer workspace has documented navigation, confidence, hint, approach, and submit shortcuts. Those shortcuts work while an exam is in progress no matter which element is focused, including when focus is on the document body. Moving to a question focuses the answer editor. Coding-milestone and system-design phase buttons are 44px tall. Progress loads `/api/exams/:id/report` and shows bucket counts, evidence, and three next actions. The question bar targets senior Medium/Hard fluency, decisive system design, and leadership/scope behavioral examples; teaching explanations stay junior-friendly. Timing records item and section timestamps, hints, confidence, coding milestones, system-design phases, and verdicts. The Progress timing panel and `/api/exams/timing` still report descriptive medians by type and difficulty. Interview readiness is a separate provisional panel from `GET /api/readiness`, defined in [`BENCHMARK-DESIGN.md`](./BENCHMARK-DESIGN.md). The home notepad remains the place to write Markdown; concept extraction is a proposal that needs review. Phone offline answers stay on that device; because the API binds to Mac loopback, the phone cannot reach it through `127.0.0.1`.

For a one-off backup, run `npm run backup` only after verifying which DB `CIV_DB_PATH` resolves to. The script defaults to `data/progress.db`, writes under `data/backups` (or `CIV_BACKUP_DIR`), and copies the result to an isolated temporary restore location to check `integrity_check` and `foreign_key_check`. A test proof uses a temporary DB; never point acceptance tests at personal browser or production progress data.

Optional launchd auto-restart is not installed by default. After confirming the label and paths are unused, run `scripts/install-local-server-launchd.sh`; it refuses to overwrite an existing plist or a loaded service. Remove it with `scripts/uninstall-local-server-launchd.sh`. Logs are kept at `~/Library/Logs/civ-local-server/`; the uninstall script unloads the job and removes its plist, but leaves logs. Manual start remains `npm run server:start` and stop is `Ctrl+C`.

### Build and checks

- `npm run check` runs the repository test suite, both TypeScript no-emit checks, and ESLint.
- `GITHUB_PAGES=true npm run build` builds the static site including `/exam`; API handlers are not part of that static artifact.
- `npm run server:build` builds the local Route Handler server.
- `server/src/lib/exams.test.cjs` uses isolated temporary SQLite databases and covers migration, student payload privacy, retries/conflicts, bucket transitions, pass threshold, reteaching, appeals, backup restore, and denied MCP audit logging.

The V1 UI does not generate questions or grade answers with an AI on its own. A configured agent must propose/review questions and submit structured evidence-backed judgments. Offline browser storage is local and can be cleared by the browser; export/backup remains necessary. Do not infer real-world grading accuracy or interview learning gains from deterministic tests.
