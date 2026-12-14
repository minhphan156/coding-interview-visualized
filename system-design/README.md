# System design study workspace

Documentation-only study notes for backend APIs and system design interviews. Start by reading [AGENTS.md](AGENTS.md), then the selected problem's notes and resumption checkpoint.

## Infographics

- [Infographics](infographics/README.md): one-page visual explainers for flipping through and reviewing concepts — starting with Layers 3, 4, & 7 (how the internet moves data).

## Problems

- [URL shortener](url-shortener/README.md): prior study guide and checkpoint.
- [Payment system](payment-api/README.md): [complete proposed interview reference](payment-api/solution.md) and [requirements coverage](payment-api/coverage.md); teacher-led lessons remain in progress. [Resume here](payment-api/RESUME.md).
- [WebRTC](webrtc/README.md): peer-to-peer real-time communication — signaling, STUN, and TURN. Basics taught December 6, 2026; study in progress.
- [Stateless HTTP](stateless-http/README.md): each request stands alone — stateless HTTP as a function of the request, with stateful TCP underneath. Basics taught December 7, 2026; study in progress.
- [Networking: SSE vs WebSocket](networking-sse-websocket/README.md): one-way push vs two-way bridge — HTTP upgrade handshake, HTTPS/TLS/WSS, TCP SYN/ACK, layers 4–7, heartbeat. Verbatim Dec 14, 2026 conversation saved as the baseline for the bite-size study page at `/system-design/networking`.

The payment reference now covers the source’s publicly visible core and reliability/security/scale topics. It is documentation, not an implemented or load-tested system. Earlier checkpoints retain the actual teaching history; reference completion does not mark a topic mastered.
