/* eslint-disable @typescript-eslint/no-require-imports -- Node loads the TypeScript module without a separate runner. */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
require.extensions[".ts"] = (module, filename) => {
  module._compile(
    ts.transpileModule(fs.readFileSync(filename, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    }).outputText,
    filename,
  );
};
const lib = require("./scenarios-c.ts");

// --- C1 · rate limiter ------------------------------------------------------

test("C1: five wrong passwords pass the limiter, the sixth is 429", () => {
  let state = lib.createRateState();
  for (let i = 1; i <= 5; i++) {
    const d = lib.attemptLogin(state, { ip: lib.BASE_IP, user: lib.LOGIN_USER, now: 0 });
    assert.equal(d.allowed, true, `attempt ${i} allowed`);
    assert.equal(d.status, 401);
    assert.equal(d.ipCount, i);
    assert.equal(d.userCount, i);
    state = d.state;
  }
  const blocked = lib.attemptLogin(state, {
    ip: lib.BASE_IP,
    user: lib.LOGIN_USER,
    now: 0,
  });
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.status, 429);
  assert.deepEqual([...blocked.blockedBy].sort(), ["per-ip", "per-user"]);
  assert.equal(blocked.retryAfterSeconds, 60);
});

test("C1: distributed IPs never trip per-IP; per-user still trips", () => {
  let state = lib.createRateState();
  for (let i = 1; i <= 5; i++) {
    const ip = lib.ipForAttempt(true, i);
    const d = lib.attemptLogin(state, { ip, user: lib.LOGIN_USER, now: 0 });
    assert.equal(d.allowed, true);
    assert.equal(d.ipCount, 1, "each fresh IP counts once");
    state = d.state;
  }
  assert.equal(lib.maxIpCount(state, 0), 1);
  assert.equal(lib.distinctIpCount(state), 5);
  const blocked = lib.attemptLogin(state, {
    ip: lib.ipForAttempt(true, 6),
    user: lib.LOGIN_USER,
    now: 0,
  });
  assert.equal(blocked.status, 429);
  assert.deepEqual(blocked.blockedBy, ["per-user"]);
});

test("C1: blocked attempts are not counted and Retry-After counts down", () => {
  let state = lib.createRateState();
  for (let i = 0; i < 5; i++) {
    state = lib.attemptLogin(state, { ip: lib.BASE_IP, user: lib.LOGIN_USER, now: 10 }).state;
  }
  const at30 = lib.attemptLogin(state, { ip: lib.BASE_IP, user: lib.LOGIN_USER, now: 30 });
  assert.equal(at30.status, 429);
  assert.equal(at30.retryAfterSeconds, 40); // oldest (t=10) leaves window at t=70
  const at69 = lib.attemptLogin(at30.state, { ip: lib.BASE_IP, user: lib.LOGIN_USER, now: 69 });
  assert.equal(at69.retryAfterSeconds, 1);
  // Window has slid past every counted attempt: login works again, and the
  // earlier blocked retries did not extend the lockout.
  const at70 = lib.attemptLogin(at69.state, { ip: lib.BASE_IP, user: lib.LOGIN_USER, now: 70 });
  assert.equal(at70.allowed, true);
  assert.equal(at70.status, 401);
  assert.equal(at70.userCount, 1);
});

test("C1: per-IP cap also protects other accounts from one noisy IP", () => {
  let state = lib.createRateState();
  for (let i = 0; i < 5; i++) {
    state = lib.attemptLogin(state, { ip: lib.BASE_IP, user: `victim${i}@x.io`, now: 0 }).state;
  }
  const d = lib.attemptLogin(state, { ip: lib.BASE_IP, user: "fresh@x.io", now: 0 });
  assert.equal(d.status, 429);
  assert.deepEqual(d.blockedBy, ["per-ip"]);
});

// --- C2 · auth matrix -------------------------------------------------------

test("C2: no credentials is always 401, on every route", () => {
  for (const action of lib.AUTH_ACTIONS) {
    const d = lib.decideAuth("none", action.id, true);
    assert.equal(d.status, 401, action.id);
    assert.equal(d.code, "unauthenticated");
  }
});

test("C2: wrong owner is 403, not 401 (authenticated, not allowed)", () => {
  assert.equal(lib.decideAuth("jwt-user", "own-booking", true).status, 200);
  const other = lib.decideAuth("jwt-user", "other-booking", true);
  assert.equal(other.status, 403);
  assert.equal(other.code, "forbidden");
  assert.equal(lib.decideAuth("jwt-admin", "other-booking", true).status, 200);
  assert.equal(lib.decideAuth("api-key", "own-booking", true).status, 403);
});

test("C2: RBAC — only admin deletes; re-delete is 404 for admin only", () => {
  assert.equal(lib.decideAuth("jwt-user", "delete-event", true).status, 403);
  assert.equal(lib.decideAuth("api-key", "delete-event", true).status, 403);
  assert.equal(lib.decideAuth("jwt-admin", "delete-event", true).status, 200);
  assert.equal(lib.decideAuth("jwt-admin", "delete-event", false).status, 404);
  // Authz still precedes existence for everyone else.
  assert.equal(lib.decideAuth("jwt-user", "delete-event", false).status, 403);
  assert.equal(lib.decideAuth("none", "delete-event", false).status, 401);
});

test("C2: partner route wants an API key; JWTs get 403", () => {
  assert.equal(lib.decideAuth("api-key", "partner-feed", true).status, 200);
  assert.equal(lib.decideAuth("jwt-user", "partner-feed", true).status, 403);
  assert.equal(lib.decideAuth("jwt-admin", "partner-feed", true).status, 403);
});

// --- C3 · error envelope + client action ------------------------------------

test("C3: envelope carries code/message/retryable/request_id/details", () => {
  const { status, body } = lib.buildError("validation", 7, false);
  assert.equal(status, 400);
  assert.equal(body.error.code, "validation_failed");
  assert.equal(body.error.retryable, false);
  assert.equal(body.error.request_id, "req_0007");
  assert.equal(body.error.details.field, "qty");
  assert.equal(body.error.details.received, 0);
});

test("C3: retryable flags — 409 no, 429/500 yes, 400/404 no", () => {
  const expected = {
    validation: [400, false],
    "not-found": [404, false],
    conflict: [409, false],
    "rate-limited": [429, true],
    server: [500, true],
  };
  for (const [kind, [status, retryable]] of Object.entries(expected)) {
    const built = lib.buildError(kind, 1, false);
    assert.equal(built.status, status, kind);
    assert.equal(built.body.error.retryable, retryable, kind);
  }
});

test("C3: client action mapping — fix input / give up / retry with backoff", () => {
  const action = (kind) => lib.clientActionFor(lib.buildError(kind, 1, false).body);
  assert.equal(action("validation").action, "fix-input");
  assert.match(action("validation").phoneMessage, /qty/);
  assert.equal(action("not-found").action, "give-up");
  assert.equal(action("conflict").action, "give-up");
  assert.equal(action("conflict").retryable, false);
  assert.equal(action("rate-limited").action, "retry-backoff");
  assert.match(action("rate-limited").label, /30s/);
  assert.equal(action("server").action, "retry-backoff");
  assert.equal(action("server").retryable, true);
});

test("C3: vague mode keeps the status but the client learns nothing", () => {
  for (const spec of lib.ERROR_SPECS) {
    const built = lib.buildError(spec.kind, 3, true);
    assert.equal(built.status, spec.status);
    assert.deepEqual(built.body, { error: "failed" });
    const client = lib.clientActionFor(built.body);
    assert.equal(client.action, "unknown");
    assert.equal(client.retryable, null);
    assert.equal(client.phoneMessage, "Something went wrong. Please try again.");
  }
});

// --- C4 · status codes + job lifecycle --------------------------------------

test("C4: booking creation is 201 with a Location", () => {
  const created = lib.createBooking(1);
  assert.equal(created.status, 201);
  assert.equal(created.location, "/bookings/901");
  assert.equal(created.body.headers.Location, "/bookings/901");
});

test("C4: job polls processing, processing, done — then stays done", () => {
  let job = lib.createJob(1);
  assert.equal(job.status, "queued");
  assert.equal(job.pollCount, 0);

  let r = lib.pollJob(job);
  assert.equal(r.status, 200);
  assert.equal(r.job.status, "processing");
  assert.equal(r.job.pollCount, 1);
  assert.equal(r.body.download_url, undefined);

  r = lib.pollJob(r.job);
  assert.equal(r.job.status, "processing");
  assert.equal(r.job.pollCount, 2);

  r = lib.pollJob(r.job);
  assert.equal(r.job.status, "done");
  assert.equal(r.job.pollCount, 3);
  assert.match(r.body.download_url, /job_1\.csv$/);

  const again = lib.pollJob(r.job);
  assert.equal(again.status, 200);
  assert.equal(again.job.status, "done");
  assert.equal(again.job.pollCount, 3, "polling a done job changes nothing");
  assert.equal(again.body.download_url, r.body.download_url);
});
