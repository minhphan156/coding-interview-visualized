// Pure logic for API-design simulators, group C:
//   C1 rate limiting · C2 auth (401/403, keys vs JWT, RBAC)
//   C3 actionable errors · C4 status codes (200/201/202/204)
// No React, no I/O, no clocks of its own — every function takes its inputs
// (including "now") so the UI can simulate time and tests stay deterministic.
// Erasable TypeScript only (types/interfaces), so the node:test hook can
// strip types with node:module's stripTypeScriptTypes and require this file.

// ---------------------------------------------------------------------------
// C1 · Rate limiting: per-IP AND per-user counters over a sliding window
// ---------------------------------------------------------------------------

export const RATE_LIMIT = 5; // attempts allowed …
export const RATE_WINDOW_SECONDS = 60; // … per simulated minute
export const LOGIN_USER = "minh@example.com";
export const BASE_IP = "203.0.113.10";

export type RateState = {
  /** Simulated-second timestamps of counted attempts, keyed by IP. */
  byIp: Record<string, number[]>;
  /** Simulated-second timestamps of counted attempts, keyed by account. */
  byUser: Record<string, number[]>;
};

export type RateDecision = {
  state: RateState;
  allowed: boolean;
  /** 401 = attempt reached the password check (wrong password); 429 = capped. */
  status: number;
  blockedBy: string[]; // subset of ["per-ip", "per-user"]
  retryAfterSeconds: number; // 0 when allowed
  ipCount: number; // counted attempts for this IP inside the window
  userCount: number; // counted attempts for this account inside the window
  ip: string;
  user: string;
};

export function createRateState(): RateState {
  return { byIp: {}, byUser: {} };
}

/** Distributed attack: every attempt arrives from a fresh IP. */
export function ipForAttempt(distributed: boolean, attemptNumber: number): string {
  if (!distributed) return BASE_IP;
  return `203.0.113.${10 + Math.max(0, attemptNumber - 1)}`;
}

function prune(timestamps: number[], now: number): number[] {
  return timestamps.filter((t) => t > now - RATE_WINDOW_SECONDS);
}

function cloneCounts(counts: Record<string, number[]>): Record<string, number[]> {
  const out: Record<string, number[]> = {};
  for (const key of Object.keys(counts)) out[key] = [...counts[key]];
  return out;
}

/**
 * One wrong-password login attempt at simulated time `now` (seconds).
 * Both counters are checked BEFORE the password: if either already holds
 * RATE_LIMIT attempts inside the window, the attempt is rejected with 429
 * and is NOT counted (a blocked retry must not extend its own lockout).
 * Retry-After is when the oldest counted attempt of the blocking counter
 * slides out of the window.
 */
export function attemptLogin(
  prev: RateState,
  input: { ip: string; user: string; now: number },
): RateDecision {
  const byIp = cloneCounts(prev.byIp);
  const byUser = cloneCounts(prev.byUser);
  for (const key of Object.keys(byIp)) byIp[key] = prune(byIp[key], input.now);
  for (const key of Object.keys(byUser)) byUser[key] = prune(byUser[key], input.now);

  const ipHits = byIp[input.ip] ?? [];
  const userHits = byUser[input.user] ?? [];
  const blockedBy: string[] = [];
  if (ipHits.length >= RATE_LIMIT) blockedBy.push("per-ip");
  if (userHits.length >= RATE_LIMIT) blockedBy.push("per-user");

  if (blockedBy.length > 0) {
    let retryAfterSeconds = 0;
    if (blockedBy.includes("per-ip")) {
      retryAfterSeconds = Math.max(
        retryAfterSeconds,
        Math.ceil(ipHits[0] + RATE_WINDOW_SECONDS - input.now),
      );
    }
    if (blockedBy.includes("per-user")) {
      retryAfterSeconds = Math.max(
        retryAfterSeconds,
        Math.ceil(userHits[0] + RATE_WINDOW_SECONDS - input.now),
      );
    }
    byIp[input.ip] = ipHits;
    byUser[input.user] = userHits;
    return {
      state: { byIp, byUser },
      allowed: false,
      status: 429,
      blockedBy,
      retryAfterSeconds,
      ipCount: ipHits.length,
      userCount: userHits.length,
      ip: input.ip,
      user: input.user,
    };
  }

  byIp[input.ip] = [...ipHits, input.now];
  byUser[input.user] = [...userHits, input.now];
  return {
    state: { byIp, byUser },
    allowed: true,
    status: 401, // reached the password check; the password was wrong
    blockedBy,
    retryAfterSeconds: 0,
    ipCount: ipHits.length + 1,
    userCount: userHits.length + 1,
    ip: input.ip,
    user: input.user,
  };
}

/** Highest per-IP count in the window — stays 1 in a distributed attack. */
export function maxIpCount(state: RateState, now: number): number {
  let max = 0;
  for (const key of Object.keys(state.byIp)) {
    max = Math.max(max, prune(state.byIp[key], now).length);
  }
  return max;
}

export function distinctIpCount(state: RateState): number {
  return Object.keys(state.byIp).filter((k) => state.byIp[k].length > 0).length;
}

// ---------------------------------------------------------------------------
// C2 · Auth: 401 vs 403, API keys vs JWT, RBAC + ownership
// ---------------------------------------------------------------------------

export type IdentityId = "none" | "api-key" | "jwt-user" | "jwt-admin";
export type ActionId =
  | "own-booking"
  | "other-booking"
  | "delete-event"
  | "partner-feed";

export type Identity = {
  id: IdentityId;
  label: string;
  kind: string; // "none" | "api-key" | "jwt"
  principal: string; // who the server believes this is ("—" when anonymous)
  role: string; // "anonymous" | "partner" | "user" | "admin"
  authHeader: string | null; // what the phone sends, null = sends nothing
};

export const IDENTITIES: Identity[] = [
  {
    id: "none",
    label: "No auth",
    kind: "none",
    principal: "— (anonymous)",
    role: "anonymous",
    authHeader: null,
  },
  {
    id: "api-key",
    label: "API key (partner)",
    kind: "api-key",
    principal: "partner-app (a service, not a person)",
    role: "partner",
    authHeader: "X-API-Key: pk_live_••••42",
  },
  {
    id: "jwt-user",
    label: "JWT user Minh",
    kind: "jwt",
    principal: "Minh (user_42)",
    role: "user",
    authHeader: "Authorization: Bearer eyJ…(Minh, role=user)",
  },
  {
    id: "jwt-admin",
    label: "JWT admin",
    kind: "jwt",
    principal: "Ada (user_1)",
    role: "admin",
    authHeader: "Authorization: Bearer eyJ…(Ada, role=admin)",
  },
];

export type AuthAction = {
  id: ActionId;
  method: string;
  path: string;
  label: string;
  rule: string; // the authorization rule, for the state panel
};

export const AUTH_ACTIONS: AuthAction[] = [
  {
    id: "own-booking",
    method: "GET",
    path: "/bookings/789",
    label: "GET /bookings/789 — Minh's booking",
    rule: "owner (Minh) or admin",
  },
  {
    id: "other-booking",
    method: "GET",
    path: "/bookings/790",
    label: "GET /bookings/790 — someone else's",
    rule: "owner (Linh) or admin",
  },
  {
    id: "delete-event",
    method: "DELETE",
    path: "/events/123",
    label: "DELETE /events/123 — admin only",
    rule: "role = admin",
  },
  {
    id: "partner-feed",
    method: "GET",
    path: "/partner/feed",
    label: "GET /partner/feed — API key only",
    rule: "valid partner API key",
  },
];

export type AuthDecision = {
  status: number; // 200 | 401 | 403 | 404 (admin re-deleting a gone event)
  code: string; // "ok" | "unauthenticated" | "forbidden" | "not_found"
  reason: string;
  body: Record<string, unknown>;
};

export function identityById(id: IdentityId): Identity {
  const found = IDENTITIES.find((i) => i.id === id);
  return found ?? IDENTITIES[0];
}

export function actionById(id: ActionId): AuthAction {
  const found = AUTH_ACTIONS.find((a) => a.id === id);
  return found ?? AUTH_ACTIONS[0];
}

/**
 * The decision matrix. Order matters and is the whole lesson:
 *   1. Authentication first — no/invalid credentials → 401, whoever you
 *      claim to be. The server does not yet know who you are.
 *   2. Authorization second — credentials are valid, but this principal
 *      may not do this thing (wrong owner, non-admin, wrong credential
 *      kind for the route) → 403.
 *   3. Only then existence — an admin deleting an already-deleted event
 *      gets 404; everyone else still gets 401/403 and learns nothing.
 */
export function decideAuth(
  identityId: IdentityId,
  actionId: ActionId,
  eventExists: boolean,
): AuthDecision {
  const identity = identityById(identityId);

  if (identity.kind === "none") {
    return {
      status: 401,
      code: "unauthenticated",
      reason:
        "401 Unauthorized (really: unauthenticated) — no credentials sent, so the server does not know who you are. Log in / send a key first.",
      body: {
        error: {
          code: "unauthenticated",
          message: "Authentication required",
        },
      },
    };
  }

  if (actionId === "partner-feed") {
    if (identity.kind === "api-key") {
      return {
        status: 200,
        code: "ok",
        reason:
          "200 — the partner API key is exactly the credential this route wants: it identifies the calling service, no user session needed.",
        body: { feed: [{ event: "Concert", tickets_left: 42 }], partner: "partner-app" },
      };
    }
    return {
      status: 403,
      code: "forbidden",
      reason:
        "403 Forbidden — the JWT is valid (you ARE authenticated), but this route requires a partner API key. Right person, wrong kind of credential.",
      body: {
        error: {
          code: "forbidden",
          message: "This route requires a partner API key",
        },
      },
    };
  }

  if (actionId === "delete-event") {
    if (identity.role !== "admin") {
      return {
        status: 403,
        code: "forbidden",
        reason:
          "403 Forbidden — authenticated, but RBAC says DELETE /events needs role=admin and this principal does not have it.",
        body: {
          error: { code: "forbidden", message: "Admin role required" },
        },
      };
    }
    if (!eventExists) {
      return {
        status: 404,
        code: "not_found",
        reason:
          "404 — you passed authn AND authz, so now the server can honestly say: that event is already gone.",
        body: { error: { code: "not_found", message: "Event 123 not found" } },
      };
    }
    return {
      status: 200,
      code: "ok",
      reason: "200 — admin JWT, admin-only route: allowed, event deleted.",
      body: { deleted: true, event_id: 123 },
    };
  }

  // Booking reads: ownership check (object-level authorization).
  const owner = actionId === "own-booking" ? "Minh (user_42)" : "Linh (user_77)";
  const bookingId = actionId === "own-booking" ? 789 : 790;
  const isOwner = identityId === "jwt-user" && actionId === "own-booking";
  if (isOwner || identity.role === "admin") {
    return {
      status: 200,
      code: "ok",
      reason: isOwner
        ? "200 — Minh's JWT, Minh's booking: owner matches, allowed."
        : "200 — admin may read any booking (support/refunds need this).",
      body: { booking_id: bookingId, owner, seat: "A12", status: "confirmed" },
    };
  }
  return {
    status: 403,
    code: "forbidden",
    reason:
      identity.kind === "api-key"
        ? "403 Forbidden — the API key authenticates a partner service, not a person; it has no bookings of its own to read."
        : "403 Forbidden — Minh is authenticated, but booking 790 belongs to Linh. Knowing who you are does not make it yours. (Some APIs answer 404 here instead, to avoid confirming the booking exists.)",
    body: {
      error: { code: "forbidden", message: "You do not own this booking" },
    },
  };
}

// ---------------------------------------------------------------------------
// C3 · Actionable errors: one envelope, machine-readable next step
// ---------------------------------------------------------------------------

export type ErrorKind =
  | "validation"
  | "not-found"
  | "conflict"
  | "rate-limited"
  | "server";

export type ErrorSpec = {
  kind: ErrorKind;
  status: number;
  code: string;
  message: string;
  retryable: boolean;
  details: Record<string, unknown> | null;
  method: string;
  path: string;
  requestBody: Record<string, unknown> | null;
  triggerLabel: string;
};

export const ERROR_SPECS: ErrorSpec[] = [
  {
    kind: "validation",
    status: 400,
    code: "validation_failed",
    message: "qty must be at least 1",
    retryable: false,
    details: { field: "qty", issue: "must be >= 1", received: 0 },
    method: "POST",
    path: "/bookings",
    requestBody: { event_id: 123, seat: "A12", qty: 0 },
    triggerLabel: "Book with qty = 0 → 400",
  },
  {
    kind: "not-found",
    status: 404,
    code: "not_found",
    message: "Event 999 does not exist",
    retryable: false,
    details: { resource: "event", id: 999 },
    method: "GET",
    path: "/events/999",
    requestBody: null,
    triggerLabel: "Open event 999 → 404",
  },
  {
    kind: "conflict",
    status: 409,
    code: "seat_taken",
    message: "Seat A12 was just booked by someone else",
    retryable: false,
    details: { seat: "A12", suggestion: "pick another seat" },
    method: "POST",
    path: "/bookings",
    requestBody: { event_id: 123, seat: "A12", qty: 1 },
    triggerLabel: "Book taken seat A12 → 409",
  },
  {
    kind: "rate-limited",
    status: 429,
    code: "rate_limited",
    message: "Too many requests — slow down",
    retryable: true,
    details: { retry_after_seconds: 30 },
    method: "GET",
    path: "/search?q=concert",
    requestBody: null,
    triggerLabel: "Hammer search → 429",
  },
  {
    kind: "server",
    status: 500,
    code: "internal_error",
    message: "Something broke on our side",
    retryable: true,
    details: null,
    method: "POST",
    path: "/checkout",
    requestBody: { booking_id: 789 },
    triggerLabel: "Checkout hits a bug → 500",
  },
];

export function errorSpec(kind: ErrorKind): ErrorSpec {
  const found = ERROR_SPECS.find((s) => s.kind === kind);
  return found ?? ERROR_SPECS[0];
}

export type BuiltError = {
  status: number;
  body: Record<string, unknown>;
};

/**
 * The envelope: { error: { code, message, retryable, request_id, details? } }.
 * `code` is the stable machine-readable part (clients switch on it, never on
 * the human message); `request_id` is what the user quotes to support so the
 * server logs can be found. In vague mode the same failure collapses to
 * { error: "failed" } — same status, zero usable information.
 */
export function buildError(
  kind: ErrorKind,
  requestSeq: number,
  vague: boolean,
): BuiltError {
  const spec = errorSpec(kind);
  if (vague) {
    return { status: spec.status, body: { error: "failed" } };
  }
  const error: Record<string, unknown> = {
    code: spec.code,
    message: spec.message,
    retryable: spec.retryable,
    request_id: `req_${String(requestSeq).padStart(4, "0")}`,
  };
  if (spec.details) error.details = spec.details;
  return { status: spec.status, body: { error } };
}

export type ClientAction = {
  /** "fix-input" | "retry-backoff" | "give-up" | "unknown" */
  action: string;
  label: string;
  /** What the phone can honestly show the user, derived from the envelope. */
  phoneMessage: string;
  /** null when the envelope does not say (vague mode). */
  retryable: boolean | null;
  code: string | null;
};

/**
 * What a well-behaved client does with an error body — derived ONLY from
 * what the envelope carries, which is exactly why vague errors hurt: with
 * { error: "failed" } the client cannot tell "fix your input" from
 * "retry in 30s", so it must guess or show a generic shrug.
 */
export function clientActionFor(body: Record<string, unknown>): ClientAction {
  const error = body.error;
  if (typeof error !== "object" || error === null) {
    return {
      action: "unknown",
      label: "Unknown — envelope says nothing; client must guess",
      phoneMessage: "Something went wrong. Please try again.",
      retryable: null,
      code: null,
    };
  }
  const e = error as Record<string, unknown>;
  const code = typeof e.code === "string" ? e.code : null;
  const retryable = typeof e.retryable === "boolean" ? e.retryable : null;
  const message = typeof e.message === "string" ? e.message : "Request failed";
  const details =
    typeof e.details === "object" && e.details !== null
      ? (e.details as Record<string, unknown>)
      : null;

  switch (code) {
    case "validation_failed":
      return {
        action: "fix-input",
        label: "Fix the input, then resubmit — retrying as-is fails forever",
        phoneMessage: `Check the form: ${message}.`,
        retryable,
        code,
      };
    case "not_found":
      return {
        action: "give-up",
        label: "Give up on this id — retrying will not create it",
        phoneMessage: `${message}. It may have been removed.`,
        retryable,
        code,
      };
    case "seat_taken":
      return {
        action: "give-up",
        label: "Do not retry the same seat — refresh and pick another",
        phoneMessage: `${message}. Pick another seat.`,
        retryable,
        code,
      };
    case "rate_limited": {
      const wait =
        details && typeof details.retry_after_seconds === "number"
          ? details.retry_after_seconds
          : null;
      return {
        action: "retry-backoff",
        label: wait
          ? `Wait ${wait}s (Retry-After), then retry — with backoff + jitter`
          : "Back off, then retry",
        phoneMessage: wait
          ? `Too many requests. Try again in ${wait} seconds.`
          : "Too many requests. Please slow down.",
        retryable,
        code,
      };
    }
    case "internal_error":
      return {
        action: "retry-backoff",
        label: "Retry with exponential backoff (idempotency key if it writes)",
        phoneMessage: `${message}. Please try again in a moment.`,
        retryable,
        code,
      };
    default:
      return {
        action: retryable ? "retry-backoff" : "give-up",
        label: retryable
          ? "Envelope says retryable — back off and retry"
          : "Envelope says not retryable — stop",
        phoneMessage: message,
        retryable,
        code,
      };
  }
}

// ---------------------------------------------------------------------------
// C4 · Status codes: 200 read · 201 created · 202 accepted · 204 no content
// ---------------------------------------------------------------------------

export type JobStatus = "queued" | "processing" | "done";

export type Job = {
  id: string;
  status: JobStatus;
  pollCount: number;
  downloadUrl: string | null;
};

/** Polls needed before the export finishes: processing, processing, done. */
export const POLLS_TO_DONE = 3;

export function createJob(seq: number): Job {
  return {
    id: `job_${seq}`,
    status: "queued",
    pollCount: 0,
    downloadUrl: null,
  };
}

export type PollResult = {
  job: Job;
  status: number; // always 200: the poll itself succeeded
  body: Record<string, unknown>;
  note: string;
};

/**
 * One GET /jobs/{id}. The job advances one step per poll in this simulator
 * (a real worker advances it in the background). Polling a done job is
 * idempotent: same 200, same download URL, no state change.
 */
export function pollJob(prev: Job): PollResult {
  if (prev.status === "done") {
    return {
      job: prev,
      status: 200,
      body: {
        job_id: prev.id,
        status: "done",
        download_url: prev.downloadUrl,
      },
      note: "200 — already done; polling again is harmless and returns the same result.",
    };
  }
  const pollCount = prev.pollCount + 1;
  const done = pollCount >= POLLS_TO_DONE;
  const job: Job = {
    id: prev.id,
    status: done ? "done" : "processing",
    pollCount,
    downloadUrl: done ? `https://files.example.com/exports/${prev.id}.csv` : null,
  };
  return {
    job,
    status: 200,
    body: done
      ? { job_id: job.id, status: "done", download_url: job.downloadUrl }
      : { job_id: job.id, status: "processing", poll_count: pollCount },
    note: done
      ? "200 — done at last, with the download URL. The 202 earlier only ever promised 'accepted', not 'finished'."
      : `200 — the poll succeeded; the job is still processing (poll ${pollCount}). Keep polling with backoff, or better: let the server call a webhook.`,
  };
}

/** POST /bookings → 201 Created + Location of the new resource. */
export function createBooking(seq: number): {
  status: number;
  body: Record<string, unknown>;
  location: string;
} {
  const id = 900 + seq;
  const location = `/bookings/${id}`;
  return {
    status: 201,
    location,
    body: {
      booking_id: id,
      status: "confirmed",
      headers: { Location: location },
    },
  };
}
