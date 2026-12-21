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
const { seedDb, handleRequest, chargeCount } = require("./simulator.ts");

function buy(db, ticketId, key) {
  return handleRequest(db, {
    method: "POST",
    path: "/events/123/bookings",
    headers: { "Idempotency-Key": key },
    body: { ticket_id: ticketId },
  });
}

test("simulator: GET endpoints read without changing state", () => {
  const db = seedDb();
  const list = handleRequest(db, { method: "GET", path: "/events" });
  assert.equal(list.response.status, 200);
  assert.equal(list.response.body.events.length, 3);

  const detail = handleRequest(db, { method: "GET", path: "/events/123" });
  assert.equal(detail.response.status, 200);
  assert.equal(detail.response.body.venue_id, 9);

  const venue = handleRequest(db, { method: "GET", path: "/venues/9" });
  assert.equal(venue.response.status, 200);
  assert.equal(venue.response.body.name, "Skyline Arena");

  const tickets = handleRequest(db, { method: "GET", path: "/events/123/tickets" });
  assert.equal(tickets.response.status, 200);
  assert.equal(tickets.response.body.tickets.length, 4);

  // Input db untouched, no charges from reads.
  assert.equal(chargeCount(db), 0);
  assert.equal(db.tickets.find((t) => t.id === "t-a1").status, "available");
});

test("simulator: booking creates a row, flips the ticket, charges once", () => {
  const { db, response } = buy(seedDb(), "t-a1", "buy-1");
  assert.equal(response.status, 201);
  assert.equal(response.body.id, 789);
  assert.equal(response.body.seat, "A1");
  assert.equal(chargeCount(db), 1);
  assert.equal(db.tickets.find((t) => t.id === "t-a1").status, "booked");

  const confirmation = handleRequest(db, { method: "GET", path: "/bookings/789" });
  assert.equal(confirmation.response.status, 200);
  assert.equal(confirmation.response.body.status, "confirmed");
});

test("simulator: retry with the SAME idempotency key replays, no second charge", () => {
  const first = buy(seedDb(), "t-a1", "buy-1");
  // The response was "lost" — the phone retries the identical purchase.
  const retry = buy(first.db, "t-a1", "buy-1");
  assert.equal(retry.response.status, 200);
  assert.equal(retry.response.body.id, 789);
  assert.equal(retry.response.body.replayed, true);
  assert.equal(chargeCount(retry.db), 1);
  assert.equal(retry.db.bookings.length, 1);
});

test("simulator: retry with a NEW key is a new purchase and charges again", () => {
  const first = buy(seedDb(), "t-a1", "buy-1");
  const second = buy(first.db, "t-a2", "buy-2");
  assert.equal(second.response.status, 201);
  assert.equal(second.response.body.id, 790);
  assert.equal(chargeCount(second.db), 2);
});

test("simulator: buying a booked ticket is a 409 error envelope", () => {
  // t-a3 is seeded booked (sold out).
  const soldOut = buy(seedDb(), "t-a3", "buy-1");
  assert.equal(soldOut.response.status, 409);
  assert.equal(soldOut.response.body.error.code, "ticket_unavailable");
  assert.equal(chargeCount(soldOut.db), 0);

  // Same for a ticket someone just bought, under a fresh key.
  const first = buy(seedDb(), "t-a1", "buy-1");
  const clash = buy(first.db, "t-a1", "buy-2");
  assert.equal(clash.response.status, 409);
  assert.equal(chargeCount(clash.db), 1);
});

test("simulator: unknown resources are 404 envelopes", () => {
  const db = seedDb();
  for (const path of ["/events/999", "/venues/999", "/bookings/999", "/events/999/tickets"]) {
    const { response } = handleRequest(db, { method: "GET", path });
    assert.equal(response.status, 404, path);
    assert.equal(response.body.error.code, "not_found", path);
  }
});
