// Pure fake-backend logic for Group A API-design simulators:
// A1 API types (REST vs RPC vs GraphQL), A2 gRPC/.proto/HTTP2,
// A3 GraphQL fields + N+1, A4 real-time (polling vs SSE vs WebSocket).
// No React here — every number the phone shows is computed by these
// functions so the same logic can be unit-tested in Node.

export type PlannedCall = {
  method: string;
  path: string;
  requestBody?: Record<string, unknown> | string;
  status: number;
  responseBody: Record<string, unknown>;
  note: string;
};

/** UTF-8 byte size of a JSON payload — what actually crosses the wire. */
export function byteSize(value: unknown): number {
  return new TextEncoder().encode(JSON.stringify(value) ?? "").length;
}

function callBytes(call: PlannedCall): number {
  return (
    byteSize(call.responseBody) +
    (call.requestBody === undefined ? 0 : byteSize(call.requestBody))
  );
}

// ---------------------------------------------------------------- A1
export type ApiStyle = "rest" | "rpc" | "graphql";

/** The one screen every style must render: event + venue + my status. */
export const SCREEN = {
  eventName: "Neon Skyline Live",
  eventDate: "2026-12-25",
  venueName: "Harbor Arena",
  bookingStatus: "confirmed",
};

/** Fields the screen actually needs, as dotted paths. */
export const NEEDED_FIELDS = [
  "event.name",
  "event.date",
  "venue.name",
  "booking.status",
];

const FULL_EVENT = {
  id: 123,
  name: SCREEN.eventName,
  date: SCREEN.eventDate,
  venue_id: 9,
  price_cents: 10000,
  capacity: 800,
  description:
    "A late-night synthwave set with a full light rig, two openers, and a " +
    "rooftop afterparty. Doors at 20:00, headliner at 22:30 sharp.",
  organizer: "Skyline Presents LLC",
  organizer_contact: "booking@skyline-presents.example",
  tags: ["synthwave", "live", "18+"],
  created_at: "2026-11-02T10:00:00Z",
  updated_at: "2026-12-18T09:41:00Z",
};

const FULL_VENUE = {
  id: 9,
  name: SCREEN.venueName,
  city: "San Jose",
  address: "1 Harbor Way",
  capacity: 800,
  parking: "Garage B, $15 flat after 18:00",
  accessibility: "Step-free entry on the north side",
  timezone: "America/Los_Angeles",
};

const FULL_BOOKING = {
  id: 77,
  event_id: 123,
  user_id: 42,
  seat: "A12",
  status: SCREEN.bookingStatus,
  total_cents: 10000,
  purchased_at: "2026-12-01T18:22:00Z",
  refund_policy: "Full refund until 48h before doors",
};

export type ApiTypePlan = {
  style: ApiStyle;
  calls: PlannedCall[];
  totalBytes: number;
  /** Returned fields the screen never renders. */
  overFetchFields: string[];
};

export function planApiTypes(style: ApiStyle): ApiTypePlan {
  if (style === "rest") {
    const calls: PlannedCall[] = [
      {
        method: "GET",
        path: "/events/123",
        status: 200,
        responseBody: { ...FULL_EVENT },
        note: "REST returns the whole event resource — description, organizer, tags and all — though the screen needs only name + date.",
      },
      {
        method: "GET",
        path: "/venues/9",
        status: 200,
        responseBody: { ...FULL_VENUE },
        note: "The event only carried venue_id, so a second round trip fetches the venue. Screen needs just its name.",
      },
      {
        method: "GET",
        path: "/me/bookings?event_id=123",
        status: 200,
        responseBody: { ...FULL_BOOKING },
        note: "Third round trip for my booking status. Each call waits for the previous one to learn what to ask next.",
      },
    ];
    return {
      style,
      calls,
      totalBytes: calls.reduce((sum, c) => sum + callBytes(c), 0),
      overFetchFields: [
        "event.description",
        "event.organizer",
        "event.tags",
        "event.capacity",
        "venue.address",
        "venue.parking",
        "booking.refund_policy",
        "booking.purchased_at",
      ],
    };
  }
  if (style === "rpc") {
    const calls: PlannedCall[] = [
      {
        method: "POST",
        path: "/rpc/getEventScreen",
        requestBody: { event_id: 123 },
        status: 200,
        responseBody: {
          event_name: SCREEN.eventName,
          event_date: SCREEN.eventDate,
          venue_name: SCREEN.venueName,
          booking_status: SCREEN.bookingStatus,
        },
        note: "One procedure call shaped exactly for this screen: the server did the joining, nothing extra crosses the wire.",
      },
    ];
    return {
      style,
      calls,
      totalBytes: calls.reduce((sum, c) => sum + callBytes(c), 0),
      overFetchFields: [],
    };
  }
  const query =
    "{ event(id: 123) { name date venue { name } myBooking { status } } }";
  const calls: PlannedCall[] = [
    {
      method: "POST",
      path: "/graphql",
      requestBody: { query },
      status: 200,
      responseBody: {
        data: {
          event: {
            name: SCREEN.eventName,
            date: SCREEN.eventDate,
            venue: { name: SCREEN.venueName },
            myBooking: { status: SCREEN.bookingStatus },
          },
        },
      },
      note: "One call, and the client named the exact fields — the response mirrors the query shape, nothing more.",
    },
  ];
  return {
    style,
    calls,
    totalBytes: calls.reduce((sum, c) => sum + callBytes(c), 0),
    overFetchFields: [],
  };
}

// ---------------------------------------------------------------- A2
export type ProtoField = { name: string; number: number; type: string };

export const SERVER_PROTO_FIELDS: ProtoField[] = [
  { name: "event_id", number: 1, type: "int64" },
  { name: "user_id", number: 2, type: "int64" },
];

/** Client fields; mismatch renames event_id -> eventId on the client only. */
export function clientProtoFields(mismatch: boolean): ProtoField[] {
  return SERVER_PROTO_FIELDS.map((f) =>
    mismatch && f.name === "event_id" ? { ...f, name: "eventId" } : { ...f },
  );
}

export function protoSnippet(mismatch: boolean): string {
  const field = mismatch ? "eventId" : "event_id";
  return [
    'syntax = "proto3";',
    "service EventService {",
    "  rpc GetEventScreen(GetEventScreenRequest)",
    "      returns (EventScreen);",
    "}",
    "message GetEventScreenRequest {",
    `  int64 ${field} = 1;${mismatch ? "  // client renamed!" : ""}`,
    "  int64 user_id = 2;",
    "}",
  ].join("\n");
}

export type ProtoCompat = {
  ok: boolean;
  status: number;
  unknownFields: string[];
  error: string | null;
};

/**
 * Strict (JSON-transcoding gateway) contract check: a field name the
 * server schema does not know is rejected as unknown. Note the binary
 * protobuf wire keys on field NUMBERS, so a pure rename is wire-safe
 * there — renumbering or retyping a field is the real break.
 */
export function checkProtoCompat(
  clientFields: ProtoField[],
  serverFields: ProtoField[],
): ProtoCompat {
  const known = new Set(serverFields.map((f) => f.name));
  const unknownFields = clientFields
    .map((f) => f.name)
    .filter((name) => !known.has(name));
  if (unknownFields.length > 0) {
    return {
      ok: false,
      status: 400,
      unknownFields,
      error: `unknown field "${unknownFields[0]}" in GetEventScreenRequest`,
    };
  }
  return { ok: true, status: 200, unknownFields: [], error: null };
}

export type Transport = "http1" | "http2";
export const STREAM_LATENCY_MS = 450;

export type StreamPlan = {
  transport: Transport;
  connections: number;
  handshakes: number;
  totalMs: number;
  streams: { id: number; path: string; finishMs: number }[];
};

/**
 * 4 requests, same per-request latency. HTTP/1.1 here is one keep-alive
 * connection used sequentially (head-of-line: each waits for the last).
 * HTTP/2 multiplexes 4 streams over ONE connection, finishing together.
 */
export function planStreams(transport: Transport, count = 4): StreamPlan {
  const paths = ["/events/123", "/venues/9", "/me/bookings", "/events/123/seats"];
  const streams = Array.from({ length: count }, (_, i) => ({
    id: transport === "http2" ? i * 2 + 1 : i + 1, // h2 client streams are odd
    path: paths[i % paths.length],
    finishMs:
      transport === "http2"
        ? STREAM_LATENCY_MS + i * 40 // interleaved, near-simultaneous
        : STREAM_LATENCY_MS * (i + 1), // strictly sequential
  }));
  return {
    transport,
    connections: 1,
    handshakes: 1,
    totalMs: Math.max(...streams.map((s) => s.finishMs)),
    streams,
  };
}

// ---------------------------------------------------------------- A3
export const GRAPHQL_EVENT: Record<string, unknown> = {
  id: 123,
  name: SCREEN.eventName,
  date: SCREEN.eventDate,
  venue: SCREEN.venueName,
  price_cents: 10000,
  capacity: 800,
  description: FULL_EVENT.description,
  organizer: FULL_EVENT.organizer,
};

export const GRAPHQL_FIELDS = Object.keys(GRAPHQL_EVENT);

export function filterEventFields(
  event: Record<string, unknown>,
  picked: string[],
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(event)) {
    if (picked.includes(key)) out[key] = event[key];
  }
  return out;
}

export function graphqlQuery(picked: string[]): string {
  const ordered = GRAPHQL_FIELDS.filter((f) => picked.includes(f));
  return `{ event(id: 123) { ${ordered.join(" ")} } }`;
}

export function graphqlFieldResponse(picked: string[]): {
  query: string;
  body: Record<string, unknown>;
  bytes: number;
  fullBytes: number;
} {
  const query = graphqlQuery(picked);
  const body = { data: { event: filterEventFields(GRAPHQL_EVENT, picked) } };
  return {
    query,
    body,
    bytes: byteSize({ query }) + byteSize(body),
    fullBytes: byteSize(GRAPHQL_EVENT),
  };
}

export type EventRow = { id: number; name: string; venue_id: number };

export const EVENTS5: EventRow[] = [
  { id: 123, name: "Neon Skyline Live", venue_id: 9 },
  { id: 124, name: "Harbor Lights Jazz", venue_id: 10 },
  { id: 125, name: "Synthwave Rooftop", venue_id: 9 },
  { id: 126, name: "Analog Dreams", venue_id: 11 },
  { id: 127, name: "Midnight Frequency", venue_id: 10 },
];

export const VENUE_NAMES: Record<number, string> = {
  9: "Harbor Arena",
  10: "The Lighthouse",
  11: "Warehouse 7",
};

export type NPlusOnePlan = {
  useDataLoader: boolean;
  calls: PlannedCall[];
  totalCalls: number;
  rows: { event: string; venue: string }[];
};

/**
 * List 5 events with venue names. Naive resolvers: 1 query for events,
 * then 1 venue lookup PER event (N+1 = 6), repeats included.
 * DataLoader batches + dedupes the venue ids into ONE lookup (2 total).
 */
export function planEventVenues(useDataLoader: boolean): NPlusOnePlan {
  const rows = EVENTS5.map((e) => ({
    event: e.name,
    venue: VENUE_NAMES[e.venue_id],
  }));
  const listCall: PlannedCall = {
    method: "POST",
    path: "/graphql",
    requestBody: { query: "{ events { name venue { name } } }" },
    status: 200,
    responseBody: {
      data: { events: EVENTS5.map((e) => ({ name: e.name, venue_id: e.venue_id })) },
    },
    note: "1 query returns the 5 events. Now each event's venue resolver runs…",
  };
  if (!useDataLoader) {
    const venueCalls: PlannedCall[] = EVENTS5.map((e, i) => ({
      method: "GET",
      path: `/venues/${e.venue_id}`,
      status: 200,
      responseBody: { id: e.venue_id, name: VENUE_NAMES[e.venue_id] },
      note: `Venue lookup ${i + 1} of 5 — one per event, even though venue ${e.venue_id} may already have been fetched. This is the N+1.`,
    }));
    const calls = [listCall, ...venueCalls];
    return { useDataLoader, calls, totalCalls: calls.length, rows };
  }
  const uniqueIds = [...new Set(EVENTS5.map((e) => e.venue_id))];
  const batchCall: PlannedCall = {
    method: "GET",
    path: `/venues?ids=${uniqueIds.join(",")}`,
    status: 200,
    responseBody: {
      venues: uniqueIds.map((id) => ({ id, name: VENUE_NAMES[id] })),
    },
    note: `DataLoader collected all 5 venue ids, deduped them to ${uniqueIds.length}, and made ONE batched lookup.`,
  };
  const calls = [listCall, batchCall];
  return { useDataLoader, calls, totalCalls: calls.length, rows };
}

// ---------------------------------------------------------------- A4
export type RealtimeMode = "polling" | "sse" | "websocket";

export type SeatState = { available: number; version: number };

export const INITIAL_SEATS: SeatState = { available: 12, version: 0 };

/** Server truth after someone buys a seat. No-op when sold out. */
export function sellSeat(server: SeatState): SeatState {
  if (server.available <= 0) return server;
  return { available: server.available - 1, version: server.version + 1 };
}

export function isStale(client: SeatState, server: SeatState): boolean {
  return client.version < server.version;
}

export type PollResult = {
  client: SeatState;
  changed: boolean;
  /** A poll that learned nothing — the cost of polling. */
  wasted: boolean;
};

export function pollSeats(server: SeatState, client: SeatState): PollResult {
  const changed = isStale(client, server);
  return { client: { ...server }, changed, wasted: !changed };
}

/**
 * What a server-side sale does to the phone in each mode: SSE and
 * WebSocket push it instantly; polling hears nothing until next poll.
 */
export function applySaleToClient(
  mode: RealtimeMode,
  client: SeatState,
  serverAfterSale: SeatState,
): { client: SeatState; pushed: boolean } {
  if (mode === "polling") return { client, pushed: false };
  return { client: { ...serverAfterSale }, pushed: true };
}
