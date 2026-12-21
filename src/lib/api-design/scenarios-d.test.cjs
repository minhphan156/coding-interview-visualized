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
const d = require("./scenarios-d.ts");

// D1 versioning
test("rename breaks old app ($NaN), new app reads cents", () => {
  assert.equal(d.outcomeFor("rename", "old").render.display, "$NaN");
  assert.equal(d.outcomeFor("rename", "old").render.broken, true);
  assert.equal(d.outcomeFor("rename", "new").render.display, "$100");
  assert.equal(d.isBreaking("rename"), true);
});
test("additive and /v2 keep old app working; remove breaks everyone", () => {
  for (const change of ["baseline", "additive", "v2"]) {
    assert.equal(d.outcomeFor(change, "old").render.display, "$100", change);
    assert.equal(d.isBreaking(change), false, change);
  }
  assert.equal(d.outcomeFor("additive", "new").render.sourceField, "price_cents / 100");
  assert.equal(d.outcomeFor("v2", "old").path, "/v1/events/123");
  assert.equal(d.outcomeFor("v2", "new").path, "/v2/events/123");
  assert.equal(d.outcomeFor("remove", "old").render.broken, true);
  assert.equal(d.outcomeFor("remove", "new").render.broken, true);
});

// D2 stateless + replicas
test("session is pinned to Server A; JWT works on any server", () => {
  const s = d.login("session");
  assert.equal(d.checkAuth(s, "A").status, 200);
  assert.equal(d.checkAuth(s, "B").status, 401);
  const j = d.login("jwt");
  assert.equal(d.checkAuth(j, "A").status, 200);
  assert.equal(d.checkAuth(j, "B").status, 200);
});
test("restart kills session, JWT survives; logged-out is 401", () => {
  assert.equal(d.checkAuth(d.restartServers(d.login("session")), "A").status, 401);
  assert.equal(d.checkAuth(d.restartServers(d.login("jwt")), "B").status, 200);
  assert.equal(d.checkAuth(d.loggedOut(), "A").status, 401);
});
test("replica read is stale until replication catches up", () => {
  let r = { primary: 100, replica: 100 };
  r = d.writePrice(r, 120);
  assert.deepEqual(
    { v: d.readPrice(r, "replica").value, stale: d.readPrice(r, "replica").stale },
    { v: 100, stale: true },
  );
  assert.equal(d.readPrice(r, "primary").value, 120);
  r = d.replicate(r);
  assert.equal(d.readPrice(r, "replica").value, 120);
  assert.equal(d.readPrice(r, "replica").stale, false);
});

// D3 principles
test("scoring: defaults 3/9, all-on 9/9, all-off 0/9", () => {
  assert.equal(d.scorePrinciples(d.DEFAULT_CHOICES).score, 3);
  const all = Object.fromEntries(d.PRINCIPLES.map((p) => [p.id, true]));
  assert.equal(d.scorePrinciples(all).score, 9);
  const none = Object.fromEntries(d.PRINCIPLES.map((p) => [p.id, false]));
  const scored = d.scorePrinciples(none);
  assert.equal(scored.score, 0);
  assert.equal(scored.results.length, 9);
});
test("request + response reflect choices (auth, status, envelope, path)", () => {
  const all = Object.fromEntries(d.PRINCIPLES.map((p) => [p.id, true]));
  const req = d.buildBookingRequest(all);
  assert.match(req.path, /^\/v1\/bookings\?limit=20/);
  assert.ok(req.headers.Authorization.includes("JWT"));
  assert.equal(req.headers["Idempotency-Key"], "bk_7f3a");
  assert.deepEqual(req.body, { eventId: 123, seatId: "A1" });
  assert.equal(d.bookingResponse(all).status, 201);

  const noAuth = { ...all, authHeader: false };
  assert.equal(d.bookingResponse(noAuth).status, 401);
  assert.equal(d.bookingResponse(noAuth).body.error.code, "unauthorized");
  assert.equal(
    d.bookingResponse({ ...noAuth, errorEnvelope: false }).body.message,
    "oops",
  );
  assert.equal(d.bookingResponse({ ...all, leastSurpriseStatus: false }).status, 200);
  assert.match(d.buildBookingRequest({ ...all, nounUrl: false }).path, /createBooking/);
  assert.equal(
    d.buildBookingRequest({ ...all, versionedPath: false }).path.startsWith("/v1"),
    false,
  );
});

// D4 interview script
test("budget is exactly 5 minutes across 8 steps", () => {
  assert.equal(d.INTERVIEW_STEPS.length, 8);
  assert.equal(d.TOTAL_BUDGET_SECONDS, 300);
});
test("order validation: correct next, wrong next names the expected step", () => {
  assert.equal(d.validateStep([], "clarify").correct, true);
  const wrong = d.validateStep([], "endpoints");
  assert.equal(wrong.correct, false);
  assert.equal(wrong.expectedId, "clarify");
  assert.match(wrong.feedback, /Clarify/);
  assert.equal(d.validateStep(["clarify", "resources"], "endpoints").correct, true);
});
test("script, elapsed, completion, deterministic unsolved shuffle", () => {
  const ids = d.INTERVIEW_STEPS.map((s) => s.id);
  assert.equal(d.isComplete(ids), true);
  assert.equal(d.isComplete(ids.slice(0, 7)), false);
  assert.equal(d.elapsedSeconds(ids), 300);
  assert.equal(d.scriptFor(ids)[7].id, "deep-dive");
  const shuffled = d.shuffledStepIds(7);
  assert.deepEqual([...shuffled].sort(), [...ids].sort());
  assert.notDeepEqual(shuffled, ids);
  assert.notEqual(shuffled[0], "clarify");
  assert.deepEqual(d.shuffledStepIds(7), shuffled);
});
