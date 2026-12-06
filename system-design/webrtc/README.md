# WebRTC — peer-to-peer real-time communication

Session: December 6, 2026, 3:23–3:30 PM PT (America/Los_Angeles). Status: basics taught and discussed; study in progress, not mastered.
Source: screenshot Minh shared from a "Networking Essentials" whiteboard lesson on WebRTC (signaling / STUN / TURN diagram), plus our discussion in this session. These notes record our own teaching discussion, not a copy of the lesson.

## WHAT

WebRTC is how two browsers (Client A and Client B) send real-time video, audio, or data **directly to each other** — peer-to-peer — instead of sending the media through a central server.

The problem: neither client has a public address the other can just dial. Most devices sit behind a router / NAT with a private address (like `192.168.1.5`), so before the direct connection can exist, three helper servers do the setup work.

## WHY

Real-time calls need low latency and low server cost. If all video went through your own server, you would pay for all that bandwidth, add delay, and create a bottleneck. WebRTC keeps the heavy media on the direct peer path; the servers only handle introduction and fallback.

Used for: 1-to-1 video/audio calls (Google Meet, WhatsApp, Discord style), in-browser video chat, peer-to-peer screen sharing, and direct browser-to-browser file/data transfer.

## HOW — the four steps on the whiteboard

1. **Connect to the signaling server; learn about peers.** Client A and Client B both connect to the signaling server (usually over WebSocket). It only passes introductory messages — the call offer/answer and connection information (SDP). It does **not** carry video or audio, and it is not part of the WebRTC standard itself — each app builds its own.
2. **Find publicly addressable address/ports (STUN).** Each client asks a STUN server, "What IP address and port do you see me coming from?" STUN reflects back the client's public address as seen from the internet. That address becomes one of the client's ICE candidates. STUN is cheap: it reflects, it does not relay.
3. **Share connection information between peers.** A and B exchange their candidates through the signaling server, then try to connect directly to each other using them (NAT hole punching, coordinated by ICE).
4. **Connect to peers, share data, periodically refresh connection information.** Media/data now flows straight A ↔ B. The clients periodically refresh their connection information to keep the NAT mapping open and to handle network changes (for example Wi-Fi to cellular).

**Fallback — TURN.** If the clients cannot connect directly (for example a strict corporate firewall or symmetric NAT), a TURN server relays the media between them: A → TURN → B. It works in almost all cases, but it is expensive because the server carries all the media bandwidth, so it is used only as a last resort.

## Diagram

```mermaid
flowchart LR
    A["Client A"] <-->|"1. Connect, exchange offer/answer and candidates (signaling only, no media)"| SIG["Signaling Server"]
    B["Client B"] <-->|"1. Connect, learn about peer"| SIG
    A -->|"2. What is my public address/port?"| STUN["STUN Server"]
    B -->|"2. What is my public address/port?"| STUN
    STUN -->|"Public address/port (ICE candidate)"| A
    STUN -->|"Public address/port (ICE candidate)"| B
    A <-->|"4. Direct peer connection: video / audio / data, refreshed periodically"| B
    A -.->|"Fallback only if direct connection fails: relayed media"| TURN["TURN Server"]
    B -.->|"Fallback only if direct connection fails: relayed media"| TURN
```

Step 3 is the exchange in the signaling arrows above: after STUN replies, A and B share their candidates with each other through the signaling server.

## Participants

| Participant | Responsibility | Carries media? |
| --- | --- | --- |
| Client A / Client B | The two browsers/peers that want to talk; gather candidates, connect, send media/data | Yes — directly to each other |
| Signaling server | Introduces the peers; passes offer/answer (SDP) and ICE candidates back and forth | No — messages only |
| STUN server | Tells each client its publicly visible IP address and port | No — a short reflection reply |
| TURN server | Relays media between the peers when a direct connection is impossible | Yes — only as fallback |

## Key terms

- **NAT** — the router function that lets many private-address devices share one public address; it is why a client does not already know its public address.
- **ICE** — the framework that gathers candidate addresses (local, STUN-discovered, TURN relay) and tests pairs of them until one works.
- **SDP** — the description of what a peer wants to send (codecs, media type) exchanged as the offer/answer through signaling.
- **Peer-to-peer** — after setup, the data travels directly between the two clients rather than through a central media server.

## Questions and answers from this session

**Q: Why do we need so many servers — why three servers for Client A and Client B to talk to each other?**
A: Each one solves a different problem the others cannot. Signaling introduces the peers and passes the setup messages, because they have no way to find each other at all. STUN tells each peer its public address, because behind NAT a client only knows its private address. TURN is the backup relay for networks that block a direct connection. Remove signaling and they never meet; remove STUN and they usually do not know where to connect; remove TURN and some calls simply fail.

**Q: When do we use this?**
A: Whenever an app needs real-time video, audio, or data straight between browsers without the media passing through your own server — video calls, in-app video chat, screen sharing, or sending a file directly from one person to another while both are on the website.

**Q: Why pick this architecture? Why not use another design?**
A: Because the heavy traffic — the video and audio — flows directly between people, so it is faster (lower latency), cheaper (your servers do not carry the media), and more private. The alternative, sending everything through a central media server, costs more bandwidth, adds delay, and creates a bottleneck/scaling problem for live calls. A central server design can still be the right choice when you need recording, moderation, or many-party calls (an SFU is the common middle ground) — that is a later topic.

**Q: So this is like peer-to-peer?**
A: Exactly. WebRTC is peer-to-peer at its core. The helper servers only do the introduction (and TURN stays involved only when it has to relay as fallback); the goal is two clients talking directly, like two people talking directly instead of through a middleman.

**One-line summary:** Signaling coordinates, STUN discovers, TURN relays, WebRTC connects.

## Minh's recap — December 6, 2026, 3:31 PM PT

Minh explained WebRTC back in his own words for interview purposes:

- WebRTC is for when you want a peer-to-peer connection that shares data directly between the two clients.
- You pick it because you do not want to rely on middle servers for the media — that saves money and server cost, and improves latency.
- It is peer-to-peer like FaceTime: sharing a file, real-time chat, or a live call.
- Client A and Client B use three servers:
  - **Signaling server** — responsible for connecting A and B, and for sharing connection information between the peers.
  - **STUN server** — talks to A and B to find publicly addressable addresses / available public ports.
  - **TURN server** — the fallback for clients that cannot connect to one another directly.

Assessment: the recap is correct. One refinement to keep for interviews: the cost saved is mainly **bandwidth / relay cost** (a central server carrying all the video), not storage cost — WebRTC media is live and is not stored by the servers in this design.

## Understanding checked and next step

- Covered in this session: why three helper servers exist, the four whiteboard steps in order, STUN vs TURN (discover vs relay), when WebRTC is used, and why peer-to-peer is chosen over a central media server.
- Not yet covered: ICE candidate types and priority in detail, SDP offer/answer contents, group calls / SFU vs mesh, and security (DTLS-SRTP encryption).
- Next step: resume here and go one level deeper on ICE — how candidate pairs are tested and why TURN gets picked last — or apply this to a sample design question ("Design a video-calling app") when Minh asks.
