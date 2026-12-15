// Networking study path: Server-Sent Events vs WebSocket.
//
// Source baseline: system-design/networking-sse-websocket/conversation-2026-12-14.md
// (Minh's Dec 14, 2026 voice conversation, saved verbatim). These cards break
// that conversation into small pieces and clarify simplifications from the
// spoken chat where needed (TLS vs OSI layers, SSE heartbeat comments, TCP
// timeout variability) without editing the verbatim document.

export type TeachStep = {
  kind: "teach";
  id: string;
  title: string;
  body: string;
  diagram: string;
};

export type QuestionStep = {
  kind: "question";
  id: string;
  tag: string;
  prompt: string;
  choices: string[];
  correct: number;
  explain: string;
};

// One 5-pair memory round per lesson (REQUIREMENTS.md Task 4). Terms and
// definitions come from that lesson's own content and agree with the verbatim
// baseline conversation.
export type MatchStep = {
  kind: "match";
  id: string;
  pairs: { id: string; term: string; definition: string }[];
};

// Interleaved confusables round (REQUIREMENTS.md Task 7 / Memory science §3):
// a scenario asks the learner to pick the right protocol from the four
// confusables. Facts agree with the verbatim baseline: REST = request/response
// over HTTP, GraphQL = client asks for exact fields over HTTP, SSE = server
// pushes one-way over an open HTTP stream, WebSocket = two-way persistent
// connection.
export type ConfusableStep = {
  kind: "confusable";
  id: string;
  tag: string;
  scenario: string;
  choices: string[];
  correct: number;
  explain: string;
};

// Scenario-transfer question (Memory science §6): concrete case, choose
// protocol AND justify. The justify-style feedback is explanatory by design.
export type ScenarioStep = {
  kind: "scenario";
  id: string;
  tag: string;
  prompt: string;
  choices: string[];
  correct: number;
  explain: string;
};

// Free-recall-before-reveal card (Memory science §2): the learner recalls
// first (type or say it), self-grades "I got it" / "I missed it", and only
// then sees the answer. Wired into spaced scheduling like questions.
export type RecallStep = {
  kind: "recall";
  id: string;
  tag: string;
  prompt: string;
  answer: string;
  explain: string;
};

export type StudyStep = TeachStep | QuestionStep | MatchStep | ConfusableStep | ScenarioStep | RecallStep;

export type Lesson = {
  id: string;
  unit: string;
  title: string;
  subtitle: string;
  recap: string[];
  steps: StudyStep[];
};

export const lessons: Lesson[] = [
  {
    id: "direction",
    unit: "Unit 1 · Direction",
    title: "One-way or two-way?",
    subtitle: "SSE pushes. WebSocket talks back.",
    recap: [
      "SSE: server → client only, on one open HTTP stream.",
      "WebSocket: either side can send a message at any time — that is what “two-way” means.",
      "Dashboard that only receives updates → SSE. Chat / live coaching → WebSocket.",
    ],
    steps: [
      {
        kind: "teach",
        id: "d-teach-1",
        title: "Server-Sent Events (SSE)",
        body: "The client opens one HTTP connection and then just listens. The server pushes text updates down that stream whenever it has something new. The client cannot send back on that same stream.",
        diagram: "Client ──GET──▶ Server\nClient ◀──push── Server\nClient ◀──push── Server",
      },
      {
        kind: "teach",
        id: "d-teach-2",
        title: "WebSocket",
        body: "After one opening handshake, the connection stays open as a two-way bridge. “Two-way” means either side can actively send at any moment, without opening a new request each time.",
        diagram: "Client ──message──▶ Server\nClient ◀──message── Server\nClient ──message──▶ Server",
      },
      {
        kind: "question",
        id: "d-q1",
        tag: "Direction",
        prompt: "In SSE, which direction can messages travel on the open stream?",
        choices: ["Server → client only", "Client → server only", "Both directions", "Neither — it polls"],
        correct: 0,
        explain: "SSE is one-way: the server pushes, the client listens. To send data, the client makes a separate normal request.",
      },
      {
        kind: "question",
        id: "d-q2",
        tag: "Two-way",
        prompt: "What does “two-way” mean for WebSocket?",
        choices: [
          "Two separate connections, one each way",
          "Either side can send at any time on one connection",
          "Every message must get a reply",
          "The server sends each message twice",
        ],
        correct: 1,
        explain: "One persistent connection, and either side can actively send whenever it wants — no new request, no waiting for a turn.",
      },
      {
        kind: "question",
        id: "d-q3",
        tag: "Pick the tool",
        prompt: "A dashboard only needs live numbers pushed from the backend. Best first choice?",
        choices: ["WebSocket", "SSE", "GraphQL mutation", "A new REST call every second"],
        correct: 1,
        explain: "One-way push is exactly SSE's job: simple, rides on HTTP, and the browser reconnects automatically.",
      },
      {
        kind: "question",
        id: "d-q4",
        tag: "Pick the tool",
        prompt: "A live camera coach must receive frames and send guidance back continuously. Best fit?",
        choices: ["SSE", "REST polling", "WebSocket", "A static page"],
        correct: 2,
        explain: "Both sides send whenever they need to — that back-and-forth is what WebSocket is for.",
      },
      {
        kind: "question",
        id: "d-q5",
        tag: "True or false",
        prompt: "True or false: an SSE client can reply on the same stream it is listening to.",
        choices: ["True", "False"],
        correct: 1,
        explain: "False. The stream is server → client only. Sending anything back takes a separate request.",
      },
      {
        kind: "match",
        id: "d-m1",
        pairs: [
          { id: "d-m1a", term: "SSE", definition: "Server → client only, on one open HTTP stream" },
          { id: "d-m1b", term: "WebSocket", definition: "Either side can send at any time on one connection" },
          { id: "d-m1c", term: "Two-way", definition: "Messages flow in both directions, not just server→client" },
          { id: "d-m1d", term: "SSE reply", definition: "Sending data back takes a separate normal request" },
          { id: "d-m1e", term: "Live dashboard", definition: "Only receives updates → SSE" },
        ],
      },
    ],
  },
  {
    id: "why-not-always-websocket",
    unit: "Unit 2 · Trade-offs",
    title: "Why not always WebSocket?",
    subtitle: "Two-way is powerful — and it costs you.",
    recap: [
      "WebSocket complexity is lifecycle work: reconnect, heartbeat, missed messages, scaling, proxies.",
      "SSE rides on normal HTTP, so existing infrastructure and browser auto-reconnect come free.",
      "If you only need server push, SSE is lighter. Pay for WebSocket when you need both directions.",
    ],
    steps: [
      {
        kind: "teach",
        id: "w-teach-1",
        title: "The WebSocket bill",
        body: "A socket stays open on both sides, using memory per client. You own the lifecycle: detect drops, reconnect, replay missed messages, heartbeat, scale socket state across servers (often with something like Redis), and make sure proxies allow the upgrade.",
        diagram: "Your code owns:\nreconnect · heartbeat · replay\nscaling · proxy upgrade",
      },
      {
        kind: "teach",
        id: "w-teach-2",
        title: "What SSE gives you free",
        body: "SSE is plain HTTP, so load balancers, proxies, and firewalls already understand it. The browser's built-in EventSource reconnects automatically when the stream drops — even sending the last event id so the server can resume.",
        diagram: "Browser EventSource:\nauto-reconnect ✓\nHTTP infrastructure ✓",
      },
      {
        kind: "question",
        id: "w-q1",
        tag: "Trade-off",
        prompt: "Why not use WebSocket for everything, since it does two directions?",
        choices: [
          "It cannot carry text",
          "You pay lifecycle complexity even when you only need push",
          "Browsers do not support it",
          "It only works on Fridays",
        ],
        correct: 1,
        explain: "Two-way is not free: open sockets, your own reconnect and heartbeat, scaling state. If one-way push is enough, SSE is simpler and lighter.",
      },
      {
        kind: "question",
        id: "w-q2",
        tag: "Complexity",
        prompt: "A user's laptop sleeps and the WebSocket dies. Who handles reconnect and missed messages?",
        choices: ["The browser, automatically", "Your application code", "The TLS layer", "Nobody — it never drops"],
        correct: 1,
        explain: "Plain WebSocket gives you a pipe and nothing else. Reconnect logic and replaying what was missed are yours to build (or a library's).",
      },
      {
        kind: "question",
        id: "w-q3",
        tag: "SSE freebies",
        prompt: "What does the browser do for SSE that it does not do for plain WebSocket?",
        choices: ["Encrypt it", "Reconnect automatically", "Compress it", "Turn it two-way"],
        correct: 1,
        explain: "EventSource reconnects on its own after a drop. A plain WebSocket just fires close — reconnecting is your code's job.",
      },
      {
        kind: "question",
        id: "w-q4",
        tag: "Scaling",
        prompt: "You run three server instances. A WebSocket message must reach a client connected to instance B. What do you need?",
        choices: [
          "Nothing special",
          "Shared state / pub-sub between instances, e.g. Redis",
          "A bigger monitor",
          "SSE instead, always",
        ],
        correct: 1,
        explain: "Each socket lives in one process's memory. To route messages across instances you add shared pub/sub — part of the WebSocket complexity bill.",
      },
      {
        kind: "question",
        id: "w-q5",
        tag: "True or false",
        prompt: "True or false: SSE needs no server process — the browser does everything.",
        choices: ["True", "False"],
        correct: 1,
        explain: "False. The server still holds each stream open and pushes updates. The browser only handles reconnecting for you.",
      },
      {
        kind: "match",
        id: "w-m1",
        pairs: [
          { id: "w-m1a", term: "The WebSocket bill", definition: "Reconnect, heartbeat, replay, scaling, proxy upgrade" },
          { id: "w-m1b", term: "SSE freebies", definition: "HTTP infrastructure + browser auto-reconnect come free" },
          { id: "w-m1c", term: "Laptop sleeps, socket dies", definition: "Your code — not EventSource — owns reconnect and replay" },
          { id: "w-m1d", term: "Three server instances", definition: "Shared state / pub-sub between instances, e.g. Redis" },
          { id: "w-m1e", term: "One-way push only", definition: "SSE is simpler and lighter" },
        ],
      },
    ],
  },
  {
    id: "handshake",
    unit: "Unit 3 · The bridge",
    title: "The handshake & the nodes",
    subtitle: "HTTP opens the door, then WebSocket takes over.",
    recap: [
      "WebSocket starts as an HTTP upgrade request with a key; the server replies 101 Switching Protocols.",
      "One handshake, then messages flow freely — no GET/POST per message.",
      "Client node: browser's native WebSocket. Server node: a listener (Node: the `ws` library) beside your REST endpoints.",
      "Socket.IO adds reconnect/rooms, but both ends must speak Socket.IO — it is not plain WebSocket.",
    ],
    steps: [
      {
        kind: "teach",
        id: "h-teach-1",
        title: "The upgrade handshake",
        body: "The browser sends an HTTP request with an Upgrade header and a special key. If the server agrees, it replies 101 Switching Protocols with a matching key. From that moment the connection stops being HTTP and becomes the persistent two-way bridge.",
        diagram: "Client ──HTTP Upgrade + key──▶ Server\nClient ◀──101 Switching Protocols── Server\nClient ◀═══ WebSocket messages ═══▶ Server",
      },
      {
        kind: "teach",
        id: "h-teach-2",
        title: "Two new nodes on the board",
        body: "Client side: a WebSocket object next to your REST-calling code. Server side: a WebSocket listener next to your REST endpoints — often the same server and port. In Node/TypeScript the popular plain choice is the `ws` library; the browser uses its built-in WebSocket, no install.",
        diagram: "Browser:  REST calls   +  WebSocket object\nServer:   REST routes  +  ws listener\n          (one socket object per client)",
      },
      {
        kind: "question",
        id: "h-q1",
        tag: "Handshake",
        prompt: "How does a WebSocket connection begin?",
        choices: [
          "With a SYN packet only",
          "With an HTTP upgrade request",
          "With a GraphQL query",
          "With an SSE stream",
        ],
        correct: 1,
        explain: "HTTP is the doorman: one upgrade request with a key, the server answers 101, and only then does WebSocket exist.",
      },
      {
        kind: "question",
        id: "h-q2",
        tag: "Handshake",
        prompt: "How many handshakes does a WebSocket need to send 100 messages?",
        choices: ["100", "2", "1", "0"],
        correct: 2,
        explain: "One handshake at the start. After the upgrade, all 100 messages walk across the open bridge freely.",
      },
      {
        kind: "question",
        id: "h-q3",
        tag: "REST vs WebSocket",
        prompt: "After the upgrade, how does the client send data?",
        choices: [
          "GET, POST, PUT, DELETE like REST",
          "WebSocket messages (frames) — no HTTP methods",
          "A new handshake per message",
          "It cannot send",
        ],
        correct: 1,
        explain: "HTTP methods belong to REST. On the bridge you send messages; your app decides what they mean.",
      },
      {
        kind: "question",
        id: "h-q4",
        tag: "Popular choices",
        prompt: "Plain WebSocket in a web app: what runs on each end?",
        choices: [
          "Browser native WebSocket + Node `ws` library",
          "`ws` in the browser + native on the server",
          "Socket.IO client + plain `ws` server",
          "EventSource + `ws`",
        ],
        correct: 0,
        explain: "`ws` is Node-only — it does not run in the browser. The browser side is the built-in WebSocket object.",
      },
      {
        kind: "question",
        id: "h-q5",
        tag: "Socket.IO",
        prompt: "Can a browser's native WebSocket connect to a Socket.IO server?",
        choices: ["Yes, always", "No — both ends must speak Socket.IO", "Only over HTTPS", "Only on localhost"],
        correct: 1,
        explain: "Socket.IO is its own protocol on top of WebSocket (with reconnect, rooms, fallback). Native WebSocket and Socket.IO do not mix on the wire.",
      },
      {
        kind: "question",
        id: "h-q6",
        tag: "True or false",
        prompt: "True or false: adding WebSocket means deleting your REST endpoints.",
        choices: ["True", "False"],
        correct: 1,
        explain: "False. They sit side by side: REST for request–response, WebSocket listener for the long-lived bridge — often same server, same port.",
      },
      {
        kind: "match",
        id: "h-m1",
        pairs: [
          { id: "h-m1a", term: "WebSocket start", definition: "An HTTP upgrade request with a key" },
          { id: "h-m1b", term: "Server's reply", definition: "101 Switching Protocols" },
          { id: "h-m1c", term: "100 messages", definition: "1 handshake at the start, then they flow freely" },
          { id: "h-m1d", term: "Browser side", definition: "Built-in WebSocket object, no install" },
          { id: "h-m1e", term: "Server side (Node)", definition: "The `ws` library beside your REST endpoints" },
        ],
      },
    ],
  },
  {
    id: "https-tls-wss",
    unit: "Unit 4 · The tunnel",
    title: "HTTPS, TLS & WSS",
    subtitle: "Same tunnel, different conversations inside.",
    recap: [
      "HTTPS = HTTP inside a TLS-encrypted tunnel. It says nothing about GET vs POST.",
      "WSS = WebSocket Secure: TLS first, then the HTTP upgrade inside it.",
      "Typing an https URL is usually a GET — but the same tunnel can carry POST/PUT/DELETE.",
    ],
    steps: [
      {
        kind: "teach",
        id: "t-teach-1",
        title: "HTTPS is HTTP + TLS",
        body: "“HTTP with TLS” and “https://” are the same thing. TLS builds the encrypted tunnel; HTTP requests travel inside it. The https in the URL tells you the tunnel is secure — not which method (GET, POST…) is being used.",
        diagram: "TLS tunnel (encrypted)\n┌─────────────────────────┐\n│  HTTP GET / POST / …    │\n└─────────────────────────┘",
      },
      {
        kind: "teach",
        id: "t-teach-2",
        title: "WSS is the same idea",
        body: "WSS stands for WebSocket Secure. The browser opens a TLS tunnel, does the HTTP upgrade handshake inside it, then sends WebSocket messages through it. SSE over https works the same way: the stream runs inside TLS.",
        diagram: "wss://  =  TLS tunnel\n           + HTTP upgrade\n           + WebSocket messages",
      },
      {
        kind: "question",
        id: "t-q1",
        tag: "HTTPS",
        prompt: "What is the difference between https:// and “HTTP with TLS”?",
        choices: ["https is faster", "No difference — same thing", "TLS is only for WebSocket", "https has no encryption"],
        correct: 1,
        explain: "HTTPS literally is HTTP running inside a TLS tunnel. Two names, one mechanism.",
      },
      {
        kind: "question",
        id: "t-q2",
        tag: "WSS",
        prompt: "What does WSS mean?",
        choices: [
          "WebSocket Secure — WebSocket over TLS",
          "WebSocket Server Side",
          "A faster kind of SSE",
          "WebSocket without a handshake",
        ],
        correct: 0,
        explain: "Like https for pages, wss is the encrypted version of ws. In production, always wss.",
      },
      {
        kind: "question",
        id: "t-q3",
        tag: "Methods",
        prompt: "You type an https URL and press Enter. What usually happens?",
        choices: ["A POST", "A GET for the page", "A WebSocket upgrade", "A SYN-ACK to the URL"],
        correct: 1,
        explain: "Usually a GET to fetch the page. But the same https tunnel can also carry POST, PUT, or DELETE — https doesn't pick the method.",
      },
      {
        kind: "question",
        id: "t-q4",
        tag: "Order",
        prompt: "For wss, what is established first?",
        choices: [
          "WebSocket messages, then TLS",
          "TLS tunnel, then the HTTP upgrade inside it",
          "REST endpoints",
          "The heartbeat",
        ],
        correct: 1,
        explain: "Tunnel first, handshake inside it, messages after. Same order as https: secure the pipe, then talk.",
      },
      {
        kind: "question",
        id: "t-q5",
        tag: "True or false",
        prompt: "True or false: SSE cannot run over HTTPS, only plain HTTP.",
        choices: ["True", "False"],
        correct: 1,
        explain: "False. SSE is an HTTP stream, so over https it runs inside TLS like any other request. In practice it should.",
      },
      {
        kind: "match",
        id: "t-m1",
        pairs: [
          { id: "t-m1a", term: "HTTPS", definition: "HTTP inside a TLS-encrypted tunnel" },
          { id: "t-m1b", term: "WSS", definition: "WebSocket Secure — the encrypted version of ws" },
          { id: "t-m1c", term: "https URL typed", definition: "Usually a GET for the page" },
          { id: "t-m1d", term: "Same tunnel", definition: "Can also carry POST, PUT, or DELETE" },
          { id: "t-m1e", term: "wss order", definition: "TLS tunnel first, then the HTTP upgrade inside it" },
        ],
      },
    ],
  },
  {
    id: "tcp-underneath",
    unit: "Unit 5 · Underneath",
    title: "TCP: SYN, SYN-ACK, ACK",
    subtitle: "The road everything else rides on.",
    recap: [
      "TCP three-way handshake: SYN → SYN-ACK → ACK. Three arrows, once per connection.",
      "SYN/ACK are momentary messages; the connection they open is what lives.",
      "Three REST calls on one kept-alive connection: 3 handshake arrows + 6 request/response arrows.",
      "A silent drop is found by timeout — and TCP timeouts can be slow and variable.",
    ],
    steps: [
      {
        kind: "teach",
        id: "c-teach-1",
        title: "The three-way handshake",
        body: "Before HTTP, TLS, or WebSocket, TCP opens the pipe: client sends SYN, server replies SYN-ACK, client answers ACK. Then TLS builds the tunnel, then your layer-7 conversation happens inside.",
        diagram: "Client ──SYN──────▶ Server\nClient ◀─SYN-ACK── Server\nClient ──ACK──────▶ Server\n   …then TLS, then HTTP/WebSocket",
      },
      {
        kind: "teach",
        id: "c-teach-2",
        title: "What lives, what dies",
        body: "SYN and ACK don't live — they're gone in milliseconds. The TCP connection lives as long as both sides keep it open: seconds for a quick call, minutes or hours for a stream. It dies on close, or on timeout when the other side silently vanishes.",
        diagram: "SYN/ACK: momentary\nConnection: lives until\nclose or timeout",
      },
      {
        kind: "question",
        id: "c-q1",
        tag: "Handshake",
        prompt: "What is the correct TCP handshake order?",
        choices: ["ACK → SYN → SYN-ACK", "SYN → SYN-ACK → ACK", "SYN → ACK → SYN-ACK", "GET → SYN → ACK"],
        correct: 1,
        explain: "SYN from the client, SYN-ACK back from the server, ACK from the client. Three arrows build the road.",
      },
      {
        kind: "question",
        id: "c-q2",
        tag: "Counting arrows",
        prompt: "Three REST calls reuse one kept-alive connection. How many TCP handshake arrows total?",
        choices: ["9", "6", "3", "0"],
        correct: 2,
        explain: "The handshake happens once: 3 arrows. Then each call adds its request/response pair — 6 more arrows riding on top.",
      },
      {
        kind: "question",
        id: "c-q3",
        tag: "Lifetime",
        prompt: "How long do SYN and ACK themselves live?",
        choices: [
          "As long as the connection",
          "They're momentary — the connection is what lives",
          "Exactly 60 seconds",
          "Until the heartbeat stops",
        ],
        correct: 1,
        explain: "They're opening messages, gone immediately. What persists is the connection state they created.",
      },
      {
        kind: "question",
        id: "c-q4",
        tag: "Order of layers",
        prompt: "What order do things get built for an https request?",
        choices: [
          "HTTP → TLS → TCP",
          "TLS → TCP → HTTP",
          "TCP → TLS → HTTP",
          "HTTP → TCP → TLS",
        ],
        correct: 2,
        explain: "TCP road first, TLS tunnel inside it, HTTP conversation inside that. WebSocket swaps the last step after its upgrade.",
      },
      {
        kind: "question",
        id: "c-q5",
        tag: "Disconnects",
        prompt: "A laptop's network silently drops mid-SSE-stream. How does the server find out?",
        choices: [
          "The client sends a goodbye",
          "TCP eventually times out / errors, and the socket closes",
          "The heartbeat pong stops",
          "It never finds out",
        ],
        correct: 1,
        explain: "No goodbye is possible — the network is gone. The OS notices unacknowledged data, the socket errors or times out, and server code gets a close. That can take a while; timeouts vary.",
      },
      {
        kind: "match",
        id: "c-m1",
        pairs: [
          { id: "c-m1a", term: "SYN", definition: "Sent by the client to open the pipe" },
          { id: "c-m1b", term: "SYN-ACK", definition: "The server's reply to SYN" },
          { id: "c-m1c", term: "ACK", definition: "The client's final handshake arrow" },
          { id: "c-m1d", term: "SYN and ACK", definition: "Momentary — gone in milliseconds" },
          { id: "c-m1e", term: "Silent drop", definition: "Found by timeout — which can be slow and variable" },
        ],
      },
    ],
  },
  {
    id: "layers-and-heartbeat",
    unit: "Unit 6 · The map",
    title: "Layers 4–7 & heartbeat",
    subtitle: "Where everything lives, and keeping the bridge honest.",
    recap: [
      "Layer 4 Transport: TCP/UDP. Layer 5 Session. Layer 6 Presentation. Layer 7 Application: HTTP, REST, GraphQL, RPC, WebSocket, SSE.",
      "TLS is usually mapped to layers 5–6; in practice it sits between TCP and HTTP.",
      "HTTP is the foundation/doorman: REST and GraphQL ride it, SSE is a GET that stays open, WebSocket borrows it for the upgrade.",
      "Heartbeat ping/pong detects a silently dead WebSocket in seconds instead of waiting on TCP timeout.",
    ],
    steps: [
      {
        kind: "teach",
        id: "l-teach-1",
        title: "The layer map",
        body: "Layer 4 (Transport) moves bytes reliably: TCP and UDP live here. Layer 5 is Session, layer 6 is Presentation (encoding/format), layer 7 is Application — where HTTP, REST, GraphQL, RPC, WebSocket, and SSE all live. TLS doesn't fit OSI perfectly; it's commonly placed at layers 5–6, and in practice it sits between TCP and HTTP.",
        diagram: "7 Application   HTTP · REST · GraphQL\n                WebSocket · SSE · RPC\n6 Presentation  encoding / format\n5 Session       (TLS ≈ 5–6)\n4 Transport     TCP · UDP",
      },
      {
        kind: "teach",
        id: "l-teach-2",
        title: "Siblings, with a doorman",
        body: "Layer-7 protocols are siblings, but HTTP is the foundation most of them stand on. REST and GraphQL are carried by HTTP. SSE is an HTTP GET whose response never ends. WebSocket borrows HTTP once for the upgrade, then leaves it behind.",
        diagram: "REST ──────▶ over HTTP\nGraphQL ───▶ over HTTP\nSSE ───────▶ HTTP GET, stays open\nWebSocket ─▶ HTTP upgrade, then frames",
      },
      {
        kind: "teach",
        id: "l-teach-3",
        title: "Heartbeat: ping / pong",
        body: "Networks go quiet without a goodbye — sleep, router drops, dead NAT mappings. WebSocket ping frames (answered automatically with pong) check the bridge is really there. No pong → treat it as dead, clean up memory, reconnect. SSE servers often send comment lines (\": keep-alive\") for a similar reason: keep proxies from killing an idle stream and notice dead clients sooner.",
        diagram: "Server ──ping──▶ Client\nServer ◀──pong── Client\n(no pong = dead bridge)",
      },
      {
        kind: "question",
        id: "l-q1",
        tag: "Match the layer",
        prompt: "TCP and UDP live at which layer?",
        choices: ["Layer 7 · Application", "Layer 6 · Presentation", "Layer 5 · Session", "Layer 4 · Transport"],
        correct: 3,
        explain: "Layer 4, Transport — where SYN/SYN-ACK/ACK happen.",
      },
      {
        kind: "question",
        id: "l-q2",
        tag: "Match the layer",
        prompt: "HTTP, REST, GraphQL, WebSocket, and SSE live at which layer?",
        choices: ["Layer 4", "Layer 5", "Layer 6", "Layer 7 · Application"],
        correct: 3,
        explain: "All layer 7 — they're about the meaning of the data, and they rely on the layers below to move and secure it.",
      },
      {
        kind: "question",
        id: "l-q3",
        tag: "Match the layer",
        prompt: "What is layer 6 called?",
        choices: ["Session", "Presentation", "Transport", "Application"],
        correct: 1,
        explain: "Layer 6 is Presentation — data format and encoding. Layer 5 is Session.",
      },
      {
        kind: "question",
        id: "l-q4",
        tag: "TLS placement",
        prompt: "Where does TLS sit in practice?",
        choices: [
          "Below TCP",
          "Between TCP and HTTP (often mapped to OSI layers 5–6)",
          "Inside the REST endpoint",
          "At layer 7, replacing HTTP",
        ],
        correct: 1,
        explain: "OSI mapping is fuzzy for TLS — commonly layers 5–6. The practical picture: TCP road, TLS tunnel, HTTP inside.",
      },
      {
        kind: "question",
        id: "l-q5",
        tag: "SSE steps",
        prompt: "What are the steps of an SSE connection?",
        choices: [
          "Upgrade handshake, then frames both ways",
          "HTTPS GET → server keeps response open → pushes text events",
          "SYN → SYN-ACK → ACK, then done",
          "POST every second",
        ],
        correct: 1,
        explain: "One GET asking for a stream (Accept: text/event-stream), a response that stays open, and text events pushed down it. EventSource fires a message event per update.",
      },
      {
        kind: "question",
        id: "l-q6",
        tag: "Heartbeat",
        prompt: "Why add ping/pong heartbeat to a WebSocket if TCP already times out?",
        choices: [
          "TCP timeout is instant",
          "Heartbeat detects a silently dead connection in seconds and frees memory sooner",
          "Ping encrypts the messages",
          "Browsers require it",
        ],
        correct: 1,
        explain: "TCP timeout eventually works but can take minutes and varies. Heartbeat gives you a fast, predictable dead-client check.",
      },
      {
        kind: "question",
        id: "l-q7",
        tag: "Boss question",
        prompt: "Dashboard gets live updates; users also send chat messages in real time. Best design?",
        choices: [
          "SSE for everything",
          "WebSocket for chat; SSE (or the same socket) for dashboard pushes",
          "REST polling for both",
          "GraphQL for both, no sockets",
        ],
        correct: 1,
        explain: "Match direction to tool: one-way push fits SSE, two-way chat needs WebSocket. Using both side by side is normal.",
      },
      {
        kind: "match",
        id: "l-m1",
        pairs: [
          { id: "l-m1a", term: "Layer 4 · Transport", definition: "TCP and UDP live here" },
          { id: "l-m1b", term: "Layer 6 · Presentation", definition: "Encoding / format" },
          { id: "l-m1c", term: "Layer 7 · Application", definition: "HTTP, REST, GraphQL, WebSocket, SSE" },
          { id: "l-m1d", term: "TLS", definition: "Usually mapped to layers 5–6; in practice between TCP and HTTP" },
          { id: "l-m1e", term: "Heartbeat", definition: "Ping/pong detects a silently dead WebSocket in seconds" },
        ],
      },
    ],
  },

  {
    id: "protocol-vs-style-grpc",
    unit: "Unit 7 · Protocols & gRPC",
    title: "Protocol vs style, and why gRPC is small",
    subtitle: "HTTP moves it. REST is an agreement. Protobuf skips the labels.",
    recap: [
      "HTTP, WebSocket, gRPC = protocols. REST, GraphQL = styles on HTTP.",
      "Protobuf sends field numbers (box 1, 2, 3), not field names — request and response both shrink.",
      "Unary is gRPC's default; streaming patterns are chosen in the .proto.",
    ],
    steps: [
      {
        kind: "teach",
        id: "g-teach-1",
        title: "Three buckets",
        body: "Protocols (HTTP, WebSocket, gRPC) define exact message rules. Styles (REST, GraphQL) are agreements for using HTTP — REST is not a protocol. Patterns (SSE, gRPC streaming) are ways of using a protocol.",
        diagram: "Protocol: HTTP · WebSocket · gRPC\nStyle: REST · GraphQL\nPattern: SSE · streaming",
      },
      {
        kind: "teach",
        id: "g-teach-2",
        title: "The shared form",
        body: "Order calls Inventory.reserve(orderId=o1, productId=p7, quantity=2). JSON repeats the labels every call (~48 bytes). Protobuf sends box numbers from the shared .proto schema: 10 bytes. The response shrinks the same way.",
        diagram: "JSON: {\"orderId\":\"o1\",...} ~48B\ngRPC: 0A 02 6F 31 12 02 70 37 18 02 = 10B",
      },
      {
        kind: "question",
        id: "g-q1",
        tag: "Protocol or style",
        prompt: "Which one is NOT a protocol?",
        choices: ["HTTP", "WebSocket", "REST", "gRPC"],
        correct: 2,
        explain: "REST is a design style for using HTTP (URLs = resources, methods = verbs). HTTP, WebSocket, and gRPC have specs defining exact message rules.",
      },
      {
        kind: "question",
        id: "g-q2",
        tag: "Protobuf",
        prompt: "Why is the protobuf request only 10 bytes vs ~48 for JSON?",
        choices: [
          "It zips/compresses the JSON",
          "It sends field numbers instead of field names",
          "It drops the quantity value",
          "It uses a shorter URL",
        ],
        correct: 1,
        explain: "Both sides share the .proto form, so box 1/2/3 replace the words orderId/productId/quantity. No compression — the labels are simply never sent.",
      },
      {
        kind: "question",
        id: "g-q3",
        tag: "HTTP/2 frames",
        prompt: "What is a binary frame in HTTP/2?",
        choices: [
          "A screenshot of the request",
          "A zip file containing the JSON",
          "A small sealed envelope of raw bytes; many share one connection",
          "A readable text header",
        ],
        correct: 2,
        explain: "HTTP/2 breaks messages into small binary frames that interleave on one connection, with compressed headers. HTTP/1.1 sends readable text, one turn at a time.",
      },
      {
        kind: "question",
        id: "g-q4",
        tag: "Streaming default",
        prompt: "What is gRPC's default call pattern?",
        choices: [
          "Bidirectional streaming",
          "Server streaming",
          "Client streaming",
          "Unary: one request, one response",
        ],
        correct: 3,
        explain: "Unary is the default, like a function call. Streaming patterns are opt-in, chosen when you design the .proto.",
      },
      {
        kind: "question",
        id: "g-q5",
        tag: "Headers & auth",
        prompt: "Where does the auth token go in a gRPC call?",
        choices: [
          "Nowhere — gRPC has no headers",
          "In compact metadata header frames, like REST headers but binary",
          "Inside the quantity field",
          "In the .proto file name",
        ],
        correct: 1,
        explain: "Both have headers. REST uses text headers; gRPC metadata rides in compressed HTTP/2 header frames while the body stays tiny protobuf.",
      },
      {
        kind: "question",
        id: "g-q6",
        tag: "Schema sharing",
        prompt: "How do Order and Inventory agree on box 1 = orderId?",
        choices: [
          "They negotiate at every launch",
          "The client guesses from the values",
          "One shared .proto file; code is generated from it at build time",
          "The load balancer translates",
        ],
        correct: 2,
        explain: "The .proto lives in a shared repo; codegen builds Order's client stub and Inventory's server skeleton. Field numbers are never reused for a new meaning.",
      },
      {
        kind: "question",
        id: "g-q7",
        tag: "Three actions",
        prompt: "Reserve, then buy, then cancel. How does gRPC differ from REST here?",
        choices: [
          "REST needs 3 round trips; gRPC can do 3 tiny unary calls or one bidirectional stream",
          "gRPC needs no responses at all",
          "REST sends one stream by default",
          "They are identical on the wire",
        ],
        correct: 0,
        explain: "REST = 3 request/response trips with text headers + JSON names. gRPC unary calls are tiny, or one stream carries all three actions as small frames.",
      },
      {
        kind: "match",
        id: "g-m1",
        pairs: [
          { id: "g-m1a", term: "REST", definition: "Style for using HTTP, not a protocol" },
          { id: "g-m1b", term: "Protobuf", definition: "Field numbers from a shared .proto schema" },
          { id: "g-m1c", term: "Binary frame", definition: "Small envelope of raw bytes on one HTTP/2 connection" },
          { id: "g-m1d", term: "Unary", definition: "gRPC default: one request, one response" },
          { id: "g-m1e", term: "gRPC metadata", definition: "Auth token in compact header frames" },
        ],
      },
    ],
  },
];

// ── Task 7 content: interleaved confusables, scenario-transfer, free recall ──

// Mixed confusables round (Memory science §3): scenario → pick protocol from
// SSE / WebSocket / REST / GraphQL. Reachable from the path as "Mixed review"
// and also folded into the review queue. Facts agree with the baseline.
export const confusableScenarios: ConfusableStep[] = [
  {
    kind: "confusable",
    id: "x-c1",
    tag: "Confusables",
    scenario: "A live dashboard that only needs to RECEIVE numbers pushed from the backend.",
    choices: ["REST", "GraphQL", "SSE", "WebSocket"],
    correct: 2,
    explain: "One-way server push is exactly SSE's job: an HTTP GET whose response stays open. REST/GraphQL are request/response; WebSocket's two-way power is unused here.",
  },
  {
    kind: "confusable",
    id: "x-c2",
    tag: "Confusables",
    scenario: "A chat app where the client sends messages and the server replies in real time, both directions.",
    choices: ["SSE", "WebSocket", "REST", "GraphQL"],
    correct: 1,
    explain: "Two-way, either side sends at any time → WebSocket. SSE is one-way; REST/GraphQL are request/response.",
  },
  {
    kind: "confusable",
    id: "x-c3",
    tag: "Confusables",
    scenario: "A ShotCoach-style camera coach that receives video frames and sends guidance back, continuously.",
    choices: ["REST", "SSE", "GraphQL", "WebSocket"],
    correct: 3,
    explain: "Both sides send whenever they need to — that back-and-forth is WebSocket. SSE can only push one way.",
  },
  {
    kind: "confusable",
    id: "x-c4",
    tag: "Confusables",
    scenario: "A client that asks the server for exactly the fields it needs — name and price, no more — over one HTTP call.",
    choices: ["GraphQL", "REST", "SSE", "WebSocket"],
    correct: 0,
    explain: "GraphQL lets the client ask for the exact fields it wants over HTTP. REST returns a fixed shape; SSE/WebSocket are push channels.",
  },
  {
    kind: "confusable",
    id: "x-c5",
    tag: "Confusables",
    scenario: "A stock ticker that streams price updates down to many browsers, one way, no replies needed.",
    choices: ["WebSocket", "REST", "SSE", "GraphQL"],
    correct: 2,
    explain: "Server → client push, one way → SSE. WebSocket would work but its two-way cost is wasted; REST/GraphQL need a request each time.",
  },
  {
    kind: "confusable",
    id: "x-c6",
    tag: "Confusables",
    scenario: "A simple 'fetch this user's profile once and return it' call.",
    choices: ["SSE", "WebSocket", "REST", "GraphQL subscriptions"],
    correct: 2,
    explain: "One request, one response → plain REST request/response over HTTP. No stream or socket needed.",
  },
];

// Scenario-transfer questions (Memory science §6): concrete case, choose
// protocol AND justify. Feedback is explanatory by design.
export const scenarioQuestions: ScenarioStep[] = [
  {
    kind: "scenario",
    id: "x-s1",
    tag: "Scenario",
    prompt: "Live ops dashboard: server pushes metric updates, browsers only listen. Pick the protocol and why.",
    choices: [
      "SSE — one-way server push over an open HTTP stream",
      "WebSocket — because it can do two ways",
      "REST — poll every second",
      "GraphQL — query the metrics",
    ],
    correct: 0,
    explain: "Only one direction is needed, so SSE's one-way push fits and stays light on HTTP. WebSocket's two-way is unused cost; polling wastes requests.",
  },
  {
    kind: "scenario",
    id: "x-s2",
    tag: "Scenario",
    prompt: "Real-time collaborative editor: many clients send edits and receive others' edits. Pick the protocol and why.",
    choices: ["SSE", "REST", "WebSocket — two-way, either side sends any time", "GraphQL"],
    correct: 2,
    explain: "Both directions carry messages constantly → WebSocket. SSE is one-way; REST/GraphQL are request/response.",
  },
  {
    kind: "scenario",
    id: "x-s3",
    tag: "Scenario",
    prompt: "Mobile app needs a user's exact set of fields (name, avatar) with no extra payload. Pick the protocol and why.",
    choices: ["GraphQL — client asks for the exact fields over HTTP", "SSE", "WebSocket", "REST with a fixed shape"],
    correct: 0,
    explain: "GraphQL's client-asked-exact-fields is the match. REST returns a fixed shape; SSE/WebSocket are push channels, not field selection.",
  },

];

// Free-recall-before-reveal cards (Memory science §2): recall first, then
// reveal. Self-graded "I got it" / "I missed it". Wired into spaced scheduling.
export const recallCards: RecallStep[] = [
  {
    kind: "recall",
    id: "x-r1",
    tag: "Recall",
    prompt: "In your own words: what makes SSE different from WebSocket?",
    answer: "SSE is one-way — the server pushes down an open HTTP stream and the client only listens. WebSocket is two-way — either side can send at any time on one persistent connection.",
    explain: "Direction is the whole difference: SSE = server→client only; WebSocket = both directions, any time.",
  },
  {
    kind: "recall",
    id: "x-r2",
    tag: "Recall",
    prompt: "Recall: how does a WebSocket connection start?",
    answer: "With an HTTP upgrade request (a key in the header); the server replies 101 Switching Protocols, and only then does WebSocket exist.",
    explain: "HTTP is the doorman: one upgrade handshake, then the two-way bridge.",
  },
  {
    kind: "recall",
    id: "x-r3",
    tag: "Recall",
    prompt: "Recall: what does REST mean, in one sentence?",
    answer: "REST is request/response over HTTP — the client makes a request and the server answers, one shot.",
    explain: "Request/response, one per call. No persistent stream.",
  },
];

export const storageKey = "coding-interview-visualized:networking-study:v1";
