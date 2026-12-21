# API Design — live study page

Phone-first study notes from the December 20, 2026 voice-call session on API design. The page is meant to be reloaded during the conversation as new concepts are appended.

## Stable URL

`/system-design/api-design/`

Locally: `http://localhost:4318/system-design/api-design`

Live session preview: run the dev server on the Mac (`next dev -p 4318`) and open it over Tailscale at the Mac's tailnet address, port 4318 — edits show on reload with no deploy wait. GitHub `main` + Pages remain the durable copy; push after each update.

On GitHub Pages the site base path is `/coding-interview-visualized`, so the published URL is `/coding-interview-visualized/system-design/api-design/`.

## Where the source lives

- Section content: `src/lib/api-design/sections.tsx` (`apiDesignSections`)
- Page: `src/app/system-design/api-design/page.tsx`
- Diagrams: `public/system-design/api-design/diagrams/` (the nine HTML files, copied unchanged)
- Nav entry: a small link on `src/app/system-design/page.tsx`

## How to add a section mid-conversation

1. Append one object to `apiDesignSections` in `src/lib/api-design/sections.tsx` (`id`, `kicker`, `title`, optional `diagram`, `body`).
2. If the concept has a diagram, copy the HTML file into `public/system-design/api-design/diagrams/` and set `diagram.file` to that filename.
3. Run `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` and `npx eslint`.
4. Commit and push to `main`. GitHub Pages rebuilds.
5. Minh reloads the page.

## Source attribution

Study notes follow the December 20, 2026 discussion, using Hello Interview’s [API Design](https://www.hellointerview.com/learn/system-design/core-concepts/api-design) article as the source outline (Ticketmaster examples, REST / GraphQL / RPC, principles, pagination, idempotency, errors, versioning, auth, rate limiting). These notes are our own Q&A write-up of that conversation, not a copy of the article.

## Diagram credits

Diagrams were generated December 20, 2026. Credits from the diagram set README:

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
