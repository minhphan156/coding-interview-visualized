# System Design Infographics

Visual, one-page explainers for system design interview concepts — meant to be flipped through for quick review, not read like the full study notes in the topic folders.

Added December 9, 2026.

## How this folder works

- One infographic per file, numbered in flip order: `NN-short-concept-name.<ext>`
- Keep the original image file as-is (webp/png/jpg). No edits to the image itself.
- Add every new infographic to the index below, with a 1–2 line takeaway and the interview angle.
- Full study notes still live in their own topic folders (`../webrtc/`, `../stateless-http/`, etc.). An infographic is the recap card, not a replacement for those notes.

## Index

### 01 — How the Internet Moves Data: Layers 3, 4, & 7
File: `01-internet-data-layers-3-4-7.webp`
Analogy: the postal service.

- **Layer 7 — Application (the meaning of the package):** HTTP is the actual request (`GET /users/42` = "please send me this page"), DNS is the translator (example.com → IP 93.184.216.34), WebSockets are an ongoing two-way conversation.
- **Layer 4 — Transport (delivery service level):** TCP = registered delivery — tracks packages, resends missing ones, delivers in order. UDP = regular mail — sends quickly, no tracking or order guarantee.
- **Layer 3 — Network (the postal system & routing):** IP puts the destination address on each packet; routers decide which roads move it toward that address. Best-effort — no guarantee every package arrives.

**Takeaway for interviews:** A browser request uses all three — Layer 7 creates the message, Layer 4 carries it reliably via TCP, Layer 3 routes it to the server's IP address. When a design question turns on reliability vs. speed, that's usually a Layer 4 (TCP vs. UDP) choice; when it turns on meaning/protocol, that's Layer 7.

### 02 — The Journey of a Web Request
File: `02-journey-of-a-web-request.jpeg`

- Follow a browser request through DNS, TCP and TLS, HTTP, a load balancer, a backend and a database, then back to the browser.
- **Takeaway for interviews:** Explain the responsibility of each hop and distinguish TCP transport, HTTP messages and REST API conventions.

## Adding a new one

1. Drop the image in this folder as the next number: `02-...`, `03-...`
2. Add it to the index above with its takeaway.
3. If it expands a topic folder, link it from that folder's README too.

## Publishing to the gallery

Copy each image unchanged into both this folder and `public/infographics/`. Add one ordered entry with its title, filename, dimensions, alt text, and takeaways to `src/lib/infographics.ts`, and add its index entry above.
