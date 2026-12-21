# API Design — live study page

Phone-first study notes audited against Hello Interview's [API Design](https://www.hellointerview.com/learn/system-design/core-concepts/api-design) article. Redesigned with the collapsible card system from the 09-rate-limiting diagram (branch `api-design-redesign`).

## Stable URL

`/system-design/api-design/`

**Preview = production build, never dev server.** Dev (`next dev`) hydration fails via the tailnet IP (HMR websocket) — every button is a no-op for Minh. Serve: `npm run build && npx next start -p 4318 -H 0.0.0.0`, rebuild + restart after edits. Dev server is localhost-only debugging.

On GitHub Pages: `/coding-interview-visualized/system-design/api-design/`

## Where the source lives

- **Section content:** `src/lib/api-design/sections.tsx` — one `ApiDesignSection` object per topic
- **Shell (collapsible UI + sticky nav):** `src/app/system-design/api-design/shell.tsx`
- **Page entry:** `src/app/system-design/api-design/page.tsx` — renders `<ApiDesignShell />`
- **Diagrams:** `public/system-design/api-design/diagrams/` — 9 HTML files, do not edit

## How to add a section mid-conversation

1. Insert one object into `apiDesignSections` in `src/lib/api-design/sections.tsx` at the teaching position (append only when the topic belongs at the end).
   Required fields: `id`, `number` (e.g. `"15"`), `title`, `subtitle`, `blocks[]`.  
   Optional: `diagram: { file, title, takeaway }`.
2. Each block: `{ heading, tone, content }`.  
   Tones: `neutral` (arch/flow) · `blue` (code) · `orange` (real example) · `green` (why it matters / ✓ good) · `red` (✗ not good) · `yellow` (interview tip) · `default` (self-check).
3. Every section needs a `red` Bad block and a `green` Good block.
4. Run `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` and `npx eslint`.
5. Rebuild + restart the production preview (above), click-test buttons at 390px via the tailnet URL. Do **not** commit/push — Chopper reviews and ships.

## Design system

Matches the `09-rate-limiting.html` diagram aesthetic:
- Dark palette: bg `#0f0f0f`, card `#1c1c1c`, border `#3a3a3a`, text `#f0f0f0`, sub `#aaaaaa`
- Color meanings: neutral/blue = arch, orange = real example, green = why/good, red = bad, yellow = tip
- Cards: 1.5px border, 12px radius, 14px padding, 16px gap, 17px bold heading
- Code blocks: 13px monospace, `#2a2a2a` bg, `whitespace-pre` with horizontal scroll
- Nav: sticky chips scroll horizontally; active chip = purple highlight; expand/collapse all controls

## Default panel state

First section open (`00 · API Types`), all others collapsed. Nav chip tap opens + scrolls + updates hash. URL hash deep-links work on load (`#graphql` → opens that panel).

## Content coverage (audited vs Hello Interview)

| Topic | Status |
|---|---|
| API types flowchart (REST default, GraphQL signal, RPC internal) | ✅ Section 00 |
| REST resource modeling (nested vs flat, path/query/body) | ✅ Section 04 |
| HTTP methods + idempotency per method | ✅ Section 04 |
| Passing data (path vs query vs body, booking example) | ✅ Section 04 |
| Returning data + status codes (200/201/400/401/404/429/500) | ✅ Section 04 |
| Visualize endpoints as app screens (entity map, URL grammar, journey) | ✅ Section 05 |
| GraphQL schema/types/relationships | ✅ Section 06 |
| N+1 + DataLoader/batching | ✅ Section 06 |
| Field-level authorization in GraphQL | ✅ Section 06 |
| RPC: action-oriented, .proto, Protobuf, Thrift mention, HTTP/2 | ✅ Sections 01–03 |
| When to use gRPC (perf/type-safety/streaming/internal) | ✅ Sections 01, 03 |
| 9 principles each with code + Bad/Good | ✅ Sections 07–10, 11–12 |
| Offset vs cursor pagination (stability, jump-to-page tradeoff) | ✅ Section 11 |
| Filtering/sorting conventions (?status=, ?sort=-, consistent names) | ✅ Section 11 |
| Idempotency keys (key per attempt, not per user/event) | ✅ Section 10 |
| Consistent error envelope (machine-readable code + human message) | ✅ Section 12 |
| Versioning URL vs header (URL safer in interviews) | ✅ Section 12 |
| Security authn vs authz (two-step check) | ✅ Section 13 |
| API keys vs JWT (server-to-server vs user sessions, stateless verify) | ✅ Section 13 |
| RBAC (customer/venue_manager/admin) | ✅ Section 13 |
| Rate limits with numbers (1000/hr user, 100/hr IP, 10/min endpoint) | ✅ Section 14 |
| Gateway/middleware placement + 429 + Retry-After | ✅ Section 14 |
| Conclusion (5 min max, judgment over perfection, fallback answers) | ✅ Section 15 |
| Source attribution link to Hello Interview | ✅ Page header |

## Source attribution

Study notes follow Hello Interview's [API Design](https://www.hellointerview.com/learn/system-design/core-concepts/api-design) article as the source outline (Ticketmaster running example throughout). These notes are our own Q&A write-up with Bad/Good examples and interview tips — not a copy of the article.

## Diagram credits

| Diagram | Made by |
|---------|---------|
| 01 REST resources | Grok 4.7-medium (Cursor) |
| 02 GraphQL | Kiro CLI |
| 03 RPC / gRPC | Grok 4.7-medium (Cursor) |
| 04 API principles | Grok 4.7-medium (Cursor) |
| 05 Pagination & filtering | Kiro CLI |
| 06 Idempotency keys | Kiro CLI |
| 07 Errors & versioning | Grok 4.7-medium (Cursor) |
| 08 Auth | Kiro CLI |
| 09 Rate limiting | Kiro CLI |
