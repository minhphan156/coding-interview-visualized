// Pure logic for Group D API-design simulators: versioning, statelessness
// + stale reads, the 9-principles checklist, and the interview script.
// No React, no I/O — the phone UI and the Node tests share this exactly.

// ---------------------------------------------------------------- D1 ----
// Versioning: an old app reads `price`; the server wants `price_cents`.

export type AppVersion = "old" | "new";
export type ServerChange =
  | "baseline"
  | "rename"
  | "additive"
  | "remove"
  | "v2";

export type PricePayload = {
  path: string;
  body: Record<string, unknown>;
  schemaFields: string[];
};

export function payloadFor(
  change: ServerChange,
  app: AppVersion,
): PricePayload {
  switch (change) {
    case "baseline":
      return {
        path: "/v1/events/123",
        body: { id: 123, name: "Neon Skyline Live", price: 100 },
        schemaFields: ["id", "name", "price"],
      };
    case "rename":
      return {
        path: "/v1/events/123",
        body: { id: 123, name: "Neon Skyline Live", price_cents: 10000 },
        schemaFields: ["id", "name", "price_cents"],
      };
    case "additive":
      return {
        path: "/v1/events/123",
        body: {
          id: 123,
          name: "Neon Skyline Live",
          price: 100,
          price_cents: 10000,
        },
        schemaFields: ["id", "name", "price", "price_cents"],
      };
    case "remove":
      return {
        path: "/v1/events/123",
        body: { id: 123, name: "Neon Skyline Live" },
        schemaFields: ["id", "name"],
      };
    case "v2":
      // Old clients stay on /v1 untouched; new clients opt into /v2.
      return app === "old"
        ? {
            path: "/v1/events/123",
            body: { id: 123, name: "Neon Skyline Live", price: 100 },
            schemaFields: ["v1: id, name, price", "v2: id, name, price_cents"],
          }
        : {
            path: "/v2/events/123",
            body: { id: 123, name: "Neon Skyline Live", price_cents: 10000 },
            schemaFields: ["v1: id, name, price", "v2: id, name, price_cents"],
          };
  }
}

export type RenderOutcome = {
  display: string;
  broken: boolean;
  sourceField: string;
};

/** Old app reads only `price`; new app prefers `price_cents`, falls back. */
export function renderPrice(
  app: AppVersion,
  body: Record<string, unknown>,
): RenderOutcome {
  if (app === "new" && typeof body.price_cents === "number") {
    return {
      display: `$${(body.price_cents / 100).toFixed(0)}`,
      broken: false,
      sourceField: "price_cents / 100",
    };
  }
  if (typeof body.price === "number") {
    return { display: `$${body.price}`, broken: false, sourceField: "price" };
  }
  // The field the app reads is gone: undefined formats as $NaN in the wild.
  return {
    display: "$NaN",
    broken: true,
    sourceField: app === "old" ? "price (missing!)" : "price_cents + price (both missing!)",
  };
}

export function outcomeFor(change: ServerChange, app: AppVersion) {
  const payload = payloadFor(change, app);
  return { ...payload, render: renderPrice(app, payload.body) };
}

/** A change is breaking if it breaks the already-shipped old app. */
export function isBreaking(change: ServerChange): boolean {
  return outcomeFor(change, "old").render.broken;
}

// ---------------------------------------------------------------- D2 ----
// Statelessness: server session vs JWT, load balancer, restart, replicas.

export type AuthMode = "none" | "session" | "jwt";
export type ServerId = "A" | "B";

export type AuthState = {
  mode: AuthMode;
  /** Which servers hold a session row for this user. */
  sessions: Record<ServerId, boolean>;
  /** JWT lives on the phone, not on any server. */
  hasToken: boolean;
};

export function loggedOut(): AuthState {
  return { mode: "none", sessions: { A: false, B: false }, hasToken: false };
}

export function login(mode: "session" | "jwt"): AuthState {
  return mode === "session"
    ? { mode, sessions: { A: true, B: false }, hasToken: false }
    : { mode, sessions: { A: false, B: false }, hasToken: true };
}

/** Restart wipes in-memory/server-side sessions; a phone-held JWT survives. */
export function restartServers(state: AuthState): AuthState {
  return { ...state, sessions: { A: false, B: false } };
}

export type AuthCheck = { status: number; ok: boolean; reason: string };

export function checkAuth(state: AuthState, server: ServerId): AuthCheck {
  if (state.mode === "jwt") {
    return state.hasToken
      ? {
          status: 200,
          ok: true,
          reason: `Server ${server} verified the JWT signature itself — no session lookup, any server works.`,
        }
      : { status: 401, ok: false, reason: "No token on the phone." };
  }
  if (state.mode === "session") {
    return state.sessions[server]
      ? {
          status: 200,
          ok: true,
          reason: `Server ${server} found the session row it created at login.`,
        }
      : {
          status: 401,
          ok: false,
          reason: `Server ${server} never saw this session — it lives only on the server that logged you in (or was wiped by a restart). Logged out.`,
        };
  }
  return { status: 401, ok: false, reason: "Not logged in yet." };
}

export type ReplicaState = { primary: number; replica: number };

export function writePrice(state: ReplicaState, price: number): ReplicaState {
  // Writes land on the primary first; the replica catches up later.
  return { primary: price, replica: state.replica };
}

export function replicate(state: ReplicaState): ReplicaState {
  return { primary: state.primary, replica: state.primary };
}

export function readPrice(
  state: ReplicaState,
  source: "primary" | "replica",
): { value: number; stale: boolean; note: string } {
  const value = source === "primary" ? state.primary : state.replica;
  const stale = value !== state.primary;
  return {
    value,
    stale,
    note: stale
      ? `Stale read: replica still shows $${value}; primary already has $${state.primary}. Eventual consistency — it converges, just not instantly.`
      : `Fresh read from the ${source}: $${value}.`,
  };
}

// ---------------------------------------------------------------- D3 ----
// The 9 principles as a booking-request builder checklist.

export type PrincipleChoices = {
  nounUrl: boolean;
  consistentNaming: boolean;
  idempotencyKey: boolean;
  authHeader: boolean;
  pagination: boolean;
  errorEnvelope: boolean;
  versionedPath: boolean;
  statelessToken: boolean;
  leastSurpriseStatus: boolean;
};

export type PrincipleId = keyof PrincipleChoices;

export const PRINCIPLES: {
  id: PrincipleId;
  label: string;
  good: string;
  bad: string;
}[] = [
  { id: "nounUrl", label: "1 · Noun URL", good: "POST /bookings", bad: "POST /createBooking" },
  { id: "consistentNaming", label: "2 · Consistent naming", good: "eventId, seatId (all camelCase)", bad: "event_id + seatId (mixed)" },
  { id: "idempotencyKey", label: "3 · Idempotency-Key on POST", good: "Idempotency-Key: bk_123", bad: "no key — retry double-books" },
  { id: "authHeader", label: "4 · Auth header", good: "Authorization: Bearer …", bad: "no auth → 401" },
  { id: "pagination", label: "5 · Pagination on lists", good: "?limit=20&cursor=…", bad: "return all 10,000 rows" },
  { id: "errorEnvelope", label: "6 · Error envelope", good: "{ error: { code, message } }", bad: '"oops" as plain text' },
  { id: "versionedPath", label: "7 · Versioned path", good: "/v1/bookings", bad: "/bookings (no escape hatch)" },
  { id: "statelessToken", label: "8 · Stateless token", good: "JWT any server can verify", bad: "session pinned to one server" },
  { id: "leastSurpriseStatus", label: "9 · Least-surprise status", good: "201 Created for a create", bad: "200 for everything" },
];

export const DEFAULT_CHOICES: PrincipleChoices = {
  nounUrl: true,
  consistentNaming: false,
  idempotencyKey: false,
  authHeader: true,
  pagination: false,
  errorEnvelope: false,
  versionedPath: true,
  statelessToken: false,
  leastSurpriseStatus: false,
};

export function scorePrinciples(choices: PrincipleChoices) {
  const results = PRINCIPLES.map((p) => ({
    id: p.id,
    label: p.label,
    pass: choices[p.id],
    detail: choices[p.id] ? p.good : p.bad,
  }));
  return { score: results.filter((r) => r.pass).length, total: 9, results };
}

export function buildBookingRequest(choices: PrincipleChoices) {
  const base = choices.nounUrl ? "/bookings" : "/createBooking";
  const path =
    (choices.versionedPath ? "/v1" : "") +
    base +
    (choices.pagination ? "?limit=20&cursor=eyJpZCI6NDJ9" : "");
  const headers: Record<string, string> = {};
  if (choices.authHeader) {
    headers.Authorization = choices.statelessToken
      ? "Bearer eyJhbGciOi… (JWT)"
      : "Bearer sess_abc (server session)";
  }
  if (choices.idempotencyKey) headers["Idempotency-Key"] = "bk_7f3a";
  const body = choices.consistentNaming
    ? { eventId: 123, seatId: "A1" }
    : { event_id: 123, seatId: "A1" };
  return { method: "POST", path, headers, body };
}

export function bookingResponse(choices: PrincipleChoices) {
  if (!choices.authHeader) {
    return {
      status: 401,
      body: choices.errorEnvelope
        ? { error: { code: "unauthorized", message: "Missing Authorization header" } }
        : { message: "oops" },
      note: choices.errorEnvelope
        ? "401 with a machine-readable envelope — the client can branch on error.code."
        : '401 with a vague "oops" — the client cannot tell what to fix. Turn on the error envelope.',
    };
  }
  const status = choices.leastSurpriseStatus ? 201 : 200;
  const body: Record<string, unknown> = {
    id: 42,
    status: "confirmed",
    ...(choices.pagination
      ? { page: { limit: 20, nextCursor: "eyJpZCI6NDN9" } }
      : {}),
  };
  return {
    status,
    body,
    note:
      status === 201
        ? "201 Created — the status alone says a new booking exists. Least surprise."
        : "200 OK for a create — works, but clients must read the body to know something was created. 201 says it for free.",
  };
}

// ---------------------------------------------------------------- D4 ----
// Interview takeaway: order the 5-minute API-design script.

export type InterviewStep = {
  id: string;
  label: string;
  say: string;
  seconds: number;
  whyHere: string;
};

export const INTERVIEW_STEPS: InterviewStep[] = [
  {
    id: "clarify",
    label: "Clarify scale + users",
    say: "“Who calls this, how many requests/sec, read- or write-heavy?”",
    seconds: 45,
    whyHere: "Scale decides everything downstream — clarify before designing.",
  },
  {
    id: "resources",
    label: "List resources",
    say: "“The nouns are Event, Venue, Ticket, Booking.”",
    seconds: 30,
    whyHere: "Resources first; endpoints are just verbs on these nouns.",
  },
  {
    id: "endpoints",
    label: "Endpoints table",
    say: "“GET /v1/events, POST /v1/bookings, GET /v1/bookings/{id}…”",
    seconds: 60,
    whyHere: "The table is the contract the interviewer grades — get it visible early.",
  },
  {
    id: "auth-rate",
    label: "Auth + rate limit",
    say: "“JWT bearer auth; 100 req/min per user, 429 + Retry-After.”",
    seconds: 30,
    whyHere: "Cross-cutting concerns, stated once, apply to every endpoint.",
  },
  {
    id: "idempotency",
    label: "Idempotency on POSTs",
    say: "“POST /bookings takes an Idempotency-Key so retries can't double-charge.”",
    seconds: 30,
    whyHere: "The classic money bug — name it before the interviewer does.",
  },
  {
    id: "pagination",
    label: "Pagination",
    say: "“List endpoints use cursor pagination, limit capped at 100.”",
    seconds: 30,
    whyHere: "Unbounded lists are the other classic footgun.",
  },
  {
    id: "errors-versioning",
    label: "Errors + versioning",
    say: "“Error envelope {error:{code,message}}; /v1 in the path, additive changes only.”",
    seconds: 30,
    whyHere: "Shows you can evolve the API without breaking shipped clients.",
  },
  {
    id: "deep-dive",
    label: "Then deep-dive the hard part",
    say: "“API sketched in ~5 minutes — now the hard part: seat contention / hot partitions…”",
    seconds: 45,
    whyHere: "The API is the warm-up; the remaining time belongs to the hard problem.",
  },
];

export const TOTAL_BUDGET_SECONDS = INTERVIEW_STEPS.reduce(
  (sum, s) => sum + s.seconds,
  0,
); // 300 = 5 minutes

export function validateStep(selectedIds: string[], candidateId: string) {
  const expected = INTERVIEW_STEPS[selectedIds.length];
  if (!expected) {
    return { correct: false, expectedId: null as string | null, feedback: "Script already complete." };
  }
  if (candidateId === expected.id) {
    return { correct: true, expectedId: expected.id, feedback: expected.whyHere };
  }
  const candidate = INTERVIEW_STEPS.find((s) => s.id === candidateId);
  return {
    correct: false,
    expectedId: expected.id,
    feedback: `Not yet — “${candidate?.label ?? candidateId}” comes later. Next is “${expected.label}”: ${expected.whyHere}`,
  };
}

export function scriptFor(selectedIds: string[]) {
  return selectedIds
    .map((id) => INTERVIEW_STEPS.find((s) => s.id === id))
    .filter((s): s is InterviewStep => Boolean(s));
}

export function elapsedSeconds(selectedIds: string[]): number {
  return scriptFor(selectedIds).reduce((sum, s) => sum + s.seconds, 0);
}

export function isComplete(selectedIds: string[]): boolean {
  return (
    selectedIds.length === INTERVIEW_STEPS.length &&
    selectedIds.every((id, i) => id === INTERVIEW_STEPS[i].id)
  );
}

/** Deterministic shuffle (mulberry32) so tests and first render agree. */
export function shuffledStepIds(seed: number): string[] {
  let a = seed >>> 0;
  const rand = () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const ids = INTERVIEW_STEPS.map((s) => s.id);
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  // Never deal an already-solved (or first-card-correct) board.
  if (ids[0] === INTERVIEW_STEPS[0].id) [ids[0], ids[1]] = [ids[1], ids[0]];
  return ids;
}
