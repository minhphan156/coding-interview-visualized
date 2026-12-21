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
const lib = require("./scenarios-a.ts");

// ------------------------------------------------------------------ A1
test("A1 REST makes 3 calls, RPC and GraphQL make 1 each", () => {
  assert.equal(lib.planApiTypes("rest").calls.length, 3);
  assert.equal(lib.planApiTypes("rpc").calls.length, 1);
  assert.equal(lib.planApiTypes("graphql").calls.length, 1);
});

test("A1 REST over-fetches and moves the most bytes", () => {
  const rest = lib.planApiTypes("rest");
  const rpc = lib.planApiTypes("rpc");
  const gql = lib.planApiTypes("graphql");
  assert.ok(rest.overFetchFields.length > 0);
  assert.deepEqual(rpc.overFetchFields, []);
  assert.deepEqual(gql.overFetchFields, []);
  assert.ok(rest.totalBytes > rpc.totalBytes);
  assert.ok(rest.totalBytes > gql.totalBytes);
});

test("A1 every style delivers the same screen data", () => {
  const rest = lib.planApiTypes("rest").calls;
  assert.equal(rest[0].responseBody.name, lib.SCREEN.eventName);
  assert.equal(rest[1].responseBody.name, lib.SCREEN.venueName);
  assert.equal(rest[2].responseBody.status, lib.SCREEN.bookingStatus);
  const rpc = lib.planApiTypes("rpc").calls[0].responseBody;
  assert.equal(rpc.venue_name, lib.SCREEN.venueName);
  const gql = lib.planApiTypes("graphql").calls[0].responseBody;
  assert.equal(gql.data.event.myBooking.status, lib.SCREEN.bookingStatus);
  assert.match(
    lib.planApiTypes("graphql").calls[0].requestBody.query,
    /myBooking \{ status \}/,
  );
});

test("byteSize counts UTF-8 JSON bytes", () => {
  assert.equal(lib.byteSize({ a: 1 }), Buffer.byteLength('{"a":1}'));
  assert.ok(lib.byteSize({ a: "é" }) > lib.byteSize({ a: "e" }));
});

// ------------------------------------------------------------------ A2
test("A2 matching proto passes, renamed client field is rejected 400", () => {
  const ok = lib.checkProtoCompat(
    lib.clientProtoFields(false),
    lib.SERVER_PROTO_FIELDS,
  );
  assert.equal(ok.ok, true);
  assert.equal(ok.status, 200);
  const bad = lib.checkProtoCompat(
    lib.clientProtoFields(true),
    lib.SERVER_PROTO_FIELDS,
  );
  assert.equal(bad.ok, false);
  assert.equal(bad.status, 400);
  assert.deepEqual(bad.unknownFields, ["eventId"]);
  assert.match(bad.error, /unknown field "eventId"/);
});

test("A2 proto snippet shows the rename only in mismatch mode", () => {
  assert.match(lib.protoSnippet(false), /int64 event_id = 1;/);
  assert.match(lib.protoSnippet(true), /int64 eventId = 1;/);
});

test("A2 HTTP/2 multiplexes: 1 connection, finishes ~4x sooner", () => {
  const h1 = lib.planStreams("http1");
  const h2 = lib.planStreams("http2");
  assert.equal(h2.connections, 1);
  assert.equal(h2.handshakes, 1);
  assert.equal(h2.streams.length, 4);
  assert.deepEqual(
    h2.streams.map((s) => s.id),
    [1, 3, 5, 7],
  );
  assert.equal(h1.totalMs, 4 * lib.STREAM_LATENCY_MS);
  assert.ok(h2.totalMs < h1.totalMs / 2);
  // Sequential finishes are strictly increasing by one latency each.
  assert.deepEqual(
    h1.streams.map((s) => s.finishMs),
    [450, 900, 1350, 1800],
  );
});

// ------------------------------------------------------------------ A3
test("A3 field filtering returns only picked fields, in schema order", () => {
  const picked = lib.filterEventFields(lib.GRAPHQL_EVENT, ["venue", "name"]);
  assert.deepEqual(Object.keys(picked), ["name", "venue"]);
  assert.equal(picked.name, lib.SCREEN.eventName);
  assert.equal(lib.graphqlQuery(["venue", "name"]), "{ event(id: 123) { name venue } }");
});

test("A3 fewer picked fields = fewer bytes than the full record", () => {
  const small = lib.graphqlFieldResponse(["name", "date"]);
  const all = lib.graphqlFieldResponse(lib.GRAPHQL_FIELDS);
  assert.ok(small.bytes < all.bytes);
  assert.ok(small.bytes < small.fullBytes);
  assert.deepEqual(Object.keys(small.body.data.event), ["name", "date"]);
});

test("A3 N+1: DataLoader off = 1+5 calls, on = 2 batched calls", () => {
  const off = lib.planEventVenues(false);
  assert.equal(off.totalCalls, 6);
  assert.equal(off.calls.filter((c) => c.path.startsWith("/venues/")).length, 5);
  const on = lib.planEventVenues(true);
  assert.equal(on.totalCalls, 2);
  // Deduped: venues 9,10,11 only, despite 5 events.
  assert.equal(on.calls[1].path, "/venues?ids=9,10,11");
  // Same rendered rows either way.
  assert.deepEqual(off.rows, on.rows);
  assert.equal(off.rows.length, 5);
  assert.equal(off.rows[0].venue, "Harbor Arena");
});

// ------------------------------------------------------------------ A4
test("A4 sellSeat decrements and bumps version, stops at sold out", () => {
  const s1 = lib.sellSeat(lib.INITIAL_SEATS);
  assert.deepEqual(s1, { available: 11, version: 1 });
  assert.deepEqual(lib.sellSeat({ available: 0, version: 12 }), {
    available: 0,
    version: 12,
  });
});

test("A4 polling: unchanged poll is wasted, changed poll syncs", () => {
  const server = lib.INITIAL_SEATS;
  const wasted = lib.pollSeats(server, { ...server });
  assert.equal(wasted.wasted, true);
  assert.equal(wasted.changed, false);
  const afterSale = lib.sellSeat(server);
  const synced = lib.pollSeats(afterSale, { ...server });
  assert.equal(synced.wasted, false);
  assert.deepEqual(synced.client, afterSale);
});

test("A4 sale pushes instantly on SSE/WebSocket, polling goes stale", () => {
  const client = { ...lib.INITIAL_SEATS };
  const server = lib.sellSeat(lib.INITIAL_SEATS);
  for (const mode of ["sse", "websocket"]) {
    const r = lib.applySaleToClient(mode, client, server);
    assert.equal(r.pushed, true);
    assert.equal(lib.isStale(r.client, server), false);
  }
  const r = lib.applySaleToClient("polling", client, server);
  assert.equal(r.pushed, false);
  assert.equal(lib.isStale(r.client, server), true);
  assert.equal(r.client.available, 12); // phone still shows the old count
});
