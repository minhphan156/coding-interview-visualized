// API Design study page — sections data
// Last audited vs Hello Interview: https://www.hellointerview.com/learn/system-design/core-concepts/api-design
//
// BLOCK PATTERN — each section is a stack of color-coded cards, each card
// answering ONE question. Standard block set (adapt labels per section):
//
//   tone="neutral"  → Architecture / Flow (boxes + arrows or prose)
//   tone="blue"     → Code (mono block, short lines for phone)
//   tone="orange"   → Real example (concrete Ticketmaster scenario)
//   tone="green"    → Why it matters (icon + bold-lead rows, one line each)
//   tone="red"      → ✗ Not good — bad pattern + why it breaks
//   tone="green"    → ✓ Good — fixed pattern (Bad/Good REQUIRED every section)
//   tone="yellow"   → Interview tip (pill with the exact sentence to say)
//   tone="default"  → Self-check / plain card
//
// To add a section: append one ApiDesignSection object with { id, number,
// title, subtitle, blocks[] }. Each block is { heading, tone, content }.
// Reload the page; the sticky nav and collapsible panel appear automatically.
// Do not reorder existing ids — the jump-nav and URL hashes use them.

import type { ReactNode } from "react";

// ─────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────

export type BlockTone =
  | "neutral"
  | "blue"
  | "orange"
  | "green"
  | "yellow"
  | "red"
  | "default";

export type ApiBlock = {
  heading: string;
  tone: BlockTone;
  content: ReactNode;
};

export type ApiDesignDiagram = {
  file: string;
  title: string;
  takeaway: string;
};

export type ApiDesignSection = {
  id: string;
  number: string;       // e.g. "01"
  title: string;        // shown in nav chip and panel header
  subtitle: string;     // one-line muted subtitle under the h2
  diagram?: ApiDesignDiagram;
  blocks: ApiBlock[];
};

// ─────────────────────────────────────────────────────────────
// Primitive building blocks (re-exported for page use)
// ─────────────────────────────────────────────────────────────

/** Mono code block — short lines for phone reading */
export function CodeBlock({ children }: { children: string }) {
  return (
    <pre
      className="mt-3 overflow-x-auto rounded-lg px-3 py-3 font-mono text-[13px] leading-6 whitespace-pre"
      style={{ background: "#2a2a2a", color: "#f0f0f0", overflowX: "auto", WebkitOverflowScrolling: "touch" }}
    >
      <code>{children}</code>
    </pre>
  );
}

/** Big-number stat row (orange numerals + description + optional pill tag) */
export function StatRow({
  stat,
  unit,
  label,
  tag,
  tagColor,
}: {
  stat: string;
  unit: string;
  label: ReactNode;
  tag?: string;
  tagColor?: "blue" | "red" | "green";
}) {
  const tagStyles: Record<string, string> = {
    blue:  "bg-[#0f1e2a] text-[#64a0e8] border border-[#64a0e8]/40",
    red:   "bg-[#2a1515] text-[#e57373] border border-[#e57373]/40",
    green: "bg-[#0f2a14] text-[#66bb6a] border border-[#66bb6a]/40",
  };
  return (
    <div className="flex items-start gap-3 py-2.5 border-b border-[#3a3a3a] last:border-0">
      <div className="min-w-[88px] leading-tight">
        <span className="text-[20px] font-black text-[#ffb74d]">{stat}</span>
        <span className="ml-1 text-[13px] font-semibold text-[#aaaaaa]">{unit}</span>
      </div>
      <div className="text-[15px] leading-snug">
        {label}
        {tag && tagColor && (
          <span className={`ml-2 inline-block rounded-full px-2 py-0.5 text-[12px] font-bold ${tagStyles[tagColor]}`}>
            {tag}
          </span>
        )}
      </div>
    </div>
  );
}

/** Why-it-matters row: icon + bold lead + one line */
export function WhyRow({ icon, lead, detail }: { icon: string; lead: string; detail: string }) {
  return (
    <div className="flex items-start gap-3 mb-3 last:mb-0">
      <span className="text-[22px] min-w-[32px] text-center leading-tight">{icon}</span>
      <p className="text-[15px] leading-snug">
        <strong className="font-semibold">{lead}</strong>
        {" — "}
        {detail}
      </p>
    </div>
  );
}

/** Interview-tip pill */
export function TipPill({ children }: { children: string }) {
  return (
    <div
      className="mt-3 inline-block rounded-full border px-3 py-1 text-[13px] font-bold"
      style={{
        background: "#2a2000",
        color: "#ffd54f",
        borderColor: "#ffd54f",
      }}
    >
      &ldquo;{children}&rdquo;
    </div>
  );
}

/** Collapsible self-check — summary min-height 44px for touch targets */
export function SelfCheck({
  question,
  answer,
}: {
  question: string;
  answer: ReactNode;
}) {
  return (
    <details className="mt-3 rounded-lg border border-[#3a3a3a] bg-[#1c1c1c] px-4 open:pb-4">
      <summary className="cursor-pointer text-[15px] font-semibold leading-snug select-none flex items-center min-h-[44px] py-2">
        🤔 Self-check: {question}
      </summary>
      <div className="mt-1 pb-2 text-[15px] leading-relaxed text-[#aaaaaa]">{answer}</div>
    </details>
  );
}

/** Arch flow: stacked boxes with down-arrows */
export function FlowBox({
  label,
  sublabel,
  color,
}: {
  label: ReactNode;
  sublabel?: string;
  color: "blue" | "orange" | "green" | "red" | "neutral";
}) {
  const styles: Record<string, string> = {
    blue:    "border-[#64a0e8] text-[#64a0e8] bg-[#0f1e2a]",
    orange:  "border-[#ffb74d] text-[#ffb74d] bg-[#2a1800]",
    green:   "border-[#66bb6a] text-[#66bb6a] bg-[#0f2a14]",
    red:     "border-[#e57373] text-[#e57373] bg-[#2a1515]",
    neutral: "border-[#3a3a3a] text-[#f0f0f0] bg-[#1c1c1c]",
  };
  return (
    <div className={`w-full min-w-0 rounded-lg border-2 px-2 py-2 text-center text-[14px] font-semibold leading-tight ${styles[color]}`}>
      {label}
      {sublabel && <div className="text-[11px] font-normal text-[#aaaaaa] mt-0.5">{sublabel}</div>}
    </div>
  );
}

export function FlowArrow({ label }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-0.5">
      <span className="text-[22px] text-[#777777] leading-none">↓</span>
      {label && <span className="text-[13px] text-[#aaaaaa]">{label}</span>}
    </div>
  );
}

/** Two-column fork (ok / blocked) — columns are min-0 so they can't overflow */
export function FlowFork({
  leftLabel,
  leftContent,
  rightLabel,
  rightContent,
}: {
  leftLabel: string;
  leftContent: ReactNode;
  rightLabel: string;
  rightContent: ReactNode;
}) {
  return (
    <div className="mt-1 flex gap-2 w-full min-w-0">
      <div className="flex min-w-0 flex-1 flex-col items-stretch gap-1">
        <span className="text-[12px] text-[#aaaaaa] text-center">{leftLabel}</span>
        <span className="text-[18px] text-[#777777] text-center">↓</span>
        <div className="min-w-0">{leftContent}</div>
      </div>
      <div className="flex min-w-0 flex-1 flex-col items-stretch gap-1">
        <span className="text-[12px] text-[#e57373] text-center">{rightLabel}</span>
        <span className="text-[18px] text-[#777777] text-center">↓</span>
        <div className="min-w-0">{rightContent}</div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// Section data
// ─────────────────────────────────────────────────────────────

export const apiDesignSections: ApiDesignSection[] = [

  // ── 00 · API Types ───────────────────────────────────────────
  {
    id: "api-types",
    number: "00",
    title: "API Types",
    subtitle: "Default REST — signal GraphQL for over/under-fetch, RPC for internal microservices",
    blocks: [
      {
        heading: "Which protocol to pick",
        tone: "neutral",
        content: (
          <div className="flex flex-col gap-0">
            <FlowBox label="Interviewer mentions flexible fetching / over-fetching?" color="blue" />
            <FlowFork
              leftLabel="Yes → GraphQL"
              leftContent={<FlowBox label="Single /graphql endpoint, client picks fields" color="green" />}
              rightLabel="No → keep going"
              rightContent={<FlowBox label="Check: microservices / internal APIs?" color="neutral" />}
            />
            <FlowArrow label="internal high-perf?" />
            <FlowFork
              leftLabel="Yes → gRPC"
              leftContent={<FlowBox label="Binary Protobuf + HTTP/2, type-safe" color="green" />}
              rightLabel="Default"
              rightContent={<FlowBox label="REST — works for 90% of cases" color="orange" />}
            />
          </div>
        ),
      },
      {
        heading: "REST — default (HTTP verbs + JSON)",
        tone: "blue",
        content: (
          <>
            <p className="text-[14px] text-[#aaaaaa] mb-1">Public APIs, web, mobile. Well-understood tooling.</p>
            <CodeBlock>{`GET  /events/123          → 200 { name, date }
POST /events/123/bookings → 201 { booking_id }
DELETE /bookings/789      → 204`}</CodeBlock>
          </>
        ),
      },
      {
        heading: "GraphQL — when clients need different shapes",
        tone: "blue",
        content: (
          <>
            <p className="text-[14px] text-[#aaaaaa] mb-1">Mobile needs name + price. Dashboard needs everything. Same query.</p>
            <CodeBlock>{`POST /graphql
query {
  event(id: "123") {
    name           # mobile uses this
    venue { name } # dashboard uses this
    tickets { price, section }
  }
}`}</CodeBlock>
          </>
        ),
      },
      {
        heading: "RPC (gRPC) — for internal service calls",
        tone: "blue",
        content: (
          <>
            <p className="text-[14px] text-[#aaaaaa] mb-1">Action-oriented, binary Protobuf, HTTP/2. Faster than JSON.</p>
            <CodeBlock>{`// feels like a local function call
checkInventory(eventId, section, qty)
createBooking(eventId, userId, tickets)
chargePayment(bookingId, amount)`}</CodeBlock>
          </>
        ),
      },
      {
        heading: "Real-time: WebSocket / SSE (not traditional APIs)",
        tone: "orange",
        content: (
          <p className="text-[15px] leading-relaxed">
            Chat, live seat maps, notifications — these need persistent connections, not request-response. <strong>WebSocket</strong>: bidirectional, full-duplex (chat). <strong>SSE</strong>: server-to-client only, simpler (live scoreboard). Covered in the Real-time Updates pattern.
          </p>
        ),
      },
      {
        heading: "✗ Not good — wrong protocol choice",
        tone: "red",
        content: (
          <>
            <p className="text-[14px] text-[#e57373] font-semibold mb-1">❌ Using REST between internal services that call each other 10,000×/sec</p>
            <CodeBlock>{`// Booking → Payment (REST internal)
POST http://payment-service/payments
Content-Type: application/json
{
  "amount": 200,
  "currency": "USD",
  "booking_id": "789"
}
// JSON parsing overhead × 10k/sec = waste`}</CodeBlock>
            <p className="text-[14px] text-[#aaaaaa] mt-2">JSON text serialization + HTTP/1.1 connection overhead adds up at high RPC rates between services you control.</p>
          </>
        ),
      },
      {
        heading: "✓ Good — right protocol per layer",
        tone: "green",
        content: (
          <>
            <p className="text-[14px] text-[#66bb6a] font-semibold mb-1">✅ REST at the edge, gRPC inside</p>
            <CodeBlock>{`// Public edge: REST
POST /events/123/bookings   (user's phone)

// Internal: gRPC (binary, typed, fast)
checkInventory(eventId, qty)  → BookingSvc
chargePayment(bookingId)      → PaymentSvc`}</CodeBlock>
            <p className="text-[14px] text-[#aaaaaa] mt-2">External callers get predictable REST. Internal services get Protobuf speed + compile-time type safety.</p>
          </>
        ),
      },
      {
        heading: "Interview tip",
        tone: "yellow",
        content: (
          <>
            <p className="text-[15px]">Default to REST. Only switch if the interviewer signals a reason.</p>
            <TipPill>I&apos;ll use REST for the public API — default to it unless there&apos;s a specific signal for GraphQL or gRPC.</TipPill>
          </>
        ),
      },
    ],
  },

  // ── 01 · RPC vs REST ────────────────────────────────────────
  {
    id: "rpc-vs-rest",
    number: "01",
    title: "RPC vs REST",
    subtitle: "Name the thing (REST) or the action (RPC) — both live in the same system",
    diagram: {
      file: "03-rpc-grpc.html",
      title: "REST outside, gRPC inside",
      takeaway:
        "Phone talks REST to the booking service. Inside, booking talks gRPC to ticket and payment services.",
    },
    blocks: [
      {
        heading: "Architecture",
        tone: "neutral",
        content: (
          <div className="flex flex-col gap-0">
            <FlowBox label="📱💻 Phone / Client" color="blue" />
            <FlowArrow label="REST (public)" />
            <FlowBox label="📅 Booking Service" sublabel="first server" color="orange" />
            <div className="mt-1 flex gap-2 w-full min-w-0">
              <div className="flex min-w-0 flex-1 flex-col items-center gap-1">
                <FlowArrow label="gRPC" />
                <FlowBox label="🎟 Ticket / Inventory" color="green" />
              </div>
              <div className="flex min-w-0 flex-1 flex-col items-center gap-1">
                <FlowArrow label="gRPC" />
                <FlowBox label="💳 Payment" color="green" />
              </div>
            </div>
          </div>
        ),
      },
      {
        heading: "Code — REST (nouns) vs RPC (verbs)",
        tone: "blue",
        content: (
          <>
            <p className="text-[14px] text-[#aaaaaa] mb-1">REST names <strong className="text-[#f0f0f0]">things</strong> — the method is the verb:</p>
            <CodeBlock>{`GET  /events/123
POST /events/123/bookings
GET  /events/123/tickets`}</CodeBlock>
            <p className="text-[14px] text-[#aaaaaa] mt-3 mb-1">RPC names <strong className="text-[#f0f0f0]">actions</strong> — looks like a function call:</p>
            <CodeBlock>{`getEvent(eventId: "123")
createBooking(
  eventId: "123",
  userId: "456",
  tickets: [...]
)
getAvailableTickets(
  eventId: "123",
  section: "VIP"
)`}</CodeBlock>
          </>
        ),
      },
      {
        heading: "Real example — Ticketmaster",
        tone: "orange",
        content: (
          <p className="text-[15px] leading-relaxed">
            Your phone opens an event page — <code className="font-mono text-[13px] bg-[#2a2a2a] px-1 rounded">GET /events/123</code> (REST). You tap Buy — <code className="font-mono text-[13px] bg-[#2a2a2a] px-1 rounded">POST /bookings</code> (REST). Inside the data center, Booking calls Ticket Inventory and Payment over gRPC because those calls are internal, high-frequency, and need typed contracts.
          </p>
        ),
      },
      {
        heading: "Why it matters",
        tone: "green",
        content: (
          <>
            <WhyRow icon="🌍" lead="REST for public APIs" detail="browsers, apps, third-party devs all speak HTTP verbs and URLs" />
            <WhyRow icon="⚡" lead="gRPC inside the data center" detail="binary Protobuf is smaller and faster than JSON on the wire" />
            <WhyRow icon="🔒" lead="Protobuf catches many mismatches at build time" detail="a .proto schema mismatch in generated code fails to compile; field-number and version-skew issues are caught at runtime" />
          </>
        ),
      },
      {
        heading: "✗ Not good — exposing gRPC publicly",
        tone: "red",
        content: (
          <>
            <p className="text-[14px] text-[#e57373] font-semibold mb-1">❌ Using gRPC as the public mobile API</p>
            <CodeBlock>{`// Mobile app calls gRPC directly
stub.createBooking(
  BookingRequest { eventId: "123", ... }
)
// Needs generated client code
// Browsers can't speak raw gRPC
//   (need grpc-web proxy to translate)
// Third-party devs can't integrate easily`}</CodeBlock>
            <p className="text-[14px] text-[#aaaaaa] mt-2">External clients can&apos;t easily generate protobuf stubs. Browsers require a grpc-web proxy to translate HTTP/1.1 → HTTP/2 frames — raw gRPC from a browser is not supported.</p>
          </>
        ),
      },
      {
        heading: "✓ Good — REST at the edge, gRPC inside",
        tone: "green",
        content: (
          <>
            <p className="text-[14px] text-[#66bb6a] font-semibold mb-1">✅ REST for the public, gRPC for internal hops</p>
            <CodeBlock>{`// Phone → REST (everyone speaks this)
POST /events/123/bookings

// BookingSvc → InventorySvc (internal)
checkInventory(eventId, qty)  // gRPC
// BookingSvc → PaymentSvc (internal)
chargeCard(bookingId, amount) // gRPC`}</CodeBlock>
            <p className="text-[14px] text-[#aaaaaa] mt-2">Public API stays stable and tool-friendly. Internal hops get binary speed + typed contracts.</p>
          </>
        ),
      },
      {
        heading: "Interview tip",
        tone: "yellow",
        content: (
          <>
            <p className="text-[15px]">Mention both protocols — interviewers want to see you know the split.</p>
            <TipPill>REST for the public API, gRPC for internal service-to-service communication.</TipPill>
          </>
        ),
      },
      {
        heading: "Self-check",
        tone: "default",
        content: (
          <SelfCheck
            question="Why gRPC inside but not outside?"
            answer="gRPC uses Protobuf (binary, schema-required) — fast but needs code generation. External callers (phones, browsers, third parties) can't generate that code easily; they already speak HTTP + JSON. So REST at the edge, gRPC inside."
          />
        ),
      },
    ],
  },

  // ── 02 · The .proto contract ─────────────────────────────────
  {
    id: "proto-contract",
    number: "02",
    title: "The .proto contract",
    subtitle: "Both sides agree on a schema before either one deploys",
    blocks: [
      {
        heading: "Architecture",
        tone: "neutral",
        content: (
          <div className="flex flex-col gap-0">
            <FlowBox label="📄 booking.proto (shared schema)" color="neutral" />
            <div className="mt-1 flex gap-2 w-full min-w-0">
              <div className="flex min-w-0 flex-1 flex-col items-center gap-1">
                <FlowArrow label="generates" />
                <FlowBox label="Booking Service (client stub)" color="blue" />
              </div>
              <div className="flex min-w-0 flex-1 flex-col items-center gap-1">
                <FlowArrow label="generates" />
                <FlowBox label="Ticket Service (server)" color="green" />
              </div>
            </div>
            <FlowArrow label="type-safe gRPC call" />
            <FlowBox label="Mismatch → build fails (not runtime)" color="red" />
          </div>
        ),
      },
      {
        heading: "Code — .proto definition",
        tone: "blue",
        content: (
          <CodeBlock>{`service TicketService {
  rpc GetEvent(EventRequest)
    returns (EventResponse);
  rpc CreateBooking(BookingRequest)
    returns (BookingResponse);
}

message EventRequest {
  string event_id = 1;
}
message BookingRequest {
  string event_id = 1;
  string user_id  = 2;
  int32  tickets  = 3;
}`}</CodeBlock>
        ),
      },
      {
        heading: "Real example — Ticketmaster",
        tone: "orange",
        content: (
          <p className="text-[15px] leading-relaxed">
            The Booking service team and the Ticket Inventory team share <code className="font-mono text-[13px] bg-[#2a2a2a] px-1 rounded">ticket.proto</code> in a shared repo. When Booking changes a field name, the generated stub no longer matches — the build fails before any code ships. No silent runtime mismatches.
          </p>
        ),
      },
      {
        heading: "Why it matters",
        tone: "green",
        content: (
          <>
            <WhyRow icon="🏗" lead="Contract-first" detail="both teams build in parallel to the same spec" />
            <WhyRow icon="⚡" lead="Binary is smaller" detail="Protobuf skips field names on the wire; JSON repeats them every request" />
            <WhyRow icon="🛡" lead="Build-time safety (with limits)" detail="generated client/server code catches type mismatches at compile time; field numbers and version skew between independently deployed services are runtime concerns" />
          </>
        ),
      },
      {
        heading: "✗ Not good — JSON without a schema",
        tone: "red",
        content: (
          <>
            <p className="text-[14px] text-[#e57373] font-semibold mb-1">❌ Informal REST agreement between internal services</p>
            <CodeBlock>{`// Booking team documents in a Notion page:
// "event_id is a string"
// Payment team reads: "oh it's a number"
// Runtime: payment crashes parsing "evt_123"
// No build failure — discovered in prod`}</CodeBlock>
            <p className="text-[14px] text-[#aaaaaa] mt-2">Without a formal schema, type mismatches surface as runtime failures, not CI failures.</p>
          </>
        ),
      },
      {
        heading: "✓ Good — .proto as the contract",
        tone: "green",
        content: (
          <>
            <p className="text-[14px] text-[#66bb6a] font-semibold mb-1">✅ Both teams generate code from the same .proto</p>
            <CodeBlock>{`message BookingRequest {
  string event_id = 1; // "evt_123"
  int32  tickets  = 2;
}
// Change event_id to int32 →
// booking_stub.go fails to compile
// catch it in CI, not production`}</CodeBlock>
            <p className="text-[14px] text-[#aaaaaa] mt-2">Schema mismatch = build failure. Both teams see the same field types, enforced automatically.</p>
          </>
        ),
      },
      {
        heading: "Interview tip",
        tone: "yellow",
        content: (
          <>
            <p className="text-[15px]">Bring up .proto when asked about internal communication reliability.</p>
            <TipPill>The .proto file is the contract — generated code catches many mismatches at build time; field-number and version-skew issues surface at runtime between independently deployed services.</TipPill>
          </>
        ),
      },
      {
        heading: "Self-check",
        tone: "default",
        content: (
          <SelfCheck
            question="Does a .proto mismatch always fail at build time?"
            answer="Not always. Generated client and server code that disagrees on field types won't compile — that's caught early. But if two services are deployed at different versions and a field number clashes, the mismatch is a runtime concern, not a compile error."
          />
        ),
      },
    ],
  },

  // ── 03 · HTTP/2 multiplexing ─────────────────────────────────
  {
    id: "http2-multiplexing",
    number: "03",
    title: "HTTP/2 multiplexing",
    subtitle: "One connection, many concurrent streams — no stream-level head-of-line blocking",
    blocks: [
      {
        heading: "Architecture",
        tone: "neutral",
        content: (
          <div className="flex flex-col gap-0">
            <FlowBox label="Client" color="blue" />
            <div className="mt-1 flex gap-2 w-full min-w-0">
              <div className="flex min-w-0 flex-1 flex-col items-center gap-1">
                <span className="text-[13px] text-[#aaaaaa]">HTTP/1.1</span>
                <FlowArrow />
                <FlowBox label="Stream 1 ⏳" sublabel="Stream 2 waits" color="red" />
              </div>
              <div className="flex min-w-0 flex-1 flex-col items-center gap-1">
                <span className="text-[13px] text-[#aaaaaa]">HTTP/2</span>
                <FlowArrow />
                <FlowBox label="Stream 1 + 2 🔀" sublabel="concurrent, one connection" color="green" />
              </div>
            </div>
          </div>
        ),
      },
      {
        heading: "Code — comparison",
        tone: "blue",
        content: (
          <CodeBlock>{`// HTTP/1.1 — requests queue on a connection
GET /booking/789   → waits for previous
GET /events/nearby → waits behind that

// HTTP/2 — concurrent streams, same connection
GET /booking/789   → stream 1 ──┐ same
GET /events/nearby → stream 2 ──┘ connection`}</CodeBlock>
        ),
      },
      {
        heading: "Real example — Ticketmaster",
        tone: "orange",
        content: (
          <p className="text-[15px] leading-relaxed">
            Your booking confirmation call and your &ldquo;browse more shows&rdquo; request flow at the same time over one gRPC connection. On HTTP/1.1, one would wait for the other (head-of-line block). HTTP/2 multiplexes them as separate streams — the user sees both complete faster.
          </p>
        ),
      },
      {
        heading: "Why it matters",
        tone: "green",
        content: (
          <>
            <WhyRow icon="🔀" lead="Parallelism on one connection" detail="no extra TCP + TLS handshake per call" />
            <WhyRow icon="🚫" lead="Eliminates stream-level head-of-line blocking" detail="HTTP/1.1 queues streams; HTTP/2 runs them concurrently — TCP packet loss can still stall all streams on the same connection" />
            <WhyRow icon="📉" lead="Lower latency at scale" detail="internal services fire many concurrent RPCs" />
          </>
        ),
      },
      {
        heading: "✗ Not good — HTTP/1.1 for many internal RPCs",
        tone: "red",
        content: (
          <>
            <p className="text-[14px] text-[#e57373] font-semibold mb-1">❌ Booking service calls 3 internal services sequentially over HTTP/1.1</p>
            <CodeBlock>{`// Each call waits for the previous
checkInventory(...)  // 20ms
chargePayment(...)   // 50ms (waiting)
sendNotification(...)// 10ms (waiting)
// Total: 80ms sequential
// vs 50ms parallel with HTTP/2`}</CodeBlock>
            <p className="text-[14px] text-[#aaaaaa] mt-2">Head-of-line blocking makes independent calls serial when they could be parallel.</p>
          </>
        ),
      },
      {
        heading: "✓ Good — HTTP/2 streams for concurrent calls",
        tone: "green",
        content: (
          <>
            <p className="text-[14px] text-[#66bb6a] font-semibold mb-1">✅ Concurrent streams over a single gRPC connection</p>
            <CodeBlock>{`// Streams multiplexed on one connection
Stream 1: checkInventory(...)   // 20ms ─┐
Stream 2: chargePayment(...)    // 50ms  │ concurrent
Stream 3: sendNotification(...) // 10ms ─┘
// Total: 50ms (the slowest one)`}</CodeBlock>
            <p className="text-[14px] text-[#aaaaaa] mt-2">HTTP/2 multiplexing turns 3 sequential calls into 3 concurrent streams. Latency = max, not sum.</p>
          </>
        ),
      },
      {
        heading: "Interview tip",
        tone: "yellow",
        content: (
          <>
            <p className="text-[15px]">Be precise: HTTP/2 removes <em>stream-level</em> HOL blocking — TCP packet loss still stalls everything on the connection.</p>
            <TipPill>HTTP/2 removes stream-level head-of-line blocking — concurrent streams on one connection. TCP packet loss can still stall all streams; that&apos;s a transport-level constraint, not something HTTP/2 solves.</TipPill>
          </>
        ),
      },
      {
        heading: "Self-check",
        tone: "default",
        content: (
          <SelfCheck
            question="Does HTTP/2 eliminate all head-of-line blocking?"
            answer="No. HTTP/2 eliminates stream-level (application) HOL blocking — a slow stream no longer queues behind a faster one. But if a TCP packet is lost, the OS stalls every stream on that connection until the packet is retransmitted. HTTP/3 / QUIC fixes this by moving to UDP-based streams that recover independently."
          />
        ),
      },
    ],
  },

  // ── 04 · REST resources deep-dive ────────────────────────────
  {
    id: "rest-resources",
    number: "04",
    title: "REST resources",
    subtitle: "Plural nouns, HTTP verbs, nested vs flat — the foundation of a readable API",
    diagram: {
      file: "01-rest-resources.html",
      title: "REST = things",
      takeaway:
        "Resources are plural nouns. Methods are the verbs. GET, PUT, and DELETE are idempotent; POST is not.",
    },
    blocks: [
      {
        heading: "Resource model — nested vs flat",
        tone: "neutral",
        content: (
          <div className="flex flex-col gap-1">
            <p className="text-[13px] text-[#aaaaaa] mb-1">Nest when the relationship is <strong className="text-[#f0f0f0]">required</strong>. Use query params when it&apos;s <strong className="text-[#f0f0f0]">optional</strong>.</p>
            <div className="flex flex-col gap-0">
              <FlowBox label="/events (collection)" color="blue" />
              <FlowArrow label="nested (always need an event)" />
              <FlowBox label="/events/123/tickets" color="blue" />
            </div>
            <div className="mt-2 flex flex-col gap-0">
              <FlowBox label="/tickets?event_id=123&section=VIP" sublabel="optional filter — could query all tickets too" color="orange" />
            </div>
          </div>
        ),
      },
      {
        heading: "HTTP methods + idempotency",
        tone: "blue",
        content: (
          <CodeBlock>{`GET    /events/123         # read (safe, idempotent)
POST   /events/123/bookings # create (NOT idempotent)
PUT    /bookings/789        # replace whole (idempotent)
                            # may create if missing (upsert)
PATCH  /bookings/789        # partial update
                            # usually idempotent in practice
                            # but not guaranteed by spec
DELETE /bookings/789        # remove (idempotent)

# Idempotent = same result if you call it twice
# GET/PUT/DELETE: safe to retry freely
# POST: needs idempotency key (see section 10)
# PATCH: design it idempotent; not assumed so`}</CodeBlock>
        ),
      },
      {
        heading: "Passing data — path vs query vs body",
        tone: "blue",
        content: (
          <>
            <p className="text-[14px] text-[#aaaaaa] mb-2">Three places to send data — each has a job:</p>
            <div className="overflow-x-auto rounded-lg border border-[#3a3a3a] mb-3" style={{fontSize: 13}}>
              <table style={{width: "100%", borderCollapse: "collapse", color: "#f0f0f0"}}>
                <thead>
                  <tr style={{background: "#2a2a2a", textAlign: "left"}}>
                    <th style={{padding: "8px 10px", borderBottom: "1px solid #3a3a3a", color: "#aaaaaa", fontWeight: 700}}>Where</th>
                    <th style={{padding: "8px 10px", borderBottom: "1px solid #3a3a3a", color: "#aaaaaa", fontWeight: 700}}>Use for</th>
                    <th style={{padding: "8px 10px", borderBottom: "1px solid #3a3a3a", color: "#aaaaaa", fontWeight: 700}}>Example</th>
                  </tr>
                </thead>
                <tbody>
                  <tr style={{borderBottom: "1px solid #2a2a2a"}}>
                    <td style={{padding: "8px 10px", color: "#64a0e8", fontWeight: 600, fontFamily: "monospace"}}>Path</td>
                    <td style={{padding: "8px 10px"}}>Required ID — which resource?</td>
                    <td style={{padding: "8px 10px", fontFamily: "monospace", color: "#aaaaaa"}}>/events/<strong style={{color:"#f0f0f0"}}>123</strong></td>
                  </tr>
                  <tr style={{borderBottom: "1px solid #2a2a2a"}}>
                    <td style={{padding: "8px 10px", color: "#64a0e8", fontWeight: 600, fontFamily: "monospace"}}>Query</td>
                    <td style={{padding: "8px 10px"}}>Optional filter, sort, flag</td>
                    <td style={{padding: "8px 10px", fontFamily: "monospace", color: "#aaaaaa"}}>?notify=sms</td>
                  </tr>
                  <tr>
                    <td style={{padding: "8px 10px", color: "#64a0e8", fontWeight: 600, fontFamily: "monospace"}}>Body</td>
                    <td style={{padding: "8px 10px"}}>Payload — what you&apos;re creating or updating</td>
                    <td style={{padding: "8px 10px", fontFamily: "monospace", color: "#aaaaaa"}}>{`{ tickets: 2 }`}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <CodeBlock>{`# Path param: required ID (which resource?)
POST /events/123/bookings

# Query param: optional filter/modifier
?notify=sms    # optional behavior

# Request body: the actual payload
{
  "tickets": 2,
  "section": "VIP",
  "card_token": "tok_visa_xxxx"
}`}</CodeBlock>
            <p className="text-[14px] text-[#aaaaaa] mt-2"><strong className="text-[#f0f0f0]">Rule:</strong> never put sensitive data in a path or query — it ends up in server logs. Card tokens go in the body, not the URL.</p>
          </>
        ),
      },
      {
        heading: "Returning data — status codes",
        tone: "blue",
        content: (
          <CodeBlock>{`200 OK            # read/update success
201 Created       # POST success (resource created now)
202 Accepted      # async: accepted, not done yet
                  # e.g. video encoding in background
204 No Content    # DELETE/PATCH success (nothing to return)
400 Bad Request   # client sent invalid data
401 Unauthorized  # no valid token (not logged in)
403 Forbidden     # valid token, but not permitted
                  # 401=who are you? 403=I know, but no
404 Not Found     # resource doesn't exist
429 Too Many Requests # rate limited
500 Internal Server Error # server bug
503 Service Unavailable   # overloaded/down

# Key rule: 4xx = you got it wrong
#            5xx = we got it wrong`}</CodeBlock>
        ),
      },
      {
        heading: "Real example — Ticketmaster",
        tone: "orange",
        content: (
          <p className="text-[15px] leading-relaxed">
            Fan opens event page: <code className="font-mono text-[13px] bg-[#2a2a2a] px-1 rounded">GET /events/123</code> → 200. Buys 2 VIP: <code className="font-mono text-[13px] bg-[#2a2a2a] px-1 rounded">POST /events/123/bookings</code> → 201 with <code className="font-mono text-[13px] bg-[#2a2a2a] px-1 rounded">booking_id</code> (resource was created). Cancels: <code className="font-mono text-[13px] bg-[#2a2a2a] px-1 rounded">DELETE /bookings/789</code> → 204. Hits the site without logging in: → 401 (who are you?). Tries to cancel someone else&apos;s booking while logged in: → 403 (I know who you are, but no).
          </p>
        ),
      },
      {
        heading: "Why it matters",
        tone: "green",
        content: (
          <>
            <WhyRow icon="🗂" lead="Resources are nouns" detail="plural, stable, predictable — /events/123/tickets is guessable" />
            <WhyRow icon="♻️" lead="Idempotent GET/PUT/DELETE" detail="safe to retry; only POST creates something new each time" />
            <WhyRow icon="🤖" lead="Tooling understands semantics" detail="caches know GET is safe; browsers know DELETE doesn't cache" />
          </>
        ),
      },
      {
        heading: "✗ Not good — verbs in URLs + wrong status codes",
        tone: "red",
        content: (
          <>
            <p className="text-[14px] text-[#e57373] font-semibold mb-1">❌ Action-based URLs and misleading 200s</p>
            <CodeBlock>{`POST /bookTicket          # verb in path
POST /processPayment      # verb in path
GET  /getUserBookings     # verb in path

# Returning 200 for errors:
POST /bookings
→ 200 { "success": false,
         "error": "not found" }
# Client can't use HTTP status codes`}</CodeBlock>
            <p className="text-[14px] text-[#aaaaaa] mt-2">Action URLs break predictability. Wrapping errors in 200 breaks every HTTP client, proxy, and monitoring tool.</p>
          </>
        ),
      },
      {
        heading: "✓ Good — resource URLs + proper codes",
        tone: "green",
        content: (
          <>
            <p className="text-[14px] text-[#66bb6a] font-semibold mb-1">✅ Nouns + HTTP verbs + correct status codes</p>
            <CodeBlock>{`POST /bookings             # noun path
POST /payments             # noun path
GET  /users/456/bookings   # noun path

# Errors get 4xx/5xx:
POST /bookings (sold out)
→ 409 Conflict
  { "code": "SEAT_UNAVAILABLE",
    "message": "VIP: 1 seat left" }`}</CodeBlock>
            <p className="text-[14px] text-[#aaaaaa] mt-2">Resource URLs are guessable. Proper status codes let load balancers, monitors, and clients branch on the response class.</p>
          </>
        ),
      },
      {
        heading: "Interview tip",
        tone: "yellow",
        content: (
          <>
            <p className="text-[15px]">Mention idempotency when talking about GET, PUT, DELETE — it&apos;s a signal of HTTP fluency.</p>
            <TipPill>GET, PUT, and DELETE are idempotent — safe to retry. POST is not, which is why POST bookings needs an idempotency key.</TipPill>
          </>
        ),
      },
      {
        heading: "Self-check",
        tone: "default",
        content: (
          <>
            <SelfCheck
              question="What's the difference between 401 and 403?"
              answer="401 means the request has no valid identity — the client isn't authenticated (no token, expired token). 403 means the identity is valid but that user isn't permitted to do that action. Short form: 401 = who are you? 403 = I know who you are, but no."
            />
            <SelfCheck
              question="When would you return 201 vs 202?"
              answer="201 Created: the resource exists right now — the POST completed synchronously. 202 Accepted: the request was received and queued but not yet done — use this for async operations like video encoding, report generation, or bulk imports where the work happens in the background."
            />
          </>
        ),
      },
    ],
  },

  // ── 05 · Visualize the endpoints ─────────────────────────────
  {
    id: "visualize-endpoints",
    number: "05",
    title: "Visualize the endpoints",
    subtitle: "Every URL is a screen in the app — read the path as a place",
    blocks: [
      {
        heading: "Architecture — entity map",
        tone: "neutral",
        content: (
          <div className="flex flex-col gap-1">
            <p className="text-[13px] text-[#aaaaaa] mb-1">
              Name the things first. The URLs are just addresses for those things.
            </p>
            <FlowBox label="🏟 Venue" sublabel="one venue hosts many events" color="orange" />
            <FlowArrow label="1 — many" />
            <FlowBox label="📅 Event" sublabel="the show the fan is looking at" color="blue" />
            <div className="mt-1 flex gap-2 w-full min-w-0">
              <div className="flex min-w-0 flex-1 flex-col items-stretch gap-1">
                <span className="text-[12px] text-[#aaaaaa] text-center">1 — many</span>
                <span className="text-[18px] text-[#777777] text-center">↓</span>
                <FlowBox label="🎟 Tickets" sublabel="seats for this event" color="green" />
              </div>
              <div className="flex min-w-0 flex-1 flex-col items-stretch gap-1">
                <span className="text-[12px] text-[#aaaaaa] text-center">1 — many</span>
                <span className="text-[18px] text-[#777777] text-center">↓</span>
                <FlowBox label="🧾 Bookings" sublabel="a purchase of seats" color="green" />
              </div>
            </div>
            <FlowArrow label="a booking points at chosen tickets" />
            <FlowBox label="Booking → chosen Tickets" sublabel="the seats this purchase holds" color="neutral" />
            <FlowBox label="👤 User" sublabel="one user has many bookings" color="blue" />
            <FlowArrow label="1 — many" />
            <FlowBox label="🧾 Bookings" sublabel="each booking belongs to one user" color="green" />
          </div>
        ),
      },
      {
        heading: "Code — the six endpoints",
        tone: "blue",
        content: (
          <CodeBlock>{`GET /events
GET /events/{id}
GET /venues/{id}
GET /events/{id}/tickets
POST /events/{id}/bookings
GET /bookings/{id}`}</CodeBlock>
        ),
      },
      {
        heading: "Real example — screens for one purchase",
        tone: "orange",
        content: (
          <>
            <p className="text-[14px] text-[#aaaaaa] mb-2">
              Event <code className="font-mono text-[13px] bg-[#2a2a2a] px-1 rounded">123</code> carries{" "}
              <code className="font-mono text-[13px] bg-[#2a2a2a] px-1 rounded">venue_id: 9</code>.
              One row = one screen:
            </p>
            <div className="overflow-x-auto rounded-lg border border-[#3a3a3a] mb-3" style={{ fontSize: 13 }}>
              <table style={{ width: "100%", borderCollapse: "collapse", color: "#f0f0f0" }}>
                <thead>
                  <tr style={{ background: "#2a2a2a", textAlign: "left" }}>
                    <th style={{ padding: "8px 10px", borderBottom: "1px solid #3a3a3a", color: "#aaaaaa", fontWeight: 700 }}>Request</th>
                    <th style={{ padding: "8px 10px", borderBottom: "1px solid #3a3a3a", color: "#aaaaaa", fontWeight: 700 }}>Screen</th>
                  </tr>
                </thead>
                <tbody>
                  <tr style={{ borderBottom: "1px solid #2a2a2a" }}>
                    <td style={{ padding: "8px 10px", fontFamily: "monospace", color: "#64a0e8", whiteSpace: "nowrap" }}>GET /events</td>
                    <td style={{ padding: "8px 10px" }}>Home list of shows</td>
                  </tr>
                  <tr style={{ borderBottom: "1px solid #2a2a2a" }}>
                    <td style={{ padding: "8px 10px", fontFamily: "monospace", color: "#64a0e8", whiteSpace: "nowrap" }}>GET /events/123</td>
                    <td style={{ padding: "8px 10px" }}>Event detail screen</td>
                  </tr>
                  <tr style={{ borderBottom: "1px solid #2a2a2a" }}>
                    <td style={{ padding: "8px 10px", fontFamily: "monospace", color: "#64a0e8", whiteSpace: "nowrap" }}>GET /venues/9</td>
                    <td style={{ padding: "8px 10px" }}>Venue card / map</td>
                  </tr>
                  <tr style={{ borderBottom: "1px solid #2a2a2a" }}>
                    <td style={{ padding: "8px 10px", fontFamily: "monospace", color: "#64a0e8" }}>GET /events/123/tickets</td>
                    <td style={{ padding: "8px 10px" }}>Seat picker for that event</td>
                  </tr>
                  <tr style={{ borderBottom: "1px solid #2a2a2a" }}>
                    <td style={{ padding: "8px 10px", fontFamily: "monospace", color: "#64a0e8" }}>POST /events/123/bookings</td>
                    <td style={{ padding: "8px 10px" }}>Buy button. Body = chosen tickets. Returns 201 + booking 789</td>
                  </tr>
                  <tr>
                    <td style={{ padding: "8px 10px", fontFamily: "monospace", color: "#64a0e8", whiteSpace: "nowrap" }}>GET /bookings/789</td>
                    <td style={{ padding: "8px 10px" }}>Confirmation / My Tickets</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="text-[13px] text-[#aaaaaa] mb-1">Journey as a flow:</p>
            <div className="flex flex-col gap-0">
              <FlowBox label="Home" sublabel="GET /events" color="blue" />
              <FlowArrow />
              <FlowBox label="Detail" sublabel="GET /events/123" color="blue" />
              <FlowArrow />
              <FlowBox label="Seats" sublabel="GET /events/123/tickets" color="orange" />
              <FlowArrow />
              <FlowBox label="Buy" sublabel="POST /events/123/bookings → 201, booking 789" color="green" />
              <FlowArrow />
              <FlowBox label="Confirmation" sublabel="GET /bookings/789" color="green" />
            </div>
          </>
        ),
      },
      {
        heading: "URL grammar — how to read a path",
        tone: "neutral",
        content: (
          <>
            <WhyRow icon="📚" lead="Plural noun = collection" detail="/events is the list of all events" />
            <WhyRow icon="1️⃣" lead="/{id} = one item in it" detail="/events/123 is event 123, one show" />
            <WhyRow icon="🪆" lead="Nested path = child of parent" detail="/events/123/tickets = tickets OF event 123" />
            <WhyRow icon="👀" lead="GET = read, no change" detail="opening a screen; the server stays the same" />
            <WhyRow icon="➕" lead="POST = create a child" detail="POST /events/123/bookings creates a booking under event 123" />
          </>
        ),
      },
      {
        heading: "✗ Not good — action in the URL",
        tone: "red",
        content: (
          <>
            <p className="text-[14px] text-[#e57373] font-semibold mb-1">❌ POST /bookTicket</p>
            <CodeBlock>{`POST /bookTicket
# verb in the path
# hides WHAT is created
# hides WHICH event`}</CodeBlock>
            <p className="text-[14px] text-[#aaaaaa] mt-2">
              The URL names an action. You cannot see that a booking is created, or that it belongs to event 123.
            </p>
          </>
        ),
      },
      {
        heading: "✓ Good — method is the verb, URL names the thing",
        tone: "green",
        content: (
          <>
            <p className="text-[14px] text-[#66bb6a] font-semibold mb-1">✅ POST /events/123/bookings</p>
            <CodeBlock>{`POST /events/123/bookings
# creates a booking
# under event 123
# method = verb, URL = thing`}</CodeBlock>
            <p className="text-[14px] text-[#aaaaaa] mt-2">
              POST is the verb (create). The path names the booking and the event it belongs to.
            </p>
          </>
        ),
      },
      {
        heading: "Why it matters",
        tone: "green",
        content: (
          <>
            <WhyRow icon="🧩" lead="Name the entities and how they nest" detail="the endpoints write themselves from the map" />
            <WhyRow icon="🎤" lead="Interviewers watch resource modeling" detail="they want the nouns and nesting, not memorized URLs" />
            <WhyRow icon="📱" lead="Each URL is a screen" detail="if you can picture the app, you can write the path" />
          </>
        ),
      },
      {
        heading: "Interview tip",
        tone: "yellow",
        content: (
          <>
            <p className="text-[15px]">Say the resource model out loud before you write any URL.</p>
            <TipPill>{"I'll model events, venues, tickets, bookings as resources; nested where the child only makes sense under its parent."}</TipPill>
          </>
        ),
      },
      {
        heading: "Self-check",
        tone: "default",
        content: (
          <SelfCheck
            question="Cancel booking 789 — method + URL?"
            answer="DELETE /bookings/789. Idempotent: calling it again leaves the booking cancelled."
          />
        ),
      },
    ],
  },
  {
    id: "graphql",
    number: "06",
    title: "GraphQL",
    subtitle: "One endpoint — the client asks for exactly the fields it needs",
    diagram: {
      file: "02-graphql.html",
      title: "GraphQL",
      takeaway:
        "One endpoint. The client asks for exact fields. Watch the N+1 query problem.",
    },
    blocks: [
      {
        heading: "Architecture",
        tone: "neutral",
        content: (
          <div className="flex flex-col gap-0">
            <div className="flex gap-2 w-full min-w-0">
              <FlowBox label="📱 Phone (fewer fields)" color="blue" />
              <FlowBox label="🖥 Dashboard (more fields)" color="blue" />
            </div>
            <FlowArrow label="both POST /graphql" />
            <FlowBox label="GraphQL Server (one endpoint)" color="orange" sublabel="resolves only requested fields" />
            <FlowArrow label="resolvers" />
            <div className="flex gap-2 w-full min-w-0">
              <FlowBox label="Events DB" color="green" />
              <FlowBox label="Tickets DB" color="green" />
              <FlowBox label="Venue DB" color="green" />
            </div>
          </div>
        ),
      },
      {
        heading: "Code — schema + query",
        tone: "blue",
        content: (
          <>
            <p className="text-[14px] text-[#aaaaaa] mb-1">Schema defines types and relationships:</p>
            <CodeBlock>{`type Event {
  id: ID!
  name: String!
  date: String!
  venue: Venue        # traversable relationship
  tickets: [Ticket]
}
type Venue { name: String!, city: String! }
type Ticket { section: String!, price: Float! }`}</CodeBlock>
            <p className="text-[14px] text-[#aaaaaa] mt-3 mb-1">Client asks for exactly what it needs:</p>
            <CodeBlock>{`query {
  event(id: "123") {
    name
    venue { name }   # only what mobile needs
    tickets {
      section
      price
    }
  }
}`}</CodeBlock>
          </>
        ),
      },
      {
        heading: "N+1 problem + DataLoader fix",
        tone: "blue",
        content: (
          <>
            <p className="text-[14px] text-[#e57373] font-semibold mb-1">❌ N+1: 1 query for events + 1 per venue = 101 DB queries</p>
            <CodeBlock>{`# Query: events with venue names
# Resolver fires:
SELECT * FROM events          # 1 query
SELECT * FROM venues WHERE id=1 # +1
SELECT * FROM venues WHERE id=2 # +1
# ... 100 events = 101 queries`}</CodeBlock>
            <p className="text-[14px] text-[#66bb6a] font-semibold mt-3 mb-1">✅ DataLoader batches: 2 queries total</p>
            <CodeBlock>{`# DataLoader collects venue IDs, then:
SELECT * FROM events          # 1 query
SELECT * FROM venues
  WHERE id IN (1, 2, ... 100) # 1 query
# total: 2 queries regardless of N`}</CodeBlock>
          </>
        ),
      },
      {
        heading: "Field-level authorization",
        tone: "blue",
        content: (
          <>
            <p className="text-[14px] text-[#aaaaaa] mb-1">GraphQL secures <strong className="text-[#f0f0f0]">fields</strong>, not endpoints:</p>
            <CodeBlock>{`type Event {
  name: String!      # public
  date: String!      # public
  revenue: Float     # @admin only
  attendee_emails: [String] # @venue_manager
}

# Same endpoint, different fields visible
# based on the caller's role in the resolver`}</CodeBlock>
          </>
        ),
      },
      {
        heading: "Real example — Ticketmaster",
        tone: "orange",
        content: (
          <p className="text-[15px] leading-relaxed">
            The phone asks for name + venue + ticket prices in one query. The dashboard asks for more fields (attendance stats, revenue) from the same endpoint. Both get exactly what they need — no over-fetching, no multiple REST round-trips. The danger: nested <code className="font-mono text-[13px] bg-[#2a2a2a] px-1 rounded">tickets</code> can fire one DB query per event (N+1) unless you batch them with DataLoader.
          </p>
        ),
      },
      {
        heading: "Why it matters",
        tone: "green",
        content: (
          <>
            <WhyRow icon="📉" lead="No over-fetching" detail="phone gets only name + price — not all 50 event fields" />
            <WhyRow icon="🔀" lead="One round-trip" detail="nested query replaces multiple REST calls" />
            <WhyRow icon="⚠️" lead="N+1 risk" detail="nested fields can fire one DB query per row — use DataLoader to batch" />
            <WhyRow icon="🔐" lead="Field-level auth" detail="REST secures endpoints; GraphQL secures individual fields" />
          </>
        ),
      },
      {
        heading: "✗ Not good — GraphQL everywhere",
        tone: "red",
        content: (
          <>
            <p className="text-[14px] text-[#e57373] font-semibold mb-1">❌ Using GraphQL as the default for a simple CRUD API</p>
            <CodeBlock>{`# Simple blog: GET /posts, POST /posts
# Using GraphQL adds:
# - query parsing layer
# - schema validation
# - resolver complexity
# - DataLoader setup (N+1)
# - Harder HTTP caching
# All for no real benefit here`}</CodeBlock>
            <p className="text-[14px] text-[#aaaaaa] mt-2">GraphQL complexity pays off only when different clients genuinely need different shapes. For uniform CRUD, REST is simpler.</p>
          </>
        ),
      },
      {
        heading: "✓ Good — GraphQL when clients diverge",
        tone: "green",
        content: (
          <>
            <p className="text-[14px] text-[#66bb6a] font-semibold mb-1">✅ GraphQL when mobile and dashboard need different field sets</p>
            <CodeBlock>{`# Mobile: minimal, low bandwidth
query { event(id:"123") { name, date } }

# Dashboard: full analytics  
query { event(id:"123") {
  name, revenue, attendees,
  venue { capacity, location }
  tickets { sold, remaining }
}}`}</CodeBlock>
            <p className="text-[14px] text-[#aaaaaa] mt-2">One schema, two clients, no endpoint proliferation. Each client gets exactly what it needs.</p>
          </>
        ),
      },
      {
        heading: "Interview tip",
        tone: "yellow",
        content: (
          <>
            <p className="text-[15px]">Mention GraphQL&apos;s N+1 problem when you bring it up — it shows you know the tradeoff.</p>
            <TipPill>GraphQL is great when different clients need different shapes of the same data — but watch the N+1 query problem and use DataLoader to batch.</TipPill>
          </>
        ),
      },
      {
        heading: "Self-check",
        tone: "default",
        content: (
          <>
            <SelfCheck
              question="What is the N+1 problem in GraphQL?"
              answer="If you query 100 events and each has a venue field, a naive resolver fires 1 query for events + 1 query per event for its venue = 101 queries. DataLoader fixes this by collecting all venue IDs from the event resolvers, then firing one batched SELECT … WHERE id IN (…) — always 2 queries total regardless of N."
            />
            <SelfCheck
              question="Why can't a browser call a gRPC service directly?"
              answer="Browsers can't control the low-level HTTP/2 framing that gRPC requires. They need a grpc-web proxy (like Envoy) that sits between the browser and the gRPC service, translating HTTP/1.1 or fetch requests into proper gRPC frames. This is a real deployment constraint — not just a tooling inconvenience."
            />
          </>
        ),
      },
    ],
  },
  {
    id: "resources-not-actions",
    number: "07",
    title: "Principle 1 — Resources, not actions",
    subtitle: "Name the thing that exists; let the HTTP method be the verb",
    diagram: {
      file: "04-api-principles.html",
      title: "9 API principles",
      takeaway:
        "Name the thing that exists. Let the HTTP method be the verb. Apply the list out loud; do not recite it.",
    },
    blocks: [
      {
        heading: "Architecture — right vs wrong",
        tone: "neutral",
        content: (
          <div className="flex flex-col gap-2">
            <div>
              <p className="text-[13px] text-[#e57373] font-semibold mb-1">❌ Actions in the path</p>
              <CodeBlock>{`POST /bookTicket
POST /processPayment
GET  /getUserBookings`}</CodeBlock>
            </div>
            <div>
              <p className="text-[13px] text-[#66bb6a] font-semibold mb-1">✅ Things in the path</p>
              <CodeBlock>{`POST /bookings
POST /payments
GET  /users/456/bookings`}</CodeBlock>
            </div>
          </div>
        ),
      },
      {
        heading: "Code — HTTP verbs as the verb",
        tone: "blue",
        content: (
          <CodeBlock>{`GET    /events/123           # read
POST   /events/123/bookings  # create
PUT    /bookings/789         # replace
PATCH  /bookings/789         # partial update
DELETE /bookings/789         # remove`}</CodeBlock>
        ),
      },
      {
        heading: "Real example — Ticketmaster",
        tone: "orange",
        content: (
          <p className="text-[15px] leading-relaxed">
            Buying 2 VIP tickets: <code className="font-mono text-[13px] bg-[#2a2a2a] px-1 rounded">POST /events/123/bookings</code>. Cancelling before the show: <code className="font-mono text-[13px] bg-[#2a2a2a] px-1 rounded">DELETE /bookings/789</code>. No /bookTicket or /cancelBooking verbs in the path. Predictability: once you&apos;ve seen <code className="font-mono text-[13px] bg-[#2a2a2a] px-1 rounded">/events/123</code>, you can guess <code className="font-mono text-[13px] bg-[#2a2a2a] px-1 rounded">/events/123/tickets</code>.
          </p>
        ),
      },
      {
        heading: "Why it matters",
        tone: "green",
        content: (
          <>
            <WhyRow icon="📐" lead="Predictable URLs" detail="once you know /events, you can guess /events/123/tickets" />
            <WhyRow icon="🤝" lead="Standard HTTP semantics" detail="GET is safe, DELETE is idempotent — tooling understands this" />
            <WhyRow icon="🔍" lead="Discoverable API" detail="plural nouns + HTTP verbs self-document the available operations" />
          </>
        ),
      },
      {
        heading: "✗ Not good — verb in the URL",
        tone: "red",
        content: (
          <>
            <p className="text-[14px] text-[#e57373] font-semibold mb-1">❌ Action URL — unpredictable, breaks tooling</p>
            <CodeBlock>{`POST /cancelBooking/789
# Problem: what HTTP method?
# POST? DELETE? Can't tell from the URL.
# Breaks REST caching (caches might store it)
# Different from every other endpoint's pattern`}</CodeBlock>
            <p className="text-[14px] text-[#aaaaaa] mt-2">Verbs in URLs mean each endpoint needs to be learned separately. HTTP method semantics (idempotency, caching) are lost.</p>
          </>
        ),
      },
      {
        heading: "✓ Good — resource URL, HTTP verb carries the action",
        tone: "green",
        content: (
          <>
            <p className="text-[14px] text-[#66bb6a] font-semibold mb-1">✅ Resource noun + DELETE</p>
            <CodeBlock>{`DELETE /bookings/789
# Booking is the resource
# DELETE is the action
# Idempotent: call it twice → still deleted
# Pattern: same as /events/123, /tickets/456`}</CodeBlock>
            <p className="text-[14px] text-[#aaaaaa] mt-2">Once you know the pattern, you can guess every endpoint. DELETE is idempotent — retrying a cancel is safe.</p>
          </>
        ),
      },
      {
        heading: "Interview tip",
        tone: "yellow",
        content: (
          <>
            <p className="text-[15px]">If you catch yourself writing a verb in a URL, stop and name the resource instead.</p>
            <TipPill>The URL names the thing; the HTTP method is the verb.</TipPill>
          </>
        ),
      },
      {
        heading: "Self-check",
        tone: "default",
        content: (
          <SelfCheck
            question="Rewrite POST /cancelBooking"
            answer={
              <>
                <code className="font-mono text-[13px] bg-[#2a2a2a] px-1 rounded">DELETE /bookings/{"{id}"}</code>. Cancel is the action; the booking is the resource. DELETE removes it.
              </>
            }
          />
        ),
      },
    ],
  },

  // ── 08 · All 9 principles ─────────────────────────────────────
  {
    id: "nine-principles",
    number: "08",
    title: "All 9 principles — quick-reference",
    subtitle: "Checklist for 'anything else?' — apply to your design, don't recite the list",
    diagram: {
      file: "04-api-principles.html",
      title: "9 API principles",
      takeaway:
        "Name the thing that exists. Let the HTTP method be the verb. Apply the list out loud; do not recite it.",
    },
    blocks: [
      {
        heading: "1 · Resources, not actions",
        tone: "neutral",
        content: (
          <>
            <CodeBlock>{`POST /bookings
DELETE /bookings/789`}</CodeBlock>
            <p className="text-[14px] text-[#aaaaaa] mt-2">Buying creates a booking resource. Cancelling deletes it. No /bookTicket or /cancelBooking verbs in the path.</p>
          </>
        ),
      },
      {
        heading: "2 · Be consistent everywhere",
        tone: "neutral",
        content: (
          <>
            <CodeBlock>{`GET /events?status=onsale
GET /bookings?status=paid`}</CodeBlock>
            <p className="text-[14px] text-[#aaaaaa] mt-2">Same filter name <code className="font-mono text-[12px]">status</code> on every list. If events used <code className="font-mono text-[12px]">status</code> and bookings used <code className="font-mono text-[12px]">state</code>, every client has to memorize both.</p>
          </>
        ),
      },
      {
        heading: "3 · Least surprise",
        tone: "neutral",
        content: (
          <>
            <CodeBlock>{`GET /events/123  → 200 (read only)
GET never charges a card`}</CodeBlock>
            <p className="text-[14px] text-[#aaaaaa] mt-2">A fan refreshing the event page must never change data. GET only reads; a 200 means it worked, not an error in disguise.</p>
          </>
        ),
      },
      {
        heading: "4 · Keep it stateless",
        tone: "neutral",
        content: (
          <>
            <CodeBlock>{`GET /bookings/789
Authorization: Bearer <jwt>`}</CodeBlock>
            <p className="text-[14px] text-[#aaaaaa] mt-2">Each request carries its own auth token so any server can answer. No server remembers your last request — scaling is just adding servers.</p>
          </>
        ),
      },
      {
        heading: "5 · Make retries safe",
        tone: "neutral",
        content: (
          <>
            <CodeBlock>{`POST /events/123/bookings
Idempotency-Key: abc-123`}</CodeBlock>
            <p className="text-[14px] text-[#aaaaaa] mt-2">The $200 example: response lost, phone retries with the same key, same booking returned, no second charge.</p>
          </>
        ),
      },
      {
        heading: "6 · Paginate anything that grows",
        tone: "neutral",
        content: (
          <>
            <CodeBlock>{`GET /events?limit=20
  &cursor=evt_9021`}</CodeBlock>
            <p className="text-[14px] text-[#aaaaaa] mt-2">Searching 5 million events returns 20 at a time with a cursor for the next page — not one giant response that times out.</p>
          </>
        ),
      },
      {
        heading: "7 · Secure by default",
        tone: "neutral",
        content: (
          <>
            <CodeBlock>{`DELETE /bookings/789
→ 403 if not your booking`}</CodeBlock>
            <p className="text-[14px] text-[#aaaaaa] mt-2">Every endpoint needs auth unless deliberately public. You can cancel your own booking, never a stranger&apos;s.</p>
          </>
        ),
      },
      {
        heading: "8 · Evolve without breaking clients",
        tone: "neutral",
        content: (
          <>
            <CodeBlock>{`GET /v1/events/123
// add field: doors_at   ← safe
// rename: price → cost  ← /v2 needed`}</CodeBlock>
            <p className="text-[14px] text-[#aaaaaa] mt-2">Old app versions stay installed for years. Adding a new field is safe. Renaming or removing one breaks every old app — that needs /v2.</p>
          </>
        ),
      },
      {
        heading: "9 · Make errors actionable",
        tone: "neutral",
        content: (
          <>
            <CodeBlock>{`{
  "error": {
    "code": "SEAT_UNAVAILABLE",
    "message": "VIP: 1 seat left"
  }
}`}</CodeBlock>
            <p className="text-[14px] text-[#aaaaaa] mt-2">The app reads the machine-readable <code className="font-mono text-[12px]">code</code> and shows the seat picker again. The human message can change; the code is the stable contract.</p>
          </>
        ),
      },
      {
        heading: "Real example — all 9 in one booking",
        tone: "orange",
        content: (
          <p className="text-[15px] leading-relaxed">
            One <code className="font-mono text-[13px] bg-[#2a2a2a] px-1 rounded">POST /events/123/bookings</code> with an idempotency key (5), a JWT (4+7), consistent field names (2), a noun URL (1), no surprise side-effects (3), a paginated event list to find it (6), a versioned path /v1 (8), and a structured error on failure (9).
          </p>
        ),
      },
      {
        heading: "Interview tip",
        tone: "yellow",
        content: (
          <>
            <p className="text-[15px]">Walk your design through these when prompted &ldquo;anything else?&rdquo; — it shows systematic thinking.</p>
            <TipPill>Apply the principles to your own design as you describe it — don&apos;t recite the list.</TipPill>
          </>
        ),
      },
      {
        heading: "Quick-check: 9 principles in one scan",
        tone: "default",
        content: (
          <div className="text-[14px] leading-relaxed">
            <p className="text-[13px] text-[#aaaaaa] mb-2">At &ldquo;anything else?&rdquo; — mentally run your design through each line:</p>
            <div className="flex flex-col gap-1">
              {[
                ["1", "Resources", "noun paths — /bookings not /bookTicket"],
                ["2", "Consistent", "same filter names on every list endpoint"],
                ["3", "Least surprise", "GET never mutates; 200 means success, not error-in-disguise"],
                ["4", "Stateless", "JWT per request — any server can answer"],
                ["5", "Idempotent", "idempotency key on POST /bookings"],
                ["6", "Paginated", "cursor on any list that grows"],
                ["7", "Secure", "403 on wrong-owner, rate-limit /login"],
                ["8", "Versioned", "/v1 — additive ok, rename = /v2"],
                ["9", "Error envelope", "code + message, 4xx vs 5xx"],
              ].map(([n, name, note]) => (
                <div key={n} className="flex items-start gap-2 py-1 border-b border-[#2a2a2a] last:border-0">
                  <span style={{minWidth: 20, color: "#a78bfa", fontWeight: 800, fontFamily: "monospace"}}>{n}.</span>
                  <span style={{minWidth: 90, color: "#f0f0f0", fontWeight: 600}}>{name}</span>
                  <span style={{color: "#aaaaaa"}}>{note}</span>
                </div>
              ))}
            </div>
          </div>
        ),
      },
      {
        heading: "Self-check",
        tone: "default",
        content: (
          <SelfCheck
            question="Pick any two principles and apply them to POST /events/123/bookings"
            answer="Principle 1 (Resources): /bookings is a noun — booking is the resource being created, not /createBooking. Principle 5 (Idempotent): add Idempotency-Key: uuid on this POST so a network retry returns the same booking without double-charging."
          />
        ),
      },
    ],
  },
  {
    id: "evolve-without-breaking",
    number: "09",
    title: "Principle 8 — Evolve without breaking",
    subtitle: "Adding fields is safe — renaming or removing needs versioning + a deprecation window",
    blocks: [
      {
        heading: "What counts as a breaking change",
        tone: "neutral",
        content: (
          <div className="flex flex-col gap-2">
            <div className="flex gap-2 items-start">
              <span className="text-[#66bb6a] text-[18px] mt-0.5 leading-none">✅</span>
              <div>
                <p className="text-[14px] font-semibold text-[#66bb6a]">Safe (additive)</p>
                <p className="text-[13px] text-[#aaaaaa]">Add a new field — old clients ignore it</p>
              </div>
            </div>
            <div className="flex gap-2 items-start">
              <span className="text-[#e57373] text-[18px] mt-0.5 leading-none">❌</span>
              <div>
                <p className="text-[14px] font-semibold text-[#e57373]">Breaking</p>
                <p className="text-[13px] text-[#aaaaaa]">Rename, remove, or change the type/meaning of a field — old clients read <code className="font-mono text-[11px]">undefined</code> or parse the wrong thing</p>
              </div>
            </div>
          </div>
        ),
      },
      {
        heading: "Code — versioning strategies",
        tone: "blue",
        content: (
          <CodeBlock>{`// URL versioning (default for interviews)
GET /v1/events/123
GET /v2/events/123  ← breaking change → new path

// Header versioning (cleaner but less obvious)
GET /events/123
API-Version: 2024-01-01

// Adding a field → safe (additive):
// /v1 response gains: { "doors_at": "19:00" }
// old apps ignore unknown fields ✓

// Renaming → breaking → needs /v2:
// price → price_cents (old apps: undefined/NaN)`}</CodeBlock>
        ),
      },
      {
        heading: "✗ Not good — rename/remove in place",
        tone: "red",
        content: (
          <>
            <p className="text-[14px] text-[#e57373] font-semibold mb-1">❌ Rename field on /v1 without versioning</p>
            <CodeBlock>{`// Before: /v1/events/123
{ "price": 200 }

// After (breaking change on same path):
{ "price_cents": 20000 }

// Old app versions (still installed on
// millions of phones) read "price" →
// undefined → NaN → checkout shows $NaN
// Users who haven't updated are broken`}</CodeBlock>
            <p className="text-[14px] text-[#aaaaaa] mt-2">Mobile app versions stay installed for years. Renaming a field on the existing version silently breaks every outdated client.</p>
          </>
        ),
      },
      {
        heading: "✓ Good — additive change or versioned /v2",
        tone: "green",
        content: (
          <>
            <p className="text-[14px] text-[#66bb6a] font-semibold mb-1">✅ Add the new field, keep the old one alive; or version</p>
            <CodeBlock>{`// Option A: additive (best if possible)
// /v1 response — both fields present
{ "price": 200, "price_cents": 20000 }
// Old apps use "price" ✓
// New apps use "price_cents" ✓

// Option B: versioned path
GET /v2/events/123 → { "price_cents": 20000 }
GET /v1/events/123 → { "price": 200 }
// Keep /v1 alive until old clients drop off`}</CodeBlock>
            <p className="text-[14px] text-[#aaaaaa] mt-2">Rule: adding fields = safe. Renaming/removing/changing meaning = breaking. Breaking changes need /v2 + a deprecation window for /v1.</p>
          </>
        ),
      },
      {
        heading: "Real example — Ticketmaster",
        tone: "orange",
        content: (
          <p className="text-[15px] leading-relaxed">
            Ticketmaster migrates from dollars to cents internally. The <strong>wrong</strong> way: rename <code className="font-mono text-[13px] bg-[#2a2a2a] px-1 rounded">price</code> → <code className="font-mono text-[13px] bg-[#2a2a2a] px-1 rounded">price_cents</code> on /v1. Old app versions on users&apos; phones read <code className="font-mono text-[13px] bg-[#2a2a2a] px-1 rounded">price</code>, get <code className="font-mono text-[13px] bg-[#2a2a2a] px-1 rounded">undefined</code>, checkout shows $NaN. The <strong>right</strong> way: ship <code className="font-mono text-[13px] bg-[#2a2a2a] px-1 rounded">price_cents</code> as an addition to /v1, or bump to /v2 and keep /v1 running until usage drops below a threshold.
          </p>
        ),
      },
      {
        heading: "Why it matters",
        tone: "green",
        content: (
          <>
            <WhyRow icon="📱" lead="Apps stay installed for years" detail="you can't force users to update — /v1 must keep working" />
            <WhyRow icon="➕" lead="Additive changes are always safe" detail="new fields are ignored by old clients who don't know about them" />
            <WhyRow icon="📅" lead="Deprecation window" detail="announce /v1 end-of-life, monitor usage, then shut it down" />
          </>
        ),
      },
      {
        heading: "Interview tip",
        tone: "yellow",
        content: (
          <>
            <p className="text-[15px]">Use URL versioning as your default — simple, visible, easy to explain.</p>
            <TipPill>Adding fields is safe. Renaming or removing a field is breaking — that needs /v2 and keeping /v1 alive until old clients drop off.</TipPill>
          </>
        ),
      },
      {
        heading: "Self-check",
        tone: "default",
        content: (
          <SelfCheck
            question="Why is adding a field safe but renaming one breaking?"
            answer="Old clients read the fields they know about and ignore unknown ones. Adding 'doors_at' doesn't affect clients that never look for it. But renaming 'price' to 'price_cents' means old clients read 'price' and get undefined — their checkout logic breaks silently."
          />
        ),
      },
    ],
  },

  // ── 10 · Principle 5: Idempotency keys ───────────────────────
  {
    id: "idempotency-keys",
    number: "10",
    title: "Principle 5 — Idempotency keys",
    subtitle: "Same key, same result — retries never double-charge",
    diagram: {
      file: "06-idempotency-keys.html",
      title: "Idempotency keys",
      takeaway:
        "Same key, same result. A retry with the same key returns the original booking and does not charge twice.",
    },
    blocks: [
      {
        heading: "Architecture — retry flow",
        tone: "neutral",
        content: (
          <div className="flex flex-col gap-0">
            <FlowBox label="📱 Phone — POST /bookings" sublabel="Idempotency-Key: abc-123" color="blue" />
            <FlowArrow label="request" />
            <FlowBox label="🖥 Server" sublabel="book + charge → save result under abc-123" color="orange" />
            <FlowArrow label="response LOST" />
            <FlowBox label="⏱ Phone times out — retries with same key abc-123" color="red" />
            <FlowArrow label="retry" />
            <FlowBox label="✅ Server returns saved result — no second charge" color="green" />
          </div>
        ),
      },
      {
        heading: "Code — server idempotency check",
        tone: "blue",
        content: (
          <CodeBlock>{`# Key is scoped to: user_id + endpoint
# (prevents one user's key colliding with another's)
key = f"{user_id}:{endpoint}:{client_key}"

if store.has(key):
  return store.get(key)
  # already done: return the
  # ORIGINAL saved response — same body, same status
  # do not re-run the operation

result = book_and_charge(...)
store.put(key, result, ttl=24h)
return result

# Race condition: two concurrent retries with same key?
# Use atomic compare-and-set (Redis SET NX) or a DB lock:
# Only one request executes; the other waits and reads
# the saved result once it's written.`}</CodeBlock>
        ),
      },
      {
        heading: "Code — HTTP header",
        tone: "blue",
        content: (
          <CodeBlock>{`POST /events/123/bookings
Idempotency-Key: abc-123

{
  "tickets": 2,
  "section": "VIP"
}`}</CodeBlock>
        ),
      },
      {
        heading: "Lost-response failure story — POST /payments",
        tone: "orange",
        content: (
          <>
            <p className="text-[14px] text-[#aaaaaa] mb-2">What actually happens when a mutation times out:</p>
            <div className="flex flex-col gap-1">
              <FlowBox label="Client: POST /payments { amount: $200 }" color="blue" />
              <FlowArrow label="request reaches server" />
              <FlowBox label="Server: charges card, creates booking" color="orange" />
              <FlowArrow label="response LOST (network drop / timeout)" />
              <FlowBox label="Client: sees timeout — did it land?" color="red" />
            </div>
            <p className="text-[14px] text-[#aaaaaa] mt-3 mb-1"><strong className="text-[#f0f0f0]">The client doesn&apos;t know</strong> — the charge may have succeeded. Three options:</p>
            <CodeBlock>{`1. Retry with the same idempotency key
   → server returns saved result, no double charge

2. Check state before retrying
   GET /payments?idempotency_key=abc-123
   → "COMPLETED" means it landed; skip retry

3. DELETE timeout: even safer — check first
   GET /bookings/789 → 404 means already deleted
   → no need to retry the DELETE`}</CodeBlock>
          </>
        ),
      },
      {
        heading: "Real example — Ticketmaster",
        tone: "orange",
        content: (
          <p className="text-[15px] leading-relaxed">
            You tap Buy — $200 for 2 VIP seats. The server books and charges, but the response is lost. Your phone retries with the <strong>same key</strong> <code className="font-mono text-[13px] bg-[#2a2a2a] px-1 rounded">abc-123</code>. The server checks <code className="font-mono text-[13px] bg-[#2a2a2a] px-1 rounded">store.has(key)</code> — already done — returns the same booking. No second charge. Without the key, that retry is a second POST: double booking, double charge.
          </p>
        ),
      },
      {
        heading: "Why it matters",
        tone: "green",
        content: (
          <>
            <WhyRow icon="💳" lead="Prevents double charges" detail="the most expensive bug in a payments flow" />
            <WhyRow icon="🔁" lead="Safe retries" detail="network timeouts are normal; clients must retry safely" />
            <WhyRow icon="🎯" lead="Key per purchase attempt" detail="not per user or per event — a new Buy tap = new key" />
            <WhyRow icon="🔐" lead="Key scoped to user + endpoint" detail="prevents one user's key colliding with another's on the same server" />
            <WhyRow icon="✅" lead="Return the original response" detail="same body, same status — the client gets exactly what the first call returned" />
          </>
        ),
      },
      {
        heading: "✗ Not good — POST without idempotency key",
        tone: "red",
        content: (
          <>
            <p className="text-[14px] text-[#e57373] font-semibold mb-1">❌ POST /bookings with no key — retry = double charge</p>
            <CodeBlock>{`# User taps Buy → $200 charged
POST /events/123/bookings
{ "tickets": 2, "section": "VIP" }

# Network drops response. Phone retries:
POST /events/123/bookings   # 2nd booking!
{ "tickets": 2, "section": "VIP" }

# Server: no key to check → creates new booking
# User charged $400, owns 4 tickets`}</CodeBlock>
            <p className="text-[14px] text-[#aaaaaa] mt-2">Network failures are normal. Without a key, every retry is a fresh purchase.</p>
          </>
        ),
      },
      {
        heading: "✓ Good — idempotency key on every POST that creates money/state",
        tone: "green",
        content: (
          <>
            <p className="text-[14px] text-[#66bb6a] font-semibold mb-1">✅ Unique key per tap → safe to retry infinitely</p>
            <CodeBlock>{`# User taps Buy → key generated
POST /events/123/bookings
Idempotency-Key: uuid-abc-123

# Network drops response. Phone retries:
POST /events/123/bookings
Idempotency-Key: uuid-abc-123  # same key

# Server: store.has(key) → true
# Returns saved booking, skips charge
# User: 1 booking, $200`}</CodeBlock>
            <p className="text-[14px] text-[#aaaaaa] mt-2">Same key = same result. The key is per purchase tap, so buying again later gets a fresh key (and a new booking).</p>
          </>
        ),
      },
      {
        heading: "Interview tip",
        tone: "yellow",
        content: (
          <>
            <p className="text-[15px]">Mention both where the key goes (HTTP header) and what the server checks (<code className="font-mono text-[13px]">store.has(key)</code>).</p>
            <TipPill>POST /bookings gets an idempotency key so a retry returns the same booking and never charges twice.</TipPill>
          </>
        ),
      },
      {
        heading: "Self-check",
        tone: "default",
        content: (
          <>
            <SelfCheck
              question="Is the key per user, or per event?"
              answer="Neither. The key is per purchase attempt — one tap of Buy. Retries of that attempt reuse the same key. Buying again later, even the same user for the same event, is a new purchase and needs a new key. A per-user-plus-event key would block you from ever buying twice."
            />
            <SelfCheck
              question="Why are GET, PUT, DELETE naturally idempotent?"
              answer="GET only reads — no state changes. PUT sets the full resource to the same value every time. DELETE leaves the resource deleted whether you call it once or ten times. POST creates something new on every call, so repeating it without a key creates duplicates."
            />
            <SelfCheck
              question="What happens if two retries arrive at the same time with the same key?"
              answer="Race condition: both see store.has(key) = false and both try to run the operation. Fix with an atomic lock — Redis SET NX (set-if-not-exists) or a DB row lock. One request wins the lock, executes, and writes the result. The other waits, then reads the saved result. This ensures the operation runs exactly once even under concurrent retries."
            />
          </>
        ),
      },
    ],
  },

  // ── 11 · Pagination and filtering ───────────────────────────
  {
    id: "pagination-filtering",
    number: "11",
    title: "Pagination and filtering",
    subtitle: "Offset is fine for small/stable lists — cursor is stabler when lists grow or change",
    diagram: {
      file: "05-pagination-filtering.html",
      title: "Pagination and filtering",
      takeaway:
        "Offset is simple and can skip or repeat rows. Cursor is stabler. Filter and sort with query params.",
    },
    blocks: [
      {
        heading: "Offset vs cursor — when to use each",
        tone: "neutral",
        content: (
          <>
            <div className="overflow-x-auto rounded-lg border border-[#3a3a3a] mb-3" style={{fontSize: 13}}>
              <table style={{width: "100%", borderCollapse: "collapse", color: "#f0f0f0"}}>
                <thead>
                  <tr style={{background: "#2a2a2a", textAlign: "left"}}>
                    <th style={{padding: "8px 10px", borderBottom: "1px solid #3a3a3a", color: "#aaaaaa", fontWeight: 700}}>Factor</th>
                    <th style={{padding: "8px 10px", borderBottom: "1px solid #3a3a3a", color: "#64a0e8", fontWeight: 700}}>Offset ✓ when…</th>
                    <th style={{padding: "8px 10px", borderBottom: "1px solid #3a3a3a", color: "#66bb6a", fontWeight: 700}}>Cursor ✓ when…</th>
                  </tr>
                </thead>
                <tbody>
                  <tr style={{borderBottom: "1px solid #2a2a2a"}}>
                    <td style={{padding: "8px 10px", color: "#aaaaaa"}}>List size</td>
                    <td style={{padding: "8px 10px"}}>Small / bounded (admin table, search results)</td>
                    <td style={{padding: "8px 10px"}}>Large / unbounded (feeds, event listings)</td>
                  </tr>
                  <tr style={{borderBottom: "1px solid #2a2a2a"}}>
                    <td style={{padding: "8px 10px", color: "#aaaaaa"}}>Writes during scroll</td>
                    <td style={{padding: "8px 10px"}}>Rare / stable data</td>
                    <td style={{padding: "8px 10px"}}>Frequent inserts (social feed, live inventory)</td>
                  </tr>
                  <tr style={{borderBottom: "1px solid #2a2a2a"}}>
                    <td style={{padding: "8px 10px", color: "#aaaaaa"}}>Jump to page</td>
                    <td style={{padding: "8px 10px"}}>Needed (page 50 of results)</td>
                    <td style={{padding: "8px 10px"}}>Not needed (infinite scroll / next page only)</td>
                  </tr>
                  <tr>
                    <td style={{padding: "8px 10px", color: "#aaaaaa"}}>DB cost</td>
                    <td style={{padding: "8px 10px"}}>Higher at large offsets (full scan to skip)</td>
                    <td style={{padding: "8px 10px"}}>Constant (index seek at cursor position)</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="text-[13px] text-[#aaaaaa]">Default to cursor for feeds and large datasets. Offset is fine for small, stable admin lists where users need page-jumping.</p>
          </>
        ),
      },
      {
        heading: "Architecture — offset vs cursor",
        tone: "neutral",
        content: (
          <div className="flex flex-col gap-2">
            <div>
              <p className="text-[13px] text-[#e57373] font-semibold mb-1">❌ Offset — drifts on inserts</p>
              <CodeBlock>{`GET /events?offset=20&limit=10
# New show added at row 20?
# User sees duplicate or skips one`}</CodeBlock>
            </div>
            <div>
              <p className="text-[13px] text-[#66bb6a] font-semibold mb-1">✅ Cursor — stable pointer</p>
              <CodeBlock>{`GET /events?limit=20&cursor=evt_9021
# cursor = last event you saw
# Always continues from that point`}</CodeBlock>
            </div>
          </div>
        ),
      },
      {
        heading: "Code — filter + sort + cursor",
        tone: "blue",
        content: (
          <CodeBlock>{`GET /events
  ?city=SanJose
  &status=upcoming
  &sort=date          # asc default
  &sort=-date         # desc (minus prefix)
  &limit=20
  &cursor=evt_9021

# Consistent names across ALL list endpoints:
GET /bookings?status=paid&sort=-created_at
GET /tickets?event_id=123&section=VIP`}</CodeBlock>
        ),
      },
      {
        heading: "Real example — Ticketmaster",
        tone: "orange",
        content: (
          <p className="text-[15px] leading-relaxed">
            Scrolling San Jose shows 20 events at a time. A new show added mid-scroll doesn&apos;t make you see the same event twice or skip one — the cursor points at the last event you already saw. 5 million events never return in one response.
          </p>
        ),
      },
      {
        heading: "Why it matters",
        tone: "green",
        content: (
          <>
            <WhyRow icon="📄" lead="No giant responses" detail="5M events would time out or OOM a phone" />
            <WhyRow icon="🎯" lead="Cursor is drift-free" detail="inserts/deletes between pages don't corrupt the sequence" />
            <WhyRow icon="🔍" lead="Consistent filter names" detail="same ?status= and ?sort= on every list endpoint" />
          </>
        ),
      },
      {
        heading: "✗ Not good — no pagination + inconsistent filters",
        tone: "red",
        content: (
          <>
            <p className="text-[14px] text-[#e57373] font-semibold mb-1">❌ Return all results + different param names per endpoint</p>
            <CodeBlock>{`GET /events               # returns all 5M events
GET /events?state=upcoming # events use 'state'
GET /bookings?status=paid  # bookings use 'status'

# Problems:
# - GET /events: OOM, timeout
# - Inconsistent filter: clients memorize each one
# - No cursor: scroll to page 500 → position lost`}</CodeBlock>
            <p className="text-[14px] text-[#aaaaaa] mt-2">No pagination kills the server on large datasets. Inconsistent filter names make every endpoint a new puzzle.</p>
          </>
        ),
      },
      {
        heading: "✓ Good — cursor pagination + consistent params",
        tone: "green",
        content: (
          <>
            <p className="text-[14px] text-[#66bb6a] font-semibold mb-1">✅ Cursor + same filter shape everywhere</p>
            <CodeBlock>{`GET /events?status=upcoming&limit=20
           &cursor=evt_9021
# 200 { items: [...20 events],
#        next_cursor: "evt_9041" }

GET /bookings?status=paid&limit=20
           &cursor=bk_1234
# Same shape: status, limit, cursor
# Learn once, works everywhere`}</CodeBlock>
            <p className="text-[14px] text-[#aaaaaa] mt-2">Cursor is stable under inserts. Consistent param names across endpoints = one mental model for all lists.</p>
          </>
        ),
      },
      {
        heading: "Interview tip",
        tone: "yellow",
        content: (
          <>
            <p className="text-[15px]">Bring up cursor vs offset as a tradeoff — simple vs stable.</p>
            <TipPill>Cursor pagination is stabler than offset when the list changes — a cursor points at the last row seen, so inserts don&apos;t shift pages. Offset is fine for small, stable lists.</TipPill>
          </>
        ),
      },
      {
        heading: "Self-check",
        tone: "default",
        content: (
          <>
            <SelfCheck
              question="When is offset pagination acceptable?"
              answer="When the list is small and rarely changes — an admin table of 500 users, a search result set, or a report page. Offset breaks when rows are inserted mid-scroll (duplicates or skips). It's also expensive at high offsets because the DB scans all skipped rows. For large or frequently-updated lists, use cursor."
            />
            <SelfCheck
              question="How do you express descending sort in a query param?"
              answer="Convention: prefix the field name with a minus sign — ?sort=-date means 'newest first'. ?sort=date means 'oldest first'. Use the same convention on every list endpoint: ?sort=-created_at, ?sort=-price. This is the convention used by JSON:API, Stripe, and GitHub's APIs."
            />
          </>
        ),
      },
    ],
  },
  {
    id: "errors-versioning",
    number: "12",
    title: "Errors and versioning",
    subtitle: "Same error envelope everywhere — 4xx is you, 5xx is us — /v1 for breaking changes",
    diagram: {
      file: "07-errors-versioning.html",
      title: "Errors and versioning",
      takeaway:
        "Same error envelope everywhere. 4xx is the client, 5xx is the server. Version with /v1 or a header.",
    },
    blocks: [
      {
        heading: "Architecture — error envelope",
        tone: "neutral",
        content: (
          <div className="flex flex-col gap-0">
            <FlowBox label="Client request" color="blue" />
            <FlowArrow />
            <div className="flex gap-2 mt-1 w-full min-w-0">
              <div className="flex min-w-0 flex-1 flex-col items-center gap-1">
                <span className="text-[13px] text-[#aaaaaa]">4xx — client error</span>
                <FlowBox label={"400 Bad Request\n403 Forbidden\n404 Not Found\n429 Rate limited"} color="orange" />
              </div>
              <div className="flex min-w-0 flex-1 flex-col items-center gap-1">
                <span className="text-[13px] text-[#aaaaaa]">5xx — server error</span>
                <FlowBox label={"500 Internal\n503 Unavailable\n504 Timeout"} color="red" />
              </div>
            </div>
          </div>
        ),
      },
      {
        heading: "Code — error envelope",
        tone: "blue",
        content: (
          <CodeBlock>{`// same shape on every endpoint
{
  "error": {
    "code":    "EVENT_NOT_FOUND",
    "message": "No event 999"
  }
}

// 4xx = caller got it wrong → fix request
404 → EVENT_NOT_FOUND
400 → INVALID_TICKET_COUNT
403 → NOT_YOUR_BOOKING
401 → TOKEN_EXPIRED

// 5xx = server failed → wait and retry
500 → INTERNAL_ERROR
503 → SERVICE_UNAVAILABLE`}</CodeBlock>
        ),
      },
      {
        heading: "Code — versioning",
        tone: "blue",
        content: (
          <CodeBlock>{`// URL versioning (interview default — explicit)
GET /v1/events/123
GET /v2/events/123  ← breaking change

// Header versioning (cleaner URLs)
GET /events/123
API-Version: 2024-01-01

// Adding a field → safe (additive)
// Renaming a field → breaking → /v2`}</CodeBlock>
        ),
      },
      {
        heading: "Real example — Ticketmaster",
        tone: "orange",
        content: (
          <p className="text-[15px] leading-relaxed">
            A shared link to a deleted event returns <code className="font-mono text-[13px] bg-[#2a2a2a] px-1 rounded">404 EVENT_NOT_FOUND</code> — the app turns the machine-readable code into a friendly &ldquo;this show is gone&rdquo; screen. When Ticketmaster renames <code className="font-mono text-[13px] bg-[#2a2a2a] px-1 rounded">price</code> to <code className="font-mono text-[13px] bg-[#2a2a2a] px-1 rounded">cost</code>, they ship /v2 and keep /v1 running — old app versions on users&apos; phones don&apos;t break.
          </p>
        ),
      },
      {
        heading: "Why it matters",
        tone: "green",
        content: (
          <>
            <WhyRow icon="🤖" lead="Machine-readable error codes" detail="the app responds to the code, not the human message" />
            <WhyRow icon="📱" lead="Old versions survive" detail="apps stay installed for years — /v1 must keep working" />
            <WhyRow icon="🔍" lead="4xx vs 5xx tells who's responsible" detail="4xx: fix your request; 5xx: wait and retry" />
          </>
        ),
      },
      {
        heading: "✗ Not good — 200 for errors + no code field",
        tone: "red",
        content: (
          <>
            <p className="text-[14px] text-[#e57373] font-semibold mb-1">❌ Wrapping all errors in HTTP 200</p>
            <CodeBlock>{`# Every endpoint returns 200 regardless:
POST /bookings (sold out)
→ 200 { "ok": false,
         "msg": "Seat sold out" }

# Problems:
# - Load balancers think it's success
# - Monitoring can't track error rates
# - Client can't branch on HTTP status
# - "msg" can change → app logic breaks`}</CodeBlock>
            <p className="text-[14px] text-[#aaaaaa] mt-2">200 for errors defeats HTTP semantics. Human-only messages break client logic when wording changes.</p>
          </>
        ),
      },
      {
        heading: "✓ Good — proper status + consistent envelope",
        tone: "green",
        content: (
          <>
            <p className="text-[14px] text-[#66bb6a] font-semibold mb-1">✅ Correct status code + machine-readable code</p>
            <CodeBlock>{`# Sold out booking:
POST /bookings
→ 409 Conflict
  { "error": {
      "code": "SEAT_UNAVAILABLE",
      "message": "VIP: 1 seat left"
    } }

# App branches on code:
if error.code == "SEAT_UNAVAILABLE":
  show_seat_picker()  # stable logic
# message can change without breaking app`}</CodeBlock>
            <p className="text-[14px] text-[#aaaaaa] mt-2">Correct status codes let load balancers, monitors, and clients all understand the response class. Machine-readable code is the stable contract; message is for humans.</p>
          </>
        ),
      },
      {
        heading: "Interview tip",
        tone: "yellow",
        content: (
          <>
            <p className="text-[15px]">Use /v1 URL versioning as the default — simple, visible, familiar to interviewers.</p>
            <TipPill>Use a stable error envelope with a machine-readable code, and version with /v1 so old clients don&apos;t break.</TipPill>
          </>
        ),
      },
      {
        heading: "Self-check",
        tone: "default",
        content: (
          <>
            <SelfCheck
              question="Why use a machine-readable error code and not just a human message?"
              answer="Human messages change — 'VIP: 1 seat left' might become 'Only 1 VIP seat remaining'. If the app branches on the message string, it breaks when the wording changes. The code (SEAT_UNAVAILABLE) is a stable contract the app can branch on safely. The message is for display only."
            />
            <SelfCheck
              question="When is a header version better than a URL version?"
              answer="Header versioning (API-Version: 2024-01-01) keeps URLs clean and avoids proliferating /v1/v2 paths. Use it in production APIs where you control the client. In an interview, default to URL versioning — it's more visible, easier to explain, and simpler to test with curl."
            />
          </>
        ),
      },
    ],
  },
  {
    id: "auth",
    number: "13",
    title: "Auth",
    subtitle: "Who are you (authn) then are you allowed (authz) — JWT, API keys, RBAC",
    diagram: {
      file: "08-auth.html",
      title: "Authentication vs authorization",
      takeaway:
        "Who are you, then are you allowed. JWT for user sessions, API keys for apps. RBAC maps roles to permissions.",
    },
    blocks: [
      {
        heading: "Architecture — authn + authz flow",
        tone: "neutral",
        content: (
          <div className="flex flex-col gap-0">
            <FlowBox label="📱 Client" color="blue" sublabel="Bearer JWT or API key" />
            <FlowArrow label="request + token" />
            <FlowBox label="🔐 Gateway / Middleware" color="orange" sublabel="1) Verify JWT (authn) → 2) Check permission (authz)" />
            <div className="mt-1 flex gap-2">
              <div className="flex flex-1 flex-col items-center gap-1">
                <span className="text-[13px] text-[#66bb6a]">✓ allowed</span>
                <FlowArrow />
                <FlowBox label="Service" color="green" />
              </div>
              <div className="flex flex-1 flex-col items-center gap-1">
                <span className="text-[13px] text-[#e57373]">✗ not allowed</span>
                <FlowArrow />
                <FlowBox label="403 Forbidden" color="red" />
              </div>
            </div>
          </div>
        ),
      },
      {
        heading: "API keys vs JWT — which to use when",
        tone: "blue",
        content: (
          <CodeBlock>{`// API keys — server-to-server / 3rd party devs
// Long random string, stored in DB
Authorization: Bearer sk_live_abc123def456...
// Server: lookup(key) → client_id, permissions
// Use for: Booking → Payment internal call
//           3rd-party developer accessing your API

// JWT — user sessions (web/mobile)
Authorization: Bearer eyJhbGciOiJIUz...
// Token contains: { user_id, role, exp }
// Server: verify signature (no DB lookup)
//         read claims from token itself
// Use for: user logs in, every subsequent request
// Works in distributed systems (stateless verify)`}</CodeBlock>
        ),
      },
      {
        heading: "RBAC — roles map to permissions",
        tone: "blue",
        content: (
          <CodeBlock>{`// Roles in JWT payload
{ "user_id": "456",
  "role": "customer",   // or venue_manager / admin
  "exp": 1716480000 }

// Two-step check on every protected endpoint:
// 1. Authentication: is the JWT valid?
verifySignature(token)   // catches tampered tokens

// 2. Authorization: does this role allow it?
customer      → GET/DELETE own bookings only
venue_manager → CRUD own events + read sales
admin         → everything`}</CodeBlock>
        ),
      },
      {
        heading: "Code — authentication vs authorization",
        tone: "blue",
        content: (
          <CodeBlock>{`// Authentication: who are you?
Authorization: Bearer <jwt>

// Authorization: are you allowed?
isMember(userId, groupId)
ownsBooking(userId, bookingId)

// Rate-limit the auth endpoints
POST /login
  max 5/min per IP        ← one machine
  max 5/min per account   ← across many IPs
→ 429 + Retry-After: 60`}</CodeBlock>
        ),
      },
      {
        heading: "Real example — Ticketmaster",
        tone: "orange",
        content: (
          <p className="text-[15px] leading-relaxed">
            You are logged in (authenticated), but <code className="font-mono text-[13px] bg-[#2a2a2a] px-1 rounded">DELETE /bookings/789</code> for a stranger&apos;s booking fails <code className="font-mono text-[13px] bg-[#2a2a2a] px-1 rounded">ownsBooking(userId, 789)</code> → 403. API keys authenticate Ticketmaster&apos;s own backend services to each other (no user context needed). JWTs authenticate the mobile user (carries user_id + role). Rate-limiting /login per IP and per account stops a botnet rotating IPs from brute-forcing passwords.
          </p>
        ),
      },
      {
        heading: "Why it matters",
        tone: "green",
        content: (
          <>
            <WhyRow icon="🔑" lead="Authentication ≠ authorization" detail="being logged in doesn't mean you can touch every resource" />
            <WhyRow icon="🛡" lead="RBAC enforces least privilege" detail="customers see only their bookings; venue managers see only their events" />
            <WhyRow icon="🔄" lead="JWT is stateless" detail="any server verifies the signature — no session DB lookup, scales horizontally" />
            <WhyRow icon="🤖" lead="Rate-limit auth endpoints" detail="bots hammer /login to guess passwords — throttle per IP and per account" />
          </>
        ),
      },
      {
        heading: "✗ Not good — authentication without authorization",
        tone: "red",
        content: (
          <>
            <p className="text-[14px] text-[#e57373] font-semibold mb-1">❌ Checking login but not ownership</p>
            <CodeBlock>{`// User is authenticated (JWT valid) but:
DELETE /bookings/789
// Server only checks: is JWT valid? → yes
// Never checks: does userId own booking 789?

// Result: any logged-in user can cancel
// any other user's booking
// IDOR vulnerability (insecure direct object ref)`}</CodeBlock>
            <p className="text-[14px] text-[#aaaaaa] mt-2">Authentication = who you are. Authorization = what you can do. Missing the second check is an IDOR vulnerability.</p>
          </>
        ),
      },
      {
        heading: "✓ Good — both authn and authz on every endpoint",
        tone: "green",
        content: (
          <>
            <p className="text-[14px] text-[#66bb6a] font-semibold mb-1">✅ Two-step check: verify token, then verify ownership</p>
            <CodeBlock>{`DELETE /bookings/789
Authorization: Bearer <jwt>

// Step 1: Authentication
user = verifyJWT(token)       // who are you?
if !user: return 401

// Step 2: Authorization
booking = getBooking(789)
if booking.user_id != user.id:
  return 403                  // not your booking

// Only now: proceed with deletion`}</CodeBlock>
            <p className="text-[14px] text-[#aaaaaa] mt-2">Every protected endpoint runs both steps. 401 = not logged in. 403 = logged in but not allowed.</p>
          </>
        ),
      },
      {
        heading: "Interview tip",
        tone: "yellow",
        content: (
          <>
            <p className="text-[15px]">Name both layers: authn (JWT validates who), authz (ownership check says what).</p>
            <TipPill>Authentication says who you are; authorization says what you&apos;re allowed to do — both happen on every protected endpoint.</TipPill>
          </>
        ),
      },
      {
        heading: "Self-check",
        tone: "default",
        content: (
          <>
            <SelfCheck
              question="JWT vs API keys — when to use which?"
              answer="JWT for user sessions: stateless (no DB lookup to verify), carries user_id + role in the token itself, works across distributed servers, expires. API keys for server-to-server or third-party developer access: long-lived, stored in DB, looked up on each request, easy to revoke per key. Use API keys when there's no user session context — a backend service calling your API, or a developer building an integration."
            />
            <SelfCheck
              question="What is an IDOR vulnerability?"
              answer="Insecure Direct Object Reference — when a server checks authentication (is the token valid?) but skips authorization (does this user own the resource?). Example: DELETE /bookings/789 accepts any valid JWT without checking booking.user_id == request.user_id. Any logged-in user can cancel anyone else's booking. Fix: always check ownership after verifying the token."
            />
          </>
        ),
      },
    ],
  },
  {
    id: "rate-limiting",
    number: "14",
    title: "Rate limiting",
    subtitle: "Gateway enforces limits — services stay safe from bots and retry storms",
    diagram: {
      file: "09-rate-limiting.html",
      title: "Rate limiting",
      takeaway:
        "Limit per user, per IP, or per endpoint. Over the limit, return 429.",
    },
    blocks: [
      {
        heading: "Architecture",
        tone: "neutral",
        content: (
          <div className="flex flex-col gap-0">
            <FlowBox label="📱💻 Clients" color="blue" />
            <FlowArrow />
            <FlowBox label="🛡 API Gateway" sublabel="rate limit check" color="orange" />
            <FlowFork
              leftLabel="✓ under limit"
              leftContent={
                <div className="flex flex-col items-center gap-1 w-full">
                  <FlowBox label="📅 Booking Service" color="green" />
                  <FlowArrow />
                  <FlowBox label="🎟 Event Service" color="green" />
                </div>
              }
              rightLabel="✗ over limit"
              rightContent={
                <FlowBox
                  label={<><span className="text-[#e57373] font-black text-[16px]">429</span><br /><span className="text-[12px]">Too Many Requests</span></>}
                  color="red"
                />
              }
            />
          </div>
        ),
      },
      {
        heading: "Three limit types with numbers",
        tone: "orange",
        content: (
          <>
            <StatRow stat="1,000" unit="/ hour" label={<><strong>Per user</strong> — authenticated, keyed on user ID</>} tag="authenticated" tagColor="blue" />
            <StatRow stat="100" unit="/ hour" label={<><strong>Per IP</strong> — unauthenticated, browse / search</>} tag="unauthenticated" tagColor="red" />
            <StatRow stat="10" unit="/ min" label={<><strong>Per endpoint</strong> — POST /bookings, anti-scalping</>} tag="anti-scalping" tagColor="green" />
          </>
        ),
      },
      {
        heading: "429 response",
        tone: "red",
        content: (
          <CodeBlock>{`HTTP/1.1 429 Too Many Requests
Retry-After: 60
X-RateLimit-Limit: 1000
X-RateLimit-Remaining: 0
X-RateLimit-Reset: 1716480000

{ "error": "rate_limit_exceeded" }`}</CodeBlock>
        ),
      },
      {
        heading: "Real example — Ticketmaster",
        tone: "orange",
        content: (
          <p className="text-[15px] leading-relaxed">
            A bot hammering the on-sale minute gets capped per IP and per account — real fans still get through. The tight 10/min limit on <code className="font-mono text-[13px] bg-[#2a2a2a] px-1 rounded">POST /bookings</code> stops automated bulk-buying (scalping). One bad client retrying in a tight loop gets throttled, not cascaded to the booking service.
          </p>
        ),
      },
      {
        heading: "Why it matters",
        tone: "green",
        content: (
          <>
            <WhyRow icon="🛡" lead="Stops abuse" detail="bots, scrapers, credential stuffing" />
            <WhyRow icon="⚡" lead="Prevents overload" detail="one bad client can't take down the service" />
            <WhyRow icon="🎟" lead="Anti-scalping" detail="tight limit on POST /bookings slows automated bulk-buying" />
            <WhyRow icon="🤷" lead="Accidental overuse" detail="a buggy client retrying in a loop gets throttled, not cascaded" />
          </>
        ),
      },
      {
        heading: "✗ Not good — no rate limiting, single limit key",
        tone: "red",
        content: (
          <>
            <p className="text-[14px] text-[#e57373] font-semibold mb-1">❌ Per-IP only, or no limit at all</p>
            <CodeBlock>{`# Per-IP only → botnet bypass:
# 10,000 bots × 100 req/hr
# = 1,000,000 req/hr through the same IP limit

# No limit at all:
# One bot retries in a loop → DoS
# POST /bookings × ∞ → DB overloaded
# Scalpers buy all Taylor Swift tickets in ms`}</CodeBlock>
            <p className="text-[14px] text-[#aaaaaa] mt-2">Per-IP only doesn&apos;t catch distributed bots. No endpoint-specific limits let scalpers hammer booking creation.</p>
          </>
        ),
      },
      {
        heading: "✓ Good — layered limits at the gateway",
        tone: "green",
        content: (
          <>
            <p className="text-[14px] text-[#66bb6a] font-semibold mb-1">✅ Per-user + per-IP + per-endpoint at the gateway</p>
            <CodeBlock>{`// Gateway enforces all three:
user_limit:     1,000 req/hr (by user_id from JWT)
ip_limit:         100 req/hr (unauthenticated)
booking_limit:     10 req/min (POST /bookings)

// A single bad actor: hits user_limit
// A botnet: hits ip_limit per machine
// A scalping bot: hits booking_limit

// Legitimate fans: easily under all three`}</CodeBlock>
            <p className="text-[14px] text-[#aaaaaa] mt-2">Gateway-level enforcement means services never see overload. All three limits must be bypassed simultaneously — practical impossibility for real-world bots.</p>
          </>
        ),
      },
      {
        heading: "Interview tip",
        tone: "yellow",
        content: (
          <>
            <p className="text-[15px]">You don&apos;t need to design the algorithm (token bucket, sliding window). Show you know <em>where</em> it goes and <em>why</em>.</p>
            <TipPill>The gateway enforces rate limits so no single client can overwhelm the booking service — per user, per IP, and per endpoint.</TipPill>
          </>
        ),
      },
      {
        heading: "Self-check",
        tone: "default",
        content: (
          <>
            <SelfCheck
              question="Why isn't per-IP rate limiting enough on its own?"
              answer="A botnet rotates across thousands of IPs — each one stays under the per-IP limit while collectively sending millions of requests. Per-user limits catch authenticated abuse (one account hammering the API) and per-endpoint limits (e.g. 10/min on POST /bookings) catch scalping bots regardless of how many IPs they use."
            />
            <SelfCheck
              question="What should a 429 response include?"
              answer="At minimum: Retry-After (seconds until the client can try again), X-RateLimit-Limit (the ceiling), X-RateLimit-Remaining (0), and X-RateLimit-Reset (Unix timestamp when the window resets). A machine-readable error body helps clients distinguish 429 from other errors."
            />
          </>
        ),
      },
    ],
  },
  {
    id: "interview-takeaway",
    number: "15",
    title: "Interview takeaway",
    subtitle: "Spend ~5 min on API design, then move to the hard parts of the system",
    blocks: [
      {
        heading: "5-minute route",
        tone: "neutral",
        content: (
          <div className="flex flex-col gap-0">
            <FlowBox label="0:00 — Protocol: 'REST for public, gRPC internal'" color="blue" />
            <FlowArrow />
            <FlowBox label="0:30 — Key resources: POST /bookings → 201, DELETE /bookings/789 → 204" color="orange" />
            <FlowArrow />
            <FlowBox label="1:30 — Idempotency key on POST /bookings (prevents double charge)" color="orange" />
            <FlowArrow />
            <FlowBox label="2:30 — Pagination: cursor on /events list" color="orange" />
            <FlowArrow />
            <FlowBox label="3:00 — Auth: JWT + 403 for wrong owner, /v1 versioning, error envelope" color="green" />
            <FlowArrow />
            <FlowBox label="4:30 — Hand off: 'That covers API. Move to data model / scaling?'" color="blue" />
          </div>
        ),
      },
      {
        heading: "Default approach",
        tone: "neutral",
        content: (
          <div className="flex flex-col gap-0">
            <FlowBox label="1. Clarify: REST or gRPC? public or internal?" color="blue" />
            <FlowArrow />
            <FlowBox label="2. Name resources (nouns), pick HTTP verbs" color="orange" />
            <FlowArrow />
            <FlowBox label="3. Mention pagination, idempotency, errors, versioning, auth" color="green" />
            <FlowArrow />
            <FlowBox label="4. Move on — API design ≈ 5 min of a 45 min interview" color="neutral" />
          </div>
        ),
      },
      {
        heading: "What to say when asked 'anything else?'",
        tone: "orange",
        content: (
          <div className="flex flex-col gap-2 text-[15px]">
            <p>Walk the 9 principles over your own design:</p>
            <ol className="list-decimal pl-5 space-y-1 text-[14px] text-[#aaaaaa]">
              <li>Resources, not actions ✓</li>
              <li>Consistent naming ✓</li>
              <li>Least surprise (GET doesn&apos;t mutate) ✓</li>
              <li>Stateless (JWT per request) ✓</li>
              <li>Idempotency key on POST /bookings ✓</li>
              <li>Pagination on any list ✓</li>
              <li>Auth on every endpoint ✓</li>
              <li>Versioning (/v1) ✓</li>
              <li>Structured errors ✓</li>
            </ol>
          </div>
        ),
      },
      {
        heading: "Fallback answers when unsure",
        tone: "blue",
        content: (
          <CodeBlock>{`Q: REST or GraphQL?
A: "REST — it's the default. GraphQL
   only if different clients need
   different shapes from the same data."

Q: URL or header versioning?
A: "URL — /v1 is explicit and easy
   to explain. Header versioning is
   cleaner but less obvious."

Q: Offset or cursor pagination?
A: "Cursor — stabler when the list
   changes. Offset is fine for
   static data."

Q: API key or JWT?
A: "JWT for user sessions (stateless
   verify). API keys for server-to-
   server or 3rd party dev access."`}</CodeBlock>
        ),
      },
      {
        heading: "Why it matters",
        tone: "green",
        content: (
          <>
            <WhyRow icon="⏱" lead="5 minutes max" detail="API design is the front door — the system behind it is the interview" />
            <WhyRow icon="🗣" lead="Say the tradeoffs" detail="REST vs gRPC, offset vs cursor, /v1 URL vs header versioning" />
            <WhyRow icon="📐" lead="Apply principles to your design" detail="show systematic thinking, not memorized lists" />
            <WhyRow icon="⚖️" lead="Judgment over perfection" detail="consistent + predictable + stateless + safe-to-retry covers 90% of cases" />
          </>
        ),
      },
      {
        heading: "✗ Not good — spending 20 min on API design",
        tone: "red",
        content: (
          <>
            <p className="text-[14px] text-[#e57373] font-semibold mb-1">❌ Enumerating every status code, every field, every endpoint</p>
            <CodeBlock>{`# Candidate spends 20 min defining:
GET /events
GET /events/{id}
GET /events/{id}/tickets
GET /events/{id}/tickets/{ticketId}
POST /events/{id}/bookings
PUT /bookings/{id}
PATCH /bookings/{id}
DELETE /bookings/{id}
...

# 20 min on this = no time for:
# - capacity estimation
# - database design
# - scalability bottlenecks
# That's where the interview lives`}</CodeBlock>
            <p className="text-[14px] text-[#aaaaaa] mt-2">Most interviewers care more about system scalability than API completeness. Spending too long on APIs is a common failure mode.</p>
          </>
        ),
      },
      {
        heading: "✓ Good — 5 min, show judgment, move on",
        tone: "green",
        content: (
          <>
            <p className="text-[14px] text-[#66bb6a] font-semibold mb-1">✅ Cover the signal topics and transition</p>
            <CodeBlock>{`// 5-minute coverage:
// 1. Protocol: REST for public
// 2. Key resources: /events, /bookings
//    POST /events/123/bookings → 201
//    DELETE /bookings/789 → 204
// 3. Idempotency key on POST /bookings
// 4. Cursor pagination on /events
// 5. JWT auth, 403 for unauthorized
// 6. /v1 versioning

// Then: "Should we move to system
// design? I want to make sure we cover
// the scaling challenges."`}</CodeBlock>
            <p className="text-[14px] text-[#aaaaaa] mt-2">Hit the signal topics (idempotency, pagination, auth, versioning), then explicitly move on. The interviewer is waiting for the hard systems questions.</p>
          </>
        ),
      },
      {
        heading: "Interview tip",
        tone: "yellow",
        content: (
          <>
            <p className="text-[15px]">Default to REST. Apply the 9 principles to your design as you describe it.</p>
            <TipPill>Default to REST. Spend about 5 minutes on API design, then move to the hard parts of the system.</TipPill>
          </>
        ),
      },
      {
        heading: "Self-check",
        tone: "default",
        content: (
          <>
            <SelfCheck
              question="What do you say first, next, and last in the API design step?"
              answer="First (1 min): state the protocol — 'I'll default to REST for the public API; gRPC for internal service calls.' Next (3 min): name the key resources and their HTTP verbs — POST /bookings → 201, DELETE /bookings/789 → 204. Mention one idempotency key on the POST. Next (1 min): call out pagination on any list, JWT auth, 403 for unauthorized access, /v1 versioning, structured error envelope. Last: explicitly hand off — 'That covers the API surface. Want to move to data modeling / scaling?'"
            />
          </>
        ),
      },
    ],
  },

  // ── 16 · Real-time: WebSocket & SSE ──────────────────────────
  {
    id: "realtime-websocket-sse",
    number: "16",
    title: "Real-time updates",
    subtitle: "Signal: interviewer says 'live', 'instant', 'push', 'notifications' — switch from request-response",
    blocks: [
      {
        heading: "When to switch from REST to real-time",
        tone: "neutral",
        content: (
          <div className="flex flex-col gap-1">
            <p className="text-[13px] text-[#aaaaaa] mb-1">Trigger words that signal real-time:</p>
            <div className="flex flex-wrap gap-2 mb-3">
              {["live seat map", "instant notifications", "chat", "live score", "push updates", "real-time feed"].map(w => (
                <span key={w} style={{background: "#1e1535", border: "1px solid #a78bfa", color: "#a78bfa", borderRadius: 12, padding: "3px 10px", fontSize: 13, fontWeight: 600}}>{w}</span>
              ))}
            </div>
            <p className="text-[13px] text-[#aaaaaa]">REST is pull (client asks). Real-time is push (server sends). When a user needs to see changes without polling, use WebSocket or SSE.</p>
          </div>
        ),
      },
      {
        heading: "WebSocket vs SSE — which to use",
        tone: "neutral",
        content: (
          <div className="overflow-x-auto rounded-lg border border-[#3a3a3a]" style={{fontSize: 13}}>
            <table style={{width: "100%", borderCollapse: "collapse", color: "#f0f0f0"}}>
              <thead>
                <tr style={{background: "#2a2a2a", textAlign: "left"}}>
                  <th style={{padding: "8px 10px", borderBottom: "1px solid #3a3a3a", color: "#aaaaaa", fontWeight: 700}}>Factor</th>
                  <th style={{padding: "8px 10px", borderBottom: "1px solid #3a3a3a", color: "#64a0e8", fontWeight: 700}}>WebSocket</th>
                  <th style={{padding: "8px 10px", borderBottom: "1px solid #3a3a3a", color: "#66bb6a", fontWeight: 700}}>SSE</th>
                </tr>
              </thead>
              <tbody>
                <tr style={{borderBottom: "1px solid #2a2a2a"}}>
                  <td style={{padding: "8px 10px", color: "#aaaaaa"}}>Direction</td>
                  <td style={{padding: "8px 10px"}}>Bidirectional (full-duplex)</td>
                  <td style={{padding: "8px 10px"}}>Server → client only</td>
                </tr>
                <tr style={{borderBottom: "1px solid #2a2a2a"}}>
                  <td style={{padding: "8px 10px", color: "#aaaaaa"}}>Protocol</td>
                  <td style={{padding: "8px 10px"}}>ws:// / wss://</td>
                  <td style={{padding: "8px 10px"}}>HTTP (EventSource)</td>
                </tr>
                <tr style={{borderBottom: "1px solid #2a2a2a"}}>
                  <td style={{padding: "8px 10px", color: "#aaaaaa"}}>Use for</td>
                  <td style={{padding: "8px 10px"}}>Chat, collaborative editing, live games</td>
                  <td style={{padding: "8px 10px"}}>Notifications, live scoreboards, feed updates</td>
                </tr>
                <tr style={{borderBottom: "1px solid #2a2a2a"}}>
                  <td style={{padding: "8px 10px", color: "#aaaaaa"}}>Reconnect</td>
                  <td style={{padding: "8px 10px"}}>Manual</td>
                  <td style={{padding: "8px 10px"}}>Automatic (browser built-in)</td>
                </tr>
                <tr>
                  <td style={{padding: "8px 10px", color: "#aaaaaa"}}>Complexity</td>
                  <td style={{padding: "8px 10px"}}>Higher</td>
                  <td style={{padding: "8px 10px"}}>Lower — works over plain HTTP/2</td>
                </tr>
              </tbody>
            </table>
          </div>
        ),
      },
      {
        heading: "Code — WebSocket (chat / seat map)",
        tone: "blue",
        content: (
          <CodeBlock>{`// Client connects once, sends + receives
const ws = new WebSocket(
  "wss://api.ticketmaster.com/events/123/seats"
);

// Server pushes seat availability updates
ws.onmessage = ({ data }) => {
  const { seatId, status } = JSON.parse(data);
  updateSeatMap(seatId, status);  // live UI update
};

// Client sends a seat selection
ws.send(JSON.stringify({
  action: "hold", seatId: "A14"
}));`}</CodeBlock>
        ),
      },
      {
        heading: "Code — SSE (notifications / live feed)",
        tone: "blue",
        content: (
          <CodeBlock>{`// Client subscribes — HTTP GET, server streams
const es = new EventSource(
  "/notifications?user_id=456"
);

es.onmessage = ({ data }) => {
  const event = JSON.parse(data);
  showToast(event.message);
};

// Server sends events (plain HTTP response):
// data: {"type":"BOOKING_CONFIRMED","booking_id":"789"}
//
// Connection drops → browser auto-reconnects
// Last-Event-ID header resumes from last seen`}</CodeBlock>
        ),
      },
      {
        heading: "Real example — Ticketmaster",
        tone: "orange",
        content: (
          <p className="text-[15px] leading-relaxed">
            The live seat map (holds expire, seats release) needs real-time push — WebSocket, because the client also sends seat selection events. Booking confirmation notifications (server → client only) use SSE — simpler, auto-reconnects, works through HTTP proxies. The interviewer saying &ldquo;seats update in real time&rdquo; is the signal to switch from REST to WebSocket.
          </p>
        ),
      },
      {
        heading: "✗ Not good — polling for real-time data",
        tone: "red",
        content: (
          <>
            <p className="text-[14px] text-[#e57373] font-semibold mb-1">❌ Client polls every second for seat availability</p>
            <CodeBlock>{`// Every 1 second:
setInterval(() => {
  fetch("/events/123/seats")     // new HTTP request
    .then(r => r.json())
    .then(seats => updateMap(seats));
}, 1000);

// 50,000 users × 1 req/sec
// = 50,000 GET /seats per second
// 95% return unchanged data
// Server under load doing nothing useful`}</CodeBlock>
            <p className="text-[14px] text-[#aaaaaa] mt-2">Polling at scale wastes server resources. Most responses carry no new data. WebSocket or SSE delivers updates only when something actually changes.</p>
          </>
        ),
      },
      {
        heading: "✓ Good — push on change",
        tone: "green",
        content: (
          <>
            <p className="text-[14px] text-[#66bb6a] font-semibold mb-1">✅ WebSocket: server pushes only changed seats</p>
            <CodeBlock>{`// One WebSocket per user
// Server emits only when a seat changes:
{
  "seatId": "A14",
  "status": "held",
  "expires_at": 1716480090
}

// 50,000 users, seat changes = rare events
// Server sends a few hundred messages/sec
// vs 50,000 GET requests/sec with polling`}</CodeBlock>
            <p className="text-[14px] text-[#aaaaaa] mt-2">Push reduces server load dramatically — one connection per user, messages only on change instead of on a timer.</p>
          </>
        ),
      },
      {
        heading: "Interview tip",
        tone: "yellow",
        content: (
          <>
            <p className="text-[15px]">When the interviewer mentions real-time, name the trigger and pick the right transport.</p>
            <TipPill>WebSocket for bidirectional (chat, seat map). SSE for server-push-only (notifications, feeds). Both avoid the polling tax.</TipPill>
          </>
        ),
      },
      {
        heading: "Self-check",
        tone: "default",
        content: (
          <>
            <SelfCheck
              question="Why is SSE simpler than WebSocket for notifications?"
              answer="SSE is a plain HTTP response that streams events. The browser's EventSource handles reconnection automatically, works through HTTP/2 multiplexing, and doesn't need a separate protocol upgrade. WebSocket needs a custom protocol (ws://) and manual reconnection logic. For one-way server push, SSE is less infrastructure."
            />
            <SelfCheck
              question="What word from the interviewer tells you to use real-time?"
              answer="'Live', 'instant', 'push', 'notifications', 'real-time', or 'without polling'. Also: 'users see each other's changes', 'seat map updates as others book', 'chat'. These all require a persistent connection rather than request-response."
            />
          </>
        ),
      },
    ],
  },
];
