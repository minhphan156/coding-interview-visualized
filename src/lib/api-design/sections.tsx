// Live-update workflow: to add one concept during a study call, append one
// object to `apiDesignSections` below. If that concept has a diagram, copy
// the HTML file into public/system-design/api-design/diagrams/ first and
// point `diagram.file` at that filename. Reload the page to see the new
// section. Do not reorder existing ids — jump-nav chips use them.

import type { ReactNode } from "react";

export type ApiDesignDiagram = {
  file: string;
  title: string;
  takeaway: string;
};

export type ApiDesignSection = {
  id: string;
  kicker: string;
  title: string;
  diagram?: ApiDesignDiagram;
  body: ReactNode;
};

export function CodeBlock({ children }: { children: string }) {
  return (
    <span className="mt-4 block max-w-full overflow-x-auto rounded-lg border border-border bg-muted/40 px-3 py-3 font-mono text-sm leading-6 text-foreground">
      <code className="whitespace-pre">{children}</code>
    </span>
  );
}

export function Callout({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <aside className="mt-4 rounded-lg border border-violet-400/40 bg-violet-400/10 px-4 py-3">
      <p className="text-sm font-semibold tracking-wide text-violet-300 uppercase">
        {label}
      </p>
      <div className="mt-2 text-lg leading-8">{children}</div>
    </aside>
  );
}

export function SelfCheck({
  question,
  answer,
}: {
  question: string;
  answer: ReactNode;
}) {
  return (
    <details className="mt-4 rounded-lg border border-border bg-card px-4 py-3">
      <summary className="cursor-pointer text-lg font-medium leading-8">
        Self-check: {question}
      </summary>
      <div className="mt-3 text-lg leading-8 text-muted-foreground">{answer}</div>
    </details>
  );
}

export const apiDesignSections: ApiDesignSection[] = [
  {
    id: "rpc-vs-rest",
    kicker: "Where each protocol lives",
    title: "RPC vs REST: where each one lives",
    diagram: {
      file: "03-rpc-grpc.html",
      title: "REST outside, gRPC inside",
      takeaway:
        "Phone talks REST to the booking service. Inside, booking talks gRPC to ticket and payment services.",
    },
    body: (
      <>
        <p>
          Start with one booking flow. The phone talks to the first server —
          the Booking Service — over REST. Inside the data center, Booking
          talks to Ticket / Inventory and to Payment over gRPC.
        </p>
        <CodeBlock>{`Phone
  → REST → Booking Service
             (first server)

Inside:
  Booking → gRPC → Ticket / Inventory
  Booking → gRPC → Payment`}</CodeBlock>
        <p className="mt-4">
          REST names <strong>things</strong> (nouns / resources). The HTTP
          method is the verb.
        </p>
        <CodeBlock>{`GET  /events/123
POST /events/123/bookings
GET  /events/123/tickets`}</CodeBlock>
        <p className="mt-4">
          RPC names <strong>actions</strong> (verbs / functions). The call
          looks like a function in code.
        </p>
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
        <Callout label="Interview sentence">
          REST for the public API, gRPC for internal service-to-service
          communication.
        </Callout>
      </>
    ),
  },
  {
    id: "proto-contract",
    kicker: "Shared schema",
    title: "The shared contract: .proto",
    body: (
      <>
        <p>
          Before either service is deployed, both sides share one contract:
          a <code className="font-mono text-base">.proto</code> file. It
          defines the function names and the payload shape. Each side
          generates typed code from that file. If the two sides disagree, the
          mismatch is caught at build time, not in production.
        </p>
        <p className="mt-4">
          The payload is also smaller. Protobuf is binary. JSON is text, and
          JSON repeats field names on the wire. Protobuf sends field numbers
          and values, so the same booking is lighter.
        </p>
        <CodeBlock>{`service TicketService {
  rpc GetEvent(...)
    returns (...);
  rpc CreateBooking(...)
    returns (...);
}`}</CodeBlock>
        <p className="mt-4">
          gRPC originally stood for{" "}
          <strong>Google Remote Procedure Call</strong>. Versus REST: gRPC
          looks like a function call in code. REST looks like a URL plus an
          HTTP method.
        </p>
        <SelfCheck
          question="Where does a .proto mismatch show up?"
          answer="At build time, when generated client and server code no longer agree — not after the services are already talking in production."
        />
      </>
    ),
  },
  {
    id: "http2-multiplexing",
    kicker: "One connection, many streams",
    title: "HTTP/2 multiplexing: one connection, many streams",
    body: (
      <>
        <p>
          Accurate version: REST over HTTP and gRPC over HTTP/2 can{" "}
          <strong>both</strong> reuse one connection and one handshake. The
          win is not “HTTP/2 opens fewer connections.”
        </p>
        <p className="mt-4">
          The difference is what happens on that connection. HTTP/1.1
          requests on a connection go essentially one at a time. The next
          request waits. That wait is head-of-line blocking. HTTP/2 carries
          many concurrent request/response <strong>streams</strong> over the
          same connection.
        </p>
        <p className="mt-4">
          Example: the booking call and browsing other shows can flow at the
          same time over one connection. On HTTP/1.1 those two would queue
          behind each other.
        </p>
        <SelfCheck
          question="Does HTTP/2 win because it opens fewer connections?"
          answer="No. Both can reuse one connection. HTTP/2 wins because many streams share that connection concurrently instead of queueing."
        />
      </>
    ),
  },
  {
    id: "resources-not-actions",
    kicker: "Principle 1",
    title: "Principle 1: resources, not actions",
    diagram: {
      file: "04-api-principles.html",
      title: "9 API principles",
      takeaway:
        "Name the thing that exists. Let the HTTP method be the verb. Apply the list out loud; do not recite it.",
    },
    body: (
      <>
        <p>
          If the URL is a verb, stop. Name the resource. The method is
          already the verb: GET reads, POST creates, DELETE removes.
        </p>
        <p className="mt-4 font-medium">Bad — actions in the path:</p>
        <CodeBlock>{`POST /bookTicket
POST /processPayment
GET  /getUserBookings`}</CodeBlock>
        <p className="mt-4 font-medium">Good — things in the path:</p>
        <CodeBlock>{`POST /bookings
POST /payments
GET  /users/456/bookings`}</CodeBlock>
        <p className="mt-4">
          Predictability: once you have seen{" "}
          <code className="font-mono text-base">/events/123</code>, you can
          guess{" "}
          <code className="font-mono text-base">/events/123/tickets</code>.
        </p>
        <SelfCheck
          question="Rewrite POST /cancelBooking"
          answer={
            <>
              <code className="font-mono text-base">
                DELETE /bookings/{"{id}"}
              </code>
              . Cancel is the action; the booking is the resource. DELETE
              removes it.
            </>
          }
        />
      </>
    ),
  },
  {
    id: "idempotency-keys",
    kicker: "Principle 5",
    title: "Principle 5: make retries safe (idempotency keys)",
    diagram: {
      file: "06-idempotency-keys.html",
      title: "Idempotency keys",
      takeaway:
        "Same key, same result. A retry with the same key returns the original booking and does not charge twice.",
    },
    body: (
      <>
        <p>
          Timeline from the call: you tap Buy for 2 VIP tickets, $200.
        </p>
        <ol className="mt-4 list-decimal space-y-2 pl-6">
          <li>
            Phone sends{" "}
            <code className="font-mono text-base">
              POST /events/123/bookings
            </code>{" "}
            with{" "}
            <code className="font-mono text-base">
              Idempotency-Key: abc-123
            </code>
            .
          </li>
          <li>Server books the seats and charges the card.</li>
          <li>
            The response is lost. The phone times out. It does not know if
            the buy worked.
          </li>
          <li>
            Phone retries with the <strong>same</strong> key{" "}
            <code className="font-mono text-base">abc-123</code>.
          </li>
          <li>
            Server returns the same booking. No second charge.
          </li>
        </ol>
        <p className="mt-4">
          Without the key, that retry is a second POST. Result: double
          booking and double charge.
        </p>
        <p className="mt-4">
          Rule: <strong>same key, same result</strong>. Generate the key
          once per Buy tap, not once per retry. A new purchase gets a new
          key. Stripe does this for payment retries.
        </p>
        <p className="mt-4 font-medium">
          Server logic — check the store first:
        </p>
        <CodeBlock>{`if store.has(key):
  return store.get(key)
  # already done: return the
  # saved booking, do no work

result = book_and_charge(...)
store.put(key, result)
return result`}</CodeBlock>
        <p className="mt-4">
          <code className="font-mono text-base">store.has(key)</code> asks:
          have I seen this exact purchase attempt before? If yes,{" "}
          <code className="font-mono text-base">store.get(key)</code>{" "}
          returns the saved result. The booking and charge do not run a
          second time.
        </p>
        <p className="mt-4">
          GET, PUT, and DELETE are <strong>naturally idempotent</strong> —
          repeating them lands in the same final state, so they need no
          key. GET only reads. PUT sets the full state to the same value.
          DELETE leaves the thing deleted. POST is the problem case:
          repeating it creates another booking or payment. That is why
          POST booking/payment gets the key.
        </p>
        <SelfCheck
          question="Is the key per user, or per event?"
          answer="Neither. The key is per purchase attempt — one tap of Buy. Retries of that attempt reuse the same key. Buying again later, even the same user for the same event, is a new purchase and needs a new key. A per-user-plus-event key would block you from ever buying twice."
        />
        <Callout label="Trap">
          RPC looks like a local function, but the call still crosses a
          network. Timeout, retry, and idempotency still apply.
        </Callout>
      </>
    ),
  },

  {
    id: "nine-principles",
    kicker: "Principles 1-9",
    title: "The 9 principles: code + real example",
    body: (
      <>
        <p>
          Each principle with a short snippet and a Ticketmaster-style
          use case. Apply them out loud in the interview; do not recite
          the list.
        </p>
        {[
          {
            n: "1. Resources, not actions",
            code: "POST /bookings\nDELETE /bookings/789",
            ex: "Buying creates a booking resource. Cancelling deletes it. No /bookTicket or /cancelBooking verbs in the path.",
          },
          {
            n: "2. Be consistent everywhere",
            code: "GET /events?status=onsale\nGET /bookings?status=paid",
            ex: "Same filter name status on every list. If events used status and bookings used state, every client has to memorize both.",
          },
          {
            n: "3. Least surprise",
            code: "GET /events/123  -> 200\nGET never charges a card",
            ex: "A fan refreshing the event page must never change data. GET only reads; a 200 means it worked, not an error in disguise.",
          },
          {
            n: "4. Keep it stateless",
            code: "GET /bookings/789\nAuthorization: Bearer <jwt>",
            ex: "Each request carries its own auth token, so any server can answer. No server remembers your last request, so scaling is just adding servers.",
          },
          {
            n: "5. Make retries safe",
            code: "POST /events/123/bookings\nIdempotency-Key: abc-123",
            ex: "The $200 example above: response lost, phone retries with the same key, same booking returned, no second charge.",
          },
          {
            n: "6. Paginate anything that grows",
            code: "GET /events?limit=20\n&cursor=evt_9021",
            ex: "Searching 5 million events returns 20 at a time with a cursor for the next page, not one giant response that times out.",
          },
          {
            n: "7. Secure by default",
            code: "DELETE /bookings/789\n-> 403 if not your booking",
            ex: "Every endpoint needs auth unless deliberately public. You can cancel your own booking, never a stranger's. Detail in the Auth section below.",
          },
          {
            n: "8. Evolve without breaking clients",
            code: "GET /v1/events/123\n// add field: doors_at",
            ex: "Old app versions stay installed for years. Adding a new field is safe; renaming price to cost breaks every old app, so that needs /v2.",
          },
          {
            n: "9. Make errors actionable",
            code: '{ "error": {\n  "code": "SEAT_UNAVAILABLE",\n  "message": "VIP: 1 seat left"\n} }',
            ex: "The app reads the code and shows the seat picker again. The human message can change; the code is the stable contract.",
          },
        ].map((item) => (
          <div key={item.n} className="mt-6">
            <h3 className="text-xl font-semibold">{item.n}</h3>
            <CodeBlock>{item.code}</CodeBlock>
            <p className="mt-3">{item.ex}</p>
          </div>
        ))}
      </>
    ),
  },
  {
    id: "rest-resources",
    kicker: "Diagram tour",
    title: "REST resources deep-dive",
    diagram: {
      file: "01-rest-resources.html",
      title: "REST = things",
      takeaway:
        "Resources are plural nouns. Methods are the verbs. GET, PUT, and DELETE are idempotent; POST is not.",
    },
    body: (
      <p>
        REST models things: events, venues, tickets, bookings. Paths use
        plural nouns. GET reads, POST creates, PUT replaces, PATCH updates,
        DELETE removes. GET, PUT, and DELETE leave the server in the same
        state if you repeat them; POST does not.
        <CodeBlock>{`GET    /events/123
POST   /events/123/bookings
DELETE /bookings/789`}</CodeBlock>
        Example: a fan opens the event page (GET), buys two seats (POST
        creates the booking), then cancels before the show (DELETE).
      </p>
    ),
  },
  {
    id: "graphql",
    kicker: "Diagram tour",
    title: "GraphQL",
    diagram: {
      file: "02-graphql.html",
      title: "GraphQL",
      takeaway:
        "One endpoint. The client asks for exact fields. Watch the N+1 query problem.",
    },
    body: (
      <p>
        GraphQL uses one endpoint. The client names the fields it wants, so
        a phone and a dashboard can share a schema without over-fetching.
        Nested fields can explode into N+1 database queries unless you
        batch them.
        <CodeBlock>{`query {
  event(id: "123") {
    name
    venue { name }
    tickets { section price }
  }
}`}</CodeBlock>
        Example: the phone asks for name + venue + ticket prices in one
        query. The dashboard asks for more fields from the same endpoint.
      </p>
    ),
  },
  {
    id: "pagination-filtering",
    kicker: "Diagram tour",
    title: "Pagination and filtering",
    diagram: {
      file: "05-pagination-filtering.html",
      title: "Pagination and filtering",
      takeaway:
        "Offset is simple and can skip or repeat rows. Cursor is stabler. Filter and sort with query params.",
    },
    body: (
      <p>
        Any list that can grow needs pagination. Offset (
        <code className="font-mono text-base">?offset=20&limit=10</code>) is
        easy and can drift when rows are inserted. A cursor points at the
        last row you saw. Filters and sorts stay in query params, with the
        Filters and sorts stay in query params, with the
        same names on every endpoint.
        <CodeBlock>{`GET /events?city=SanJose
  &sort=date
  &limit=20&cursor=evt_9021`}</CodeBlock>
        Example: scrolling San Jose shows loads 20 at a time. A new show
        added mid-scroll does not make you see the same event twice.
      </p>
    ),
  },
  {
    id: "errors-versioning",
    kicker: "Diagram tour",
    title: "Errors and versioning",
    diagram: {
      file: "07-errors-versioning.html",
      title: "Errors and versioning",
      takeaway:
        "Same error envelope everywhere. 4xx is the client, 5xx is the server. Version with /v1 or a header.",
    },
    body: (
      <p>
        Return one error shape: a machine-readable code plus a human
        message. 4xx means the caller got it wrong; 5xx means the server
        failed. For versions,{" "}
        <code className="font-mono text-base">/v1/...</code> is the easy
        interview default; a version header keeps URLs clean.
        <CodeBlock>{`404 { "error": {
  "code": "EVENT_NOT_FOUND",
  "message": "No event 999"
} }`}</CodeBlock>
        Example: a shared link to a deleted event returns 404 with a code
        the app turns into a friendly this-show-is-gone screen.
      </p>
    ),
  },
  {
    id: "auth",
    kicker: "Diagram tour",
    title: "Auth",
    diagram: {
      file: "08-auth.html",
      title: "Authentication vs authorization",
      takeaway:
        "Who are you, then are you allowed. JWT for user sessions, API keys for apps. RBAC maps roles to permissions.",
    },
    body: (
      <>
      <p>
        Authentication asks who you are. Authorization asks whether that
        caller may do this action on this resource. JWTs carry user context
        for web and mobile sessions. API keys identify applications. RBAC
        gives a customer their own bookings and a venue manager their
        events.
        <CodeBlock>{`// Authentication: who are you?
Authorization: Bearer <jwt>

// Authorization: are you allowed?
isMember(userId, groupId)
ownsBooking(userId, bookingId)`}</CodeBlock>
        Example: you are logged in (authenticated), but cancelling a
        a stranger booking fails the ownership check (not authorized).
        Same shape for groups: logged in is not the same as member.
      </p>
      <p className="mt-4">
        Why rate-limit the membership / permission check itself? Because
        bots hammer it: guessing which users belong to which group
        (enumeration), probing for a way in, and burning server work on
        every check. It is the same idea as throttling the login page
        against brute-force password guessing.
      </p>
      <CodeBlock>{`POST /login
  max 5/min per IP
  max 5/min per account
-> 429 + Retry-After: 60`}</CodeBlock>
      <p className="mt-4">
        Key the cap both ways. Per IP address catches one machine
        hammering. Per user ID catches one account being abused across
        many IPs. Per API key does the same for app-to-app traffic.
        Example: a botnet rotating IPs still hits the per-account cap;
        one office IP with many real users is why the per-user cap
        exists alongside it.
      </p>
      </>
    ),
  },
  {
    id: "rate-limiting",
    kicker: "Diagram tour",
    title: "Rate limiting",
    diagram: {
      file: "09-rate-limiting.html",
      title: "Rate limiting",
      takeaway:
        "Limit per user, per IP, or per endpoint. Over the limit, return 429.",
    },
    body: (
      <p>
        Cap requests so one client cannot flood the API. Typical buckets:
        per authenticated user, per IP for anonymous traffic, and tighter
        per-endpoint limits on booking. When the cap is hit, return{" "}
        <code className="font-mono text-base">429 Too Many Requests</code>.
        <CodeBlock>{`POST /bookings
-> 429 Too Many Requests
Retry-After: 30`}</CodeBlock>
        Example: a bot hammering the on-sale minute gets capped per IP
        and per account, so real fans still get through.
      </p>
    ),
  },
  {
    id: "interview-takeaway",
    kicker: "Close",
    title: "Interview takeaway",
    body: (
      <Callout label="Default">
        Default to REST. Spend about 5 minutes on API design, then move to
        the hard parts of the system.
      </Callout>
    ),
  },
];
