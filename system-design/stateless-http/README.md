# Stateless HTTP — each request stands alone

Session: December 7, 2026, 6:52 PM PT (America/Los_Angeles). Status: basics taught and discussed; study in progress, not mastered.

Source: flashcard Minh shared from "Networking Essentials" (card 3 of 15), plus our discussion in this session. These notes record our own teaching discussion, not a copy of the lesson.

The flashcard, in our own words:

> Each request stands alone. The server keeps no information about previous requests, so a simple HTTP server is just a function of the request. The TCP connection underneath is still state that both sides hold.

## WHAT

Two different layers behave in opposite ways:

- **HTTP (application layer) is stateless.** The server does not remember your previous requests. Every request must carry everything the server needs to answer it.
- **TCP (transport layer, underneath HTTP) is stateful.** For the life of one connection, both sides keep track of the connection and of which bytes have been sent and acknowledged.

## WHY

Stateless servers are easy to scale and hard to confuse:

- Any server can answer any request, so a load balancer can send consecutive requests from the same user to different servers.
- No server can mix up two users by remembering the wrong one in its own memory.
- A server can crash and restart without losing a conversation, because there was no conversation stored in it.

The state a real app needs (who is logged in, what is in the cart) does not disappear — it moves out of the individual server's memory, to the client (cookie / token sent with each request) or to shared storage (a database or Redis) that every server can read.

## HOW — HTTP as a function of the request

```
response = f(request)
```

Same request in, same response out. No hidden memory from earlier requests changes the answer.

### Example 1 — the amnesiac waiter

A stateless server is like a waiter who forgets you completely every few seconds.

- You cannot say: "Same as last time."
- You must say, every time: "Burger, no onions, I'm at table 5."

That full, self-contained order is what an HTTP request is.

### Example 2 — login, then a second request

Request 1:

```
POST /login
{ "user": "minh", "password": "..." }

-> 200 OK, token: abc123
```

Request 2, ten seconds later:

```
GET /my-orders
```

Sent on its own, this fails to identify anyone — the server forgot Request 1. So the client resends its identity with every request:

```
GET /my-orders
Authorization: Bearer abc123

-> Server validates abc123, then knows whose orders to return.
```

### Example 3 — shopping cart

HTTP itself does not remember what you added to a cart. Either:

- the client sends the cart (or a cart / session identifier) with each request, or
- the server stores the cart in a database, keyed by the user or session ID that the request carries.

Either way, the individual web server answering the request holds no cart in its own memory.

### Example 4 — why this scales

```
Request 1 (with token) -> Load balancer -> Server A -> response
Request 2 (with token) -> Load balancer -> Server B -> response
```

Request 2 works on Server B because Server B never needed Server A's memory — everything it needed arrived in the request itself.

### Counter-example — a stateful server bug

```
let lastLoggedInUser;            // remembered in one server's memory

// Minh logs in  -> lastLoggedInUser = "minh"
// Uyen logs in  -> lastLoggedInUser = "uyen"   (overwrites it)
// Minh asks for /my-orders -> server thinks Minh is Uyen
```

Keeping per-user state in one server's memory both breaks correctness when users interleave and pins each user to that one server.

## HOW — TCP underneath is state

TCP is like a phone call, not a mailed letter. When a connection opens, both sides create and keep:

- Connection status (for example, ESTABLISHED)
- Sequence numbers — which bytes have been sent
- Acknowledgement numbers — which bytes the other side has confirmed receiving
- Window size — how much more the receiver can accept before being overwhelmed

### Example — downloading a photo over TCP

```
Client -> Server: Send bytes 1-1000
Server -> Client: Received up to 1000, send 1001-2000
Client -> Server: [bytes 1001-2000 are lost in transit]
Server -> Client: Still waiting for 1001 — resend from there
```

Both sides must remember where the transfer is. If either side forgets the sequence number, the connection breaks. When the connection closes, that TCP state is discarded.

## Diagram

```mermaid
flowchart TB
    C["Client"] -->|"Request 1: POST /login (user + password)"| S1["HTTP server A"]
    S1 -->|"Response: token abc123"| C
    C -->|"Request 2: GET /my-orders + Authorization: Bearer abc123"| LB["Load balancer"]
    LB -->|"Any server can answer — no memory needed"| S2["HTTP server B"]
    S2 -->|"Looks up token / shared data"| DB[("Shared storage: database / Redis")]
    S2 -->|"Response: Minh's orders"| C

    subgraph TCP["Underneath every exchange: one TCP connection (stateful)"]
        T1["Client TCP state: sequence, ack, window"] <-->|"bytes, in order, retransmit if lost"| T2["Server TCP state: sequence, ack, window"]
    end
```

## Key terms

- **Stateless** — the server retains no information about previous requests; each request is self-contained.
- **Stateful** — a participant keeps information across interactions that affects later ones.
- **Session / token** — identity information (cookie, session ID, or JWT) the client resends with each request so a stateless server can tell who is asking.
- **Shared storage** — a database or cache (for example Redis) where application state lives so any server can reach it.
- **Sequence / acknowledgement numbers** — the TCP bookkeeping that makes delivery reliable and in order.
- **Window size** — how much data TCP will send before waiting for acknowledgement (flow control).

## Questions and answers from this session

**Q: What does "each request stands alone" actually mean in practice?**
A: The server answers using only what is in that one request (plus shared storage it can look up from identifiers in the request). If information is not in the request, the server does not have it — which is why a login token is resent on every request.

**Q: Does stateless mean the app has no state at all?**
A: No. Login sessions, carts, and orders all still exist. They are stored on the client or in shared storage, not in one web server's memory.

**Q: How can HTTP be stateless if TCP underneath it is stateful?**
A: They are different layers solving different problems. TCP's state is about reliable delivery of bytes during one connection. HTTP's statelessness is about application meaning: the server does not remember earlier requests when deciding how to answer the next one.

**One-line summary:** HTTP forgets you between requests, so you resend everything needed each time; TCP remembers everything during a connection, so bytes arrive reliably and in order.

## Understanding checked and next step

- Covered in this session: stateless HTTP as a function of the request, login/token and cart examples, why stateless servers scale behind a load balancer, the in-memory stateful-server bug, and TCP connection state (sequence, acknowledgement, window) underneath.
- Not yet covered: cookies vs JWTs in detail (where the token lives, how it is validated, expiry), and how sessions are stored in Redis in a real design.
- Next step: cookies and JWTs — how the "resend your identity" example works in a real login flow — or a short quiz on this card, at Minh's choice.
