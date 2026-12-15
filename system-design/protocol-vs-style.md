# Protocol vs Style vs Pattern (System Design Notes, Dec 14 2026)

The confusion: people overload the word "protocol." Separate three buckets.

## Bucket 1 — Protocols (a spec defines exact message format/rules)

- **HTTP** — Layer 7 protocol. Request/response, headers, status codes, methods.
  Analogy: the postal service — envelopes, addresses, stamps, send a letter, get one back.
- **WebSocket** — Layer 7 protocol. Starts with an HTTP handshake, then upgrades to a
  persistent two-way connection with its own message framing. After the handshake,
  HTTP steps aside; WebSocket itself moves the messages (open walkie-talkie channel).
- **gRPC** — Protocol/framework over HTTP/2. Spec defines binary framing, call structure,
  and the `.proto` contract. Payload is Protocol Buffers (compact field numbers,
  not repeated field names).

## Bucket 2 — Styles / conventions (agreements for using a protocol; no wire spec of their own)

- **REST** — NOT a protocol. A design style for using HTTP: URLs = resources (nouns),
  methods = verbs (GET/POST/PUT/DELETE), JSON bodies by convention.
  Analogy: agreeing what to write inside the postal letters and where to address them.
- **GraphQL** — NOT a protocol. A query-language convention, usually carried over HTTP:
  client asks for exactly the fields it wants in one query instead of fixed endpoints/shapes.
- **SOAP** — XML envelope convention over HTTP (older enterprise style).
- **Plain JSON over HTTP** — just an agreed format, no protocol.

## Bucket 3 — Patterns / features (ways of using a protocol)

- **Server-Sent Events (SSE)** — one-way server→client streaming pattern over HTTP:
  server pushes text events down one long-lived response. Browser `EventSource` auto-reconnects.
- **gRPC call patterns** — unary (1 request → 1 response, like a function call),
  server streaming, client streaming, bidirectional streaming. Same protocol, different patterns.
- **Long polling** — client repeatedly asks "anything new?" over HTTP to fake push.

## Why RPC/gRPC can be more performant than REST/JSON (internal service-to-service)

Running example: Order Service → Inventory Service, reserve(orderId="o1", productId="p7", quantity=2)

- JSON repeats readable field names every call: `{"orderId":"o1","productId":"p7","quantity":2}` ≈ 48 bytes.
- Protobuf uses field numbers from the shared `.proto` schema: `0A 02 6F 31 12 02 70 37 18 02` = 10 bytes.
- Less network traffic, cheaper CPU parsing (read a number, jump to value vs scanning text labels),
  lower latency per hop, more calls per instance → possibly fewer instances at same traffic.
- Caveat: HTTP headers add fixed overhead to both, so total wire savings < payload ratio.
- gRPC still has headers (HTTP/2 binary header frames, compressed) — smaller than REST's text headers,
  carries metadata like content-type/trace ID.

## Choosing in practice

- Public/browser-facing API, caching, debuggability → REST over HTTP.
- Internal service-to-service, high volume, tight contracts, both sides yours → gRPC.
- Live server→browser updates, one-way → SSE. Two-way realtime → WebSocket.
- Flexible client-driven data shapes → GraphQL over HTTP.

One-liner: HTTP/WebSocket/gRPC are protocols (how messages move and are framed);
REST/GraphQL are styles (what the messages mean); SSE/streaming are patterns (how the conversation flows).

## RPC vs gRPC
- **RPC (Remote Procedure Call)** — a concept/pattern: call a function on another machine as if it were local. It does not specify wire format, transport, or schema.
- **gRPC** — one concrete implementation/protocol of RPC: HTTP/2 transport, Protocol Buffers schema (.proto), defined framing, unary + streaming patterns.
- Analogy: RPC is the idea "phone call"; gRPC is a specific phone system with defined handsets, numbers, and call rules. Other RPC implementations exist (e.g. JSON-RPC, XML-RPC, Thrift).

## Session 2 (Dec 14 evening): payload, frames, streaming

Running example: Order → Inventory, reserve(orderId="o1", productId="p7", quantity=2).

- **Both directions shrink.** Request AND response are smaller in gRPC: values packed by
  field number instead of repeated JSON field names, both ways.
- **HTTP/1.1 vs HTTP/2.** HTTP/1.1 = readable text headers + text body, one request/response
  at a time per connection (many requests = many turns). HTTP/2 = binary frames on one
  connection, many messages interleaved, headers compressed.
- **Binary frame** = a small sealed envelope of raw bytes. Not compression/zip: the saving
  comes from NOT sending field-name words at all, because both sides share the schema.
  REST/JSON data you can read ("orderId": "o1"); gRPC data is numbers (box 1 = "o1").
- **Headers/auth exist in both.** REST: text headers (Authorization etc.) + JSON body.
  gRPC: metadata in compact HTTP/2 header frames (auth token rides there) + tiny protobuf body.
- **Schema shared at build time.** One `.proto` file in a shared repo; codegen produces
  Order's client stub and Inventory's server skeleton. No negotiation at launch.
  Field numbers are forever: never reuse a number for a different meaning.
- **Streaming patterns, chosen in the .proto:** unary (default, 1 request → 1 response,
  like a function call), server streaming, client streaming, bidirectional streaming.
  Streaming is opt-in design, not default behavior.
- **Three actions example:** reserve → buy → cancel. REST = 3 round trips (6 arrows),
  each with text headers + JSON names. gRPC = 3 tiny unary calls, OR one bidirectional
  stream sending reserve/buy/cancel as small frames on one connection.
- **Single GET:** no streaming difference — one request, one response either way;
  gRPC's win there is only smaller bytes + cheaper parsing.
- **WebSocket similarity:** both keep a connection open, but WebSocket is its own
  two-way protocol (any message, any time); gRPC streaming follows call patterns
  (request/response shapes) over HTTP/2 with the protobuf contract.
