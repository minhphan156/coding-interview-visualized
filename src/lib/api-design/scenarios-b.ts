// Pure logic for API-design simulators, group B:
//   B1 resources (rewrite verb endpoints as resource + method)
//   B2 request parts (path vs query vs body vs headers, + mistakes)
//   B3 pagination (offset vs cursor under a mid-scroll insert)
//   B4 naturally idempotent methods (GET / PUT / DELETE vs POST)
//
// No React, no imports: the exact functions the phone UI calls are
// unit-tested in Node by scenarios-b.test.cjs. Every handler is a pure
// function of its input state, returning the next state plus the fake
// server's response, so the component can `await wire.fire(...)` first
// and only then apply the state change — like a real client.

export type SimResponse = {
  status: number;
  body: Record<string, unknown>;
  /** One-line teaching note shown under the response in the wire log. */
  note: string;
};

// ---------------------------------------------------------------- B1 ---
// Resources, not actions: the URL names a noun (the resource), the HTTP
// method supplies the verb. Each challenge offers one resource-shaped
// rewrite and two traps: a verb still hiding in the path, and the wrong
// method for the job.

export type RewriteChoice = {
  id: string;
  method: string;
  path: string;
  correct: boolean;
  /** HTTP status the fake router answers with for this pick. */
  status: number;
  /** Why this pick is right / what the router is teaching. */
  note: string;
};

export type RewriteChallenge = {
  id: string;
  badMethod: string;
  badPath: string;
  /** What the caller is trying to do, in plain words. */
  intent: string;
  choices: RewriteChoice[];
};

export const REWRITE_CHALLENGES: RewriteChallenge[] = [
  {
    id: "book-ticket",
    badMethod: "POST",
    badPath: "/bookTicket",
    intent: "Create a booking for a ticket",
    choices: [
      {
        id: "book-ticket-verb",
        method: "POST",
        path: "/bookings/createBooking",
        correct: false,
        status: 404,
        note: "404 — still a verb in the path. The router has no /bookings/createBooking route; creating is what POST already means.",
      },
      {
        id: "book-ticket-good",
        method: "POST",
        path: "/bookings",
        correct: true,
        status: 201,
        note: "201 Created — noun in the URL (/bookings), verb in the method (POST = create a new one in the collection).",
      },
      {
        id: "book-ticket-get",
        method: "GET",
        path: "/bookings/new",
        correct: false,
        status: 405,
        note: "405 Method Not Allowed — GET must never create anything. Reads are GET; creating is POST on the collection.",
      },
    ],
  },
  {
    id: "user-bookings",
    badMethod: "GET",
    badPath: "/getUserBookings",
    intent: "List the signed-in user's bookings",
    choices: [
      {
        id: "user-bookings-good",
        method: "GET",
        path: "/users/me/bookings",
        correct: true,
        status: 200,
        note: "200 — nested resource: the bookings that belong to user 'me'. GET already says 'get', so the path only names the thing.",
      },
      {
        id: "user-bookings-verb",
        method: "GET",
        path: "/bookings/getByUser",
        correct: false,
        status: 404,
        note: "404 — 'getByUser' is an action, not a resource. Filtering a collection belongs in the query (?user_id=me) or nesting (/users/me/bookings).",
      },
      {
        id: "user-bookings-post",
        method: "POST",
        path: "/users/me/bookings/search",
        correct: false,
        status: 405,
        note: "405 — a plain read does not need POST or a body. GET /users/me/bookings is cacheable, bookmarkable, and safe to retry.",
      },
    ],
  },
  {
    id: "cancel-booking",
    badMethod: "POST",
    badPath: "/cancelBooking",
    intent: "Cancel booking 789",
    choices: [
      {
        id: "cancel-booking-get",
        method: "GET",
        path: "/bookings/789/cancel",
        correct: false,
        status: 405,
        note: "405 — GET must be safe: a crawler or a browser prefetch following this link would cancel real bookings.",
      },
      {
        id: "cancel-booking-verb",
        method: "POST",
        path: "/bookings/cancel",
        correct: false,
        status: 404,
        note: "404 — which booking? The id belongs in the path (/bookings/789), and 'cancel' is a verb, not a resource.",
      },
      {
        id: "cancel-booking-good",
        method: "DELETE",
        path: "/bookings/789",
        correct: true,
        status: 200,
        note: "200 — DELETE on the booking resource itself. (If you must keep a cancelled record, PATCH /bookings/789 {status:'cancelled'} is the other resource-shaped option.)",
      },
    ],
  },
  {
    id: "process-payment",
    badMethod: "POST",
    badPath: "/processPayment",
    intent: "Charge a card and record the payment",
    choices: [
      {
        id: "process-payment-good",
        method: "POST",
        path: "/payments",
        correct: true,
        status: 201,
        note: "201 Created — a payment is a thing you create and can later GET /payments/{id} for a receipt or a refund. POST /payments says it all.",
      },
      {
        id: "process-payment-verb",
        method: "POST",
        path: "/payments/process",
        correct: false,
        status: 404,
        note: "404 — 'process' adds nothing POST didn't already say, and now every operation invents its own URL shape.",
      },
      {
        id: "process-payment-get",
        method: "GET",
        path: "/payments/charge?amount=100",
        correct: false,
        status: 405,
        note: "405 — charging a card via GET is unsafe (prefetch, retries, logs leaking the amount) and GET responses get cached. Mutations need a mutating method.",
      },
    ],
  },
];

export type RewriteGameState = {
  /** Challenge ids solved at least once. */
  solved: string[];
  /** Total picks per challenge id (right or wrong). */
  attempts: Record<string, number>;
  /** Wrong choice ids ever picked, per challenge id. */
  wrongPicks: Record<string, string[]>;
  /** 100 per first-try solve, 50 if a wrong pick came first. */
  score: number;
};

export function seedRewriteGame(): RewriteGameState {
  return { solved: [], attempts: {}, wrongPicks: {}, score: 0 };
}

export type RewriteResult = {
  state: RewriteGameState;
  challenge: RewriteChallenge;
  choice: RewriteChoice;
  correct: boolean;
  /** True only the first time this challenge is solved (score awarded). */
  firstSolve: boolean;
  pointsAwarded: number;
  response: SimResponse;
};

export function applyRewritePick(
  state: RewriteGameState,
  challengeId: string,
  choiceId: string,
): RewriteResult {
  const challenge = REWRITE_CHALLENGES.find((c) => c.id === challengeId);
  if (!challenge) throw new Error(`unknown challenge: ${challengeId}`);
  const choice = challenge.choices.find((c) => c.id === choiceId);
  if (!choice) throw new Error(`unknown choice: ${choiceId}`);

  const alreadySolved = state.solved.includes(challengeId);
  const firstSolve = choice.correct && !alreadySolved;
  const hadWrongPick = (state.wrongPicks[challengeId] ?? []).length > 0;
  const pointsAwarded = firstSolve ? (hadWrongPick ? 50 : 100) : 0;

  const next: RewriteGameState = {
    solved: firstSolve ? [...state.solved, challengeId] : [...state.solved],
    attempts: {
      ...state.attempts,
      [challengeId]: (state.attempts[challengeId] ?? 0) + 1,
    },
    wrongPicks: { ...state.wrongPicks },
    score: state.score + pointsAwarded,
  };
  if (!choice.correct) {
    const prev = state.wrongPicks[challengeId] ?? [];
    next.wrongPicks[challengeId] = prev.includes(choiceId)
      ? [...prev]
      : [...prev, choiceId];
  }

  const body: Record<string, unknown> = choice.correct
    ? {
        ok: true,
        rewritten_from: `${challenge.badMethod} ${challenge.badPath}`,
        rewritten_to: `${choice.method} ${choice.path}`,
        score: next.score,
        solved: `${next.solved.length}/${REWRITE_CHALLENGES.length}`,
      }
    : {
        error: choice.status === 404 ? "route_not_found" : "method_not_allowed",
        tried: `${choice.method} ${choice.path}`,
        hint: "Name the noun in the URL; let the method be the verb.",
      };

  return {
    state: next,
    challenge,
    choice,
    correct: choice.correct,
    firstSolve,
    pointsAwarded,
    response: { status: choice.status, body, note: choice.note },
  };
}

export function rewriteMaxScore(): number {
  return REWRITE_CHALLENGES.length * 100;
}

// ---------------------------------------------------------------- B2 ---
// Path vs query vs body vs headers. Each part has one job:
//   path    — which resource (identity: /events/{event_id}/bookings)
//   query   — how to read a collection (filter / sort / limit)
//   body    — the data for a create/update (POST/PUT/PATCH)
//   headers — metadata about the request (Idempotency-Key, auth, …)
// The fake server routes on the path shape, so an id smuggled into the
// query never fills the {event_id} slot; and a filter hidden in a GET
// body is ignored (GET bodies are routinely dropped by servers/proxies).

export type RequestPartsConfig = {
  method: "GET" | "POST";
  eventId: string;
  sort: "price" | "date";
  limit: number;
  ticketId: string;
  qty: number;
  includeIdempotencyKey: boolean;
  /** Mistake: id in ?event_id=… instead of the path. */
  idInQuery: boolean;
  /** Mistake: ?city=San Jose filter moved into a GET body. */
  filterInBody: boolean;
};

export const DEFAULT_PARTS_CONFIG: RequestPartsConfig = {
  method: "POST",
  eventId: "123",
  sort: "price",
  limit: 2,
  ticketId: "T-1",
  qty: 2,
  includeIdempotencyKey: true,
  idInQuery: false,
  filterInBody: false,
};

export const IDEMPOTENCY_KEY_VALUE = "buy-123-abc";
export const FILTER_CITY = "San Jose";

export type BuiltRequest = {
  method: string;
  /** Path + query string, exactly as it goes on the wire. */
  path: string;
  headers: Record<string, string>;
  body: Record<string, unknown> | null;
};

export function buildPartsRequest(config: RequestPartsConfig): BuiltRequest {
  const query = new URLSearchParams();
  // Query is for reading a collection: only sent on GET. On POST the
  // sort/limit pickers are inert — creating one booking has no list
  // to sort.
  if (config.method === "GET") {
    if (!config.filterInBody) query.set("city", FILTER_CITY);
    query.set("sort", config.sort);
    query.set("limit", String(config.limit));
  }
  if (config.idInQuery) query.set("event_id", config.eventId);

  const basePath = config.idInQuery
    ? "/events/bookings"
    : `/events/${config.eventId}/bookings`;
  const qs = query.toString().replace(/\+/g, "%20");
  const path = qs ? `${basePath}?${qs}` : basePath;

  const headers: Record<string, string> = {};
  if (config.method === "POST" && config.includeIdempotencyKey) {
    headers["Idempotency-Key"] = IDEMPOTENCY_KEY_VALUE;
  }

  let body: Record<string, unknown> | null = null;
  if (config.method === "POST") {
    body = { ticket_id: config.ticketId, qty: config.qty };
  } else if (config.filterInBody) {
    body = { city: FILTER_CITY };
  }

  return { method: config.method, path, headers, body };
}

export type ParsedParts = {
  path_params: Record<string, string>;
  query: Record<string, string>;
  body: Record<string, unknown> | null;
  headers: Record<string, string>;
};

export type PartsEcho = {
  status: number;
  parsed: ParsedParts;
  /** Parts the server received but deliberately did not use. */
  ignored: Record<string, unknown>;
  /** Machine-readable mistake tags, e.g. "id_in_query". */
  mistakes: string[];
  note: string;
  response: SimResponse;
};

/**
 * Parse a built request the way the fake server does: route-match the
 * path, split the query, echo body/headers — applying the two mistake
 * behaviours (id-in-query 404s; GET body filter is ignored).
 */
export function echoPartsRequest(request: BuiltRequest): PartsEcho {
  const [rawPath, rawQuery = ""] = request.path.split("?");
  const query: Record<string, string> = {};
  new URLSearchParams(rawQuery).forEach((value, key) => {
    query[key] = value;
  });

  const routeMatch = /^\/events\/([^/]+)\/bookings$/.exec(rawPath);
  const pathParams: Record<string, string> = routeMatch
    ? { event_id: routeMatch[1] }
    : {};
  const headers: Record<string, string> = {};
  for (const [key, value] of Object.entries(request.headers)) {
    headers[key.toLowerCase()] = value;
  }

  const mistakes: string[] = [];
  const ignored: Record<string, unknown> = {};
  const isGet = request.method === "GET";
  const getBody = isGet && request.body !== null;
  if (getBody) {
    mistakes.push("filter_in_get_body");
    ignored.body = request.body;
  }
  if (!routeMatch) mistakes.push("id_in_query");

  const parsed: ParsedParts = {
    path_params: pathParams,
    query,
    body: getBody ? null : request.body,
    headers,
  };

  if (!routeMatch) {
    const note =
      "404 — the router matches on the path shape /events/{event_id}/bookings. An id in ?event_id=… never fills the {event_id} slot, so no route matches. Identity goes in the path.";
    return {
      status: 404,
      parsed,
      ignored,
      mistakes,
      note,
      response: {
        status: 404,
        body: { error: "route_not_found", parsed, ignored },
        note,
      },
    };
  }

  if (isGet) {
    const filtered = query.city === FILTER_CITY;
    const limit = Number(query.limit ?? "2");
    const note = getBody
      ? `200 but UNFILTERED — the server ignored the GET body (many servers and proxies drop it), so ?city= never arrived and all cities came back. Filters belong in the query string.`
      : `200 — path picked the event, query shaped the list (city filter, sort=${query.sort ?? "?"}, limit=${query.limit ?? "?"}). No body needed to read.`;
    return {
      status: 200,
      parsed,
      ignored,
      mistakes,
      note,
      response: {
        status: 200,
        body: {
          parsed,
          ignored,
          filtered_by_city: filtered,
          returned_count: limit,
          total_matching: filtered ? 5 : 8,
        },
        note,
      },
    };
  }

  const hasKey = "idempotency-key" in headers;
  if (!hasKey) mistakes.push("missing_idempotency_key");
  const note = hasKey
    ? "201 Created — path picked the event, body carried the new booking's data, and the Idempotency-Key header makes a retry safe. Each part did its own job."
    : "201 Created, but no Idempotency-Key header — if this request times out and the client retries, the server cannot tell it apart from a second purchase. Metadata like this belongs in headers.";
  return {
    status: 201,
    parsed,
    ignored,
    mistakes,
    note,
    response: {
      status: 201,
      body: {
        parsed,
        ignored,
        booking: { id: 790, event_id: pathParams.event_id, ...request.body },
        idempotency_key_seen: hasKey,
      },
      note,
    },
  };
}

export function handlePartsConfig(config: RequestPartsConfig): PartsEcho {
  return echoPartsRequest(buildPartsRequest(config));
}

// ---------------------------------------------------------------- B3 ---
// Pagination: offset vs cursor. Offset says "skip N" — a position in a
// list that shifts when someone inserts at the top, so the boundary
// item is served twice. Cursor says "after this item" — an anchor that
// does not move, so inserts above it cause no duplicate and no skip.

export type PageEvent = {
  id: number;
  name: string;
  city: string;
  /** Monotonic creation order; the list is newest-first (seq desc). */
  seq: number;
};

export const PAGE_SIZE = 3;

export function seedPageEvents(): PageEvent[] {
  const rows: Array<[number, string, string]> = [
    [9, "Neon Skyline Live", "San Jose"],
    [8, "Harbor Lights Jazz", "San Francisco"],
    [7, "Winter Code Conf", "San Jose"],
    [6, "Rooftop Cinema Night", "San Jose"],
    [5, "Bay Bridge Run", "San Francisco"],
    [4, "Salsa Under Stars", "San Jose"],
    [3, "Indie Game Showcase", "San Jose"],
    [2, "Fog City Food Fest", "San Francisco"],
    [1, "Garden Lights Walk", "San Jose"],
  ];
  return rows.map(([id, name, city]) => ({ id, name, city, seq: id }));
}

/** Insert a brand-new event at the top, as another user/admin would. */
export function insertEventAtTop(
  events: PageEvent[],
  insertNumber: number,
): { events: PageEvent[]; inserted: PageEvent } {
  const maxSeq = events.reduce((max, e) => Math.max(max, e.seq), 0);
  const inserted: PageEvent = {
    id: maxSeq + 1,
    name: `Just Added #${insertNumber}`,
    city: "San Jose",
    seq: maxSeq + 1,
  };
  return { events: [inserted, ...events], inserted };
}

export function filterEvents(
  events: PageEvent[],
  city: string | null,
): PageEvent[] {
  return city ? events.filter((e) => e.city === city) : [...events];
}

export type OffsetPage = {
  items: PageEvent[];
  nextOffset: number;
  hasMore: boolean;
  totalMatching: number;
};

export function pageByOffset(
  events: PageEvent[],
  options: { offset: number; limit: number; city: string | null },
): OffsetPage {
  const matching = filterEvents(events, options.city);
  const items = matching.slice(options.offset, options.offset + options.limit);
  const nextOffset = options.offset + items.length;
  return {
    items,
    nextOffset,
    hasMore: nextOffset < matching.length,
    totalMatching: matching.length,
  };
}

export function encodeCursor(seq: number): string {
  return `cur_${seq}`;
}

export function decodeCursor(cursor: string | null): number | null {
  if (!cursor) return null;
  const match = /^cur_(\d+)$/.exec(cursor);
  return match ? Number(match[1]) : null;
}

export type CursorPage = {
  items: PageEvent[];
  nextCursor: string | null;
  hasMore: boolean;
  totalMatching: number;
};

export function pageByCursor(
  events: PageEvent[],
  options: { cursor: string | null; limit: number; city: string | null },
): CursorPage {
  const matching = filterEvents(events, options.city);
  const afterSeq = decodeCursor(options.cursor);
  const remaining =
    afterSeq === null ? matching : matching.filter((e) => e.seq < afterSeq);
  const items = remaining.slice(0, options.limit);
  const last = items[items.length - 1];
  return {
    items,
    nextCursor: last ? encodeCursor(last.seq) : options.cursor,
    hasMore: remaining.length > items.length,
    totalMatching: matching.length,
  };
}

/** Ids that appear more than once in the seen list, in first-repeat order. */
export function duplicateIds(seenIds: number[]): number[] {
  const counts = new Map<number, number>();
  for (const id of seenIds) counts.set(id, (counts.get(id) ?? 0) + 1);
  const dupes: number[] = [];
  for (const id of seenIds) {
    if ((counts.get(id) ?? 0) > 1 && !dupes.includes(id)) dupes.push(id);
  }
  return dupes;
}

// ---------------------------------------------------------------- B4 ---
// Naturally idempotent methods: repeating GET / PUT / DELETE lands on
// the same final state (DELETE's repeat is a 404, but the booking is
// still gone). POST is not idempotent by itself — a repeat is a second
// charge — unless an Idempotency-Key lets the server replay the first
// result instead of executing again.

export type IdempotentState = {
  booking: { id: number; seat: string; status: "confirmed" | "deleted" };
  counts: {
    GET: number;
    PUT: number;
    DELETE: number;
    POST_NO_KEY: number;
    POST_WITH_KEY: number;
  };
  charges: Array<{ id: number; amountCents: number; key: string | null }>;
  /** Idempotency-Key -> payment id it first created. */
  seenKeys: Record<string, number>;
  nextPaymentId: number;
};

export const BOOKING_ID = 789;
export const PAYMENT_KEY = "pay-789-1";
export const PAYMENT_AMOUNT_CENTS = 10000;

export function seedIdempotentState(): IdempotentState {
  return {
    booking: { id: BOOKING_ID, seat: "A1", status: "confirmed" },
    counts: { GET: 0, PUT: 0, DELETE: 0, POST_NO_KEY: 0, POST_WITH_KEY: 0 },
    charges: [],
    seenKeys: {},
    nextPaymentId: 1,
  };
}

/**
 * Short deterministic hash of the BOOKING only (not counters/charges),
 * so repeats of GET/PUT/DELETE visibly land on the identical hash.
 */
export function bookingHash(state: IdempotentState): string {
  const text = `${state.booking.id}|${state.booking.seat}|${state.booking.status}`;
  let hash = 5381;
  for (let i = 0; i < text.length; i++) {
    hash = ((hash << 5) + hash + text.charCodeAt(i)) >>> 0;
  }
  return `#${hash.toString(16).padStart(8, "0")}`;
}

export type IdempotentAction =
  | { kind: "GET" }
  | { kind: "PUT"; seat: string }
  | { kind: "DELETE" }
  | { kind: "POST_PAYMENT"; withKey: boolean };

export type IdempotentResult = {
  state: IdempotentState;
  status: number;
  /** Did this call change the booking itself? */
  bookingChanged: boolean;
  hashBefore: string;
  hashAfter: string;
  response: SimResponse;
};

export function applyIdempotentAction(
  state: IdempotentState,
  action: IdempotentAction,
): IdempotentResult {
  const hashBefore = bookingHash(state);
  const next: IdempotentState = {
    booking: { ...state.booking },
    counts: { ...state.counts },
    charges: [...state.charges],
    seenKeys: { ...state.seenKeys },
    nextPaymentId: state.nextPaymentId,
  };
  const gone = state.booking.status === "deleted";
  let status = 200;
  let body: Record<string, unknown> = {};
  let note = "";

  if (action.kind === "GET") {
    next.counts.GET += 1;
    if (gone) {
      status = 404;
      body = { error: "booking_not_found", booking_id: BOOKING_ID };
      note =
        "404 — the booking is deleted. GET still changed nothing; reading is always safe to repeat.";
    } else {
      status = 200;
      body = { booking: { ...next.booking } };
      note = `GET #${next.counts.GET} — same booking, same state hash ${hashBefore}. GET is safe and idempotent: repeat it forever, nothing moves.`;
    }
  } else if (action.kind === "PUT") {
    next.counts.PUT += 1;
    if (gone) {
      status = 404;
      body = { error: "booking_not_found", booking_id: BOOKING_ID };
      note =
        "404 — cannot update a deleted booking. Reset the scenario to try PUT before DELETE.";
    } else {
      const alreadyThere = state.booking.seat === action.seat;
      next.booking.seat = action.seat;
      status = 200;
      body = { booking: { ...next.booking } };
      note = alreadyThere
        ? `PUT #${next.counts.PUT} — seat was already ${action.seat}, so the final state is identical. PUT sets the full desired state; repeating it is a no-op.`
        : `PUT #${next.counts.PUT} — seat set to ${action.seat}. Tap PUT again: the repeat lands on exactly this same state.`;
    }
  } else if (action.kind === "DELETE") {
    next.counts.DELETE += 1;
    if (gone) {
      status = 404;
      body = { error: "booking_not_found", booking_id: BOOKING_ID };
      note =
        "404 on the repeat — but look at the state: the booking is still gone, exactly as after the first DELETE. Idempotent means same final state, not same status code.";
    } else {
      next.booking.status = "deleted";
      status = 200;
      body = { deleted: true, booking_id: BOOKING_ID };
      note =
        "200 — booking deleted. Tap DELETE again and predict the status before you look.";
    }
  } else {
    // POST_PAYMENT
    if (action.withKey) next.counts.POST_WITH_KEY += 1;
    else next.counts.POST_NO_KEY += 1;

    if (gone) {
      status = 409;
      body = { error: "booking_deleted", booking_id: BOOKING_ID };
      note =
        "409 — cannot pay for a deleted booking. Reset the scenario to compare POST with and without a key.";
    } else if (action.withKey && PAYMENT_KEY in state.seenKeys) {
      status = 200;
      body = {
        payment: { id: state.seenKeys[PAYMENT_KEY], amount_cents: PAYMENT_AMOUNT_CENTS },
        replayed: true,
        charges_total: next.charges.length,
      };
      note = `200 replay — the server recognised Idempotency-Key ${PAYMENT_KEY} and returned the first payment instead of charging again. Charges stay at ${next.charges.length}.`;
    } else {
      const payment = {
        id: next.nextPaymentId,
        amountCents: PAYMENT_AMOUNT_CENTS,
        key: action.withKey ? PAYMENT_KEY : null,
      };
      next.nextPaymentId += 1;
      next.charges.push(payment);
      if (action.withKey) next.seenKeys[PAYMENT_KEY] = payment.id;
      status = 201;
      body = {
        payment: { id: payment.id, amount_cents: payment.amountCents },
        replayed: false,
        charges_total: next.charges.length,
      };
      note = action.withKey
        ? `201 — first payment with Idempotency-Key ${PAYMENT_KEY}. Tap it again: the key makes the repeat a replay, not a second charge.`
        : `201 — charge #${next.charges.length} with no key. POST is not naturally idempotent: tap again and the server has no way to know it is a retry.`;
    }
  }

  const hashAfter = bookingHash(next);
  body.state_hash = hashAfter;
  return {
    state: next,
    status,
    bookingChanged: hashBefore !== hashAfter,
    hashBefore,
    hashAfter,
    response: { status, body, note },
  };
}

export function chargesWithKey(state: IdempotentState): number {
  return state.charges.filter((c) => c.key !== null).length;
}

export function chargesWithoutKey(state: IdempotentState): number {
  return state.charges.filter((c) => c.key === null).length;
}
