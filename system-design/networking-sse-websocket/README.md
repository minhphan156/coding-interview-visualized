# Networking — Server-Sent Events vs WebSocket

Session: December 14, 2026, 9:24–10:01 AM PT (America/Los_Angeles). Status: basics taught and discussed; study in progress, not mastered.

## Baseline document

- [conversation-2026-12-14.md](conversation-2026-12-14.md) — the full voice conversation, saved verbatim at Minh's request (no paraphrasing), as the baseline for the study page. It also includes the Muse-credit daily-check discussion from earlier in the same call.

## Study page

The conversation is broken into bite-size lessons at `/system-design/networking` in this site (source: `src/lib/networking-study/lessons.ts`, `src/components/networking-study.tsx`): direction (one-way vs two-way), why not always WebSocket, the HTTP upgrade handshake and client/server nodes, HTTPS/TLS/WSS, TCP SYN/SYN-ACK/ACK underneath, and layers 4–7 plus heartbeat. Missed questions retry at the end of each lesson; progress, XP, and streak live in browser localStorage only.

Where the spoken chat simplified a concept, the cards clarify it — notably TLS placement (commonly mapped to OSI layers 5–6, in practice between TCP and HTTP), SSE keep-alive comment lines, and TCP timeout variability. The verbatim conversation document is not edited to match.
