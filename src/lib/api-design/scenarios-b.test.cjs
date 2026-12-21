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
const lib = require("./scenarios-b.ts");

// ------------------------------------------------------------- B1 ---

test("B1: every challenge has exactly one correct resource rewrite", () => {
  assert.equal(lib.REWRITE_CHALLENGES.length, 4);
  for (const challenge of lib.REWRITE_CHALLENGES) {
    assert.equal(challenge.choices.length, 3, challenge.id);
    const correct = challenge.choices.filter((c) => c.correct);
    assert.equal(correct.length, 1, challenge.id);
    assert.ok(correct[0].status === 200 || correct[0].status === 201);
    for (const wrong of challenge.choices.filter((c) => !c.correct)) {
      assert.ok(
        wrong.status === 404 || wrong.status === 405,
        `${challenge.id}/${wrong.id} should teach with 404/405`,
      );
    }
  }
});

test("B1: answer key is the resource-shaped endpoint for each bad verb", () => {
  const key = Object.fromEntries(
    lib.REWRITE_CHALLENGES.map((c) => {
      const good = c.choices.find((choice) => choice.correct);
      return [`${c.badMethod} ${c.badPath}`, `${good.method} ${good.path}`];
    }),
  );
  assert.deepEqual(key, {
    "POST /bookTicket": "POST /bookings",
    "GET /getUserBookings": "GET /users/me/bookings",
    "POST /cancelBooking": "DELETE /bookings/789",
    "POST /processPayment": "POST /payments",
  });
});

test("B1: scoring — 100 first try, 50 after a wrong pick, no double count", () => {
  let state = lib.seedRewriteGame();

  // Wrong pick first: teaching status, no points, not solved.
  let result = lib.applyRewritePick(state, "book-ticket", "book-ticket-verb");
  state = result.state;
  assert.equal(result.correct, false);
  assert.equal(result.response.status, 404);
  assert.equal(state.score, 0);
  assert.deepEqual(state.solved, []);

  // Then correct: solved for 50 (a wrong pick came first).
  result = lib.applyRewritePick(state, "book-ticket", "book-ticket-good");
  state = result.state;
  assert.equal(result.correct, true);
  assert.equal(result.response.status, 201);
  assert.equal(result.pointsAwarded, 50);
  assert.equal(state.score, 50);

  // Re-picking the correct answer awards nothing twice.
  result = lib.applyRewritePick(state, "book-ticket", "book-ticket-good");
  state = result.state;
  assert.equal(result.pointsAwarded, 0);
  assert.equal(state.score, 50);
  assert.equal(state.attempts["book-ticket"], 3);

  // First-try solve on another challenge: full 100.
  result = lib.applyRewritePick(state, "process-payment", "process-payment-good");
  state = result.state;
  assert.equal(result.pointsAwarded, 100);
  assert.equal(state.score, 150);
  assert.equal(lib.rewriteMaxScore(), 400);
});

// ------------------------------------------------------------- B2 ---

test("B2: correct POST parses path/query/body/headers into their slots", () => {
  const request = lib.buildPartsRequest(lib.DEFAULT_PARTS_CONFIG);
  assert.equal(request.method, "POST");
  assert.equal(request.path, "/events/123/bookings");
  assert.deepEqual(request.body, { ticket_id: "T-1", qty: 2 });
  assert.deepEqual(request.headers, {
    "Idempotency-Key": lib.IDEMPOTENCY_KEY_VALUE,
  });

  const echo = lib.echoPartsRequest(request);
  assert.equal(echo.status, 201);
  assert.deepEqual(echo.parsed.path_params, { event_id: "123" });
  assert.deepEqual(echo.parsed.body, { ticket_id: "T-1", qty: 2 });
  assert.deepEqual(echo.parsed.headers, {
    "idempotency-key": lib.IDEMPOTENCY_KEY_VALUE,
  });
  assert.deepEqual(echo.mistakes, []);
});

test("B2: correct GET carries filter/sort/limit in the query, no body", () => {
  const echo = lib.handlePartsConfig({
    ...lib.DEFAULT_PARTS_CONFIG,
    method: "GET",
  });
  assert.equal(echo.status, 200);
  assert.deepEqual(echo.parsed.path_params, { event_id: "123" });
  assert.deepEqual(echo.parsed.query, {
    city: "San Jose",
    sort: "price",
    limit: "2",
  });
  assert.equal(echo.parsed.body, null);
  assert.equal(echo.response.body.filtered_by_city, true);
  assert.deepEqual(echo.mistakes, []);
});

test("B2: mistake — id in query instead of path 404s, no path param", () => {
  const config = { ...lib.DEFAULT_PARTS_CONFIG, idInQuery: true };
  const request = lib.buildPartsRequest(config);
  assert.equal(request.path, "/events/bookings?event_id=123");

  const echo = lib.echoPartsRequest(request);
  assert.equal(echo.status, 404);
  assert.deepEqual(echo.parsed.path_params, {});
  assert.equal(echo.parsed.query.event_id, "123");
  assert.ok(echo.mistakes.includes("id_in_query"));
});

test("B2: mistake — filter in GET body is ignored, list is unfiltered", () => {
  const echo = lib.handlePartsConfig({
    ...lib.DEFAULT_PARTS_CONFIG,
    method: "GET",
    filterInBody: true,
  });
  assert.equal(echo.status, 200);
  assert.equal(echo.parsed.query.city, undefined);
  assert.equal(echo.parsed.body, null);
  assert.deepEqual(echo.ignored.body, { city: "San Jose" });
  assert.equal(echo.response.body.filtered_by_city, false);
  assert.ok(echo.mistakes.includes("filter_in_get_body"));
});

test("B2: POST without Idempotency-Key still works but is flagged", () => {
  const echo = lib.handlePartsConfig({
    ...lib.DEFAULT_PARTS_CONFIG,
    includeIdempotencyKey: false,
  });
  assert.equal(echo.status, 201);
  assert.deepEqual(echo.parsed.headers, {});
  assert.ok(echo.mistakes.includes("missing_idempotency_key"));
});

// ------------------------------------------------------------- B3 ---

test("B3: offset paging duplicates the boundary item after a top insert", () => {
  let events = lib.seedPageEvents();
  const page1 = lib.pageByOffset(events, {
    offset: 0,
    limit: lib.PAGE_SIZE,
    city: null,
  });
  assert.deepEqual(page1.items.map((e) => e.id), [9, 8, 7]);
  assert.equal(page1.nextOffset, 3);

  // Someone inserts a new event at the top mid-scroll…
  events = lib.insertEventAtTop(events, 1).events;

  // …so "skip 3" now lands one item earlier than the reader left off.
  const page2 = lib.pageByOffset(events, {
    offset: page1.nextOffset,
    limit: lib.PAGE_SIZE,
    city: null,
  });
  assert.deepEqual(page2.items.map((e) => e.id), [7, 6, 5]);

  const seen = [...page1.items, ...page2.items].map((e) => e.id);
  assert.deepEqual(lib.duplicateIds(seen), [7]);
});

test("B3: cursor paging is stable across the same top insert", () => {
  let events = lib.seedPageEvents();
  const page1 = lib.pageByCursor(events, {
    cursor: null,
    limit: lib.PAGE_SIZE,
    city: null,
  });
  assert.deepEqual(page1.items.map((e) => e.id), [9, 8, 7]);
  assert.equal(page1.nextCursor, "cur_7");

  events = lib.insertEventAtTop(events, 1).events;

  const page2 = lib.pageByCursor(events, {
    cursor: page1.nextCursor,
    limit: lib.PAGE_SIZE,
    city: null,
  });
  // Anchored after id 7: no duplicate, no skip, insert stays above.
  assert.deepEqual(page2.items.map((e) => e.id), [6, 5, 4]);
  const seen = [...page1.items, ...page2.items].map((e) => e.id);
  assert.deepEqual(lib.duplicateIds(seen), []);
});

test("B3: city filter narrows the list before paging (both modes)", () => {
  const events = lib.seedPageEvents();
  const offset = lib.pageByOffset(events, {
    offset: 0,
    limit: lib.PAGE_SIZE,
    city: "San Jose",
  });
  assert.deepEqual(offset.items.map((e) => e.id), [9, 7, 6]);
  assert.equal(offset.totalMatching, 6);
  assert.equal(offset.hasMore, true);

  const cursor = lib.pageByCursor(events, {
    cursor: null,
    limit: lib.PAGE_SIZE,
    city: "San Jose",
  });
  assert.deepEqual(cursor.items.map((e) => e.id), [9, 7, 6]);
  assert.equal(cursor.nextCursor, "cur_6");
});

test("B3: paging to the end reports hasMore=false and no phantom page", () => {
  const events = lib.seedPageEvents();
  const last = lib.pageByOffset(events, {
    offset: 6,
    limit: lib.PAGE_SIZE,
    city: null,
  });
  assert.deepEqual(last.items.map((e) => e.id), [3, 2, 1]);
  assert.equal(last.hasMore, false);

  const cursorLast = lib.pageByCursor(events, {
    cursor: "cur_4",
    limit: lib.PAGE_SIZE,
    city: null,
  });
  assert.deepEqual(cursorLast.items.map((e) => e.id), [3, 2, 1]);
  assert.equal(cursorLast.hasMore, false);
  assert.equal(lib.decodeCursor("nonsense"), null);
  assert.equal(lib.decodeCursor(null), null);
});

// ------------------------------------------------------------- B4 ---

test("B4: GET repeated 3x never changes the booking or its hash", () => {
  let state = lib.seedIdempotentState();
  const hash = lib.bookingHash(state);
  for (let i = 0; i < 3; i++) {
    const result = lib.applyIdempotentAction(state, { kind: "GET" });
    state = result.state;
    assert.equal(result.status, 200);
    assert.equal(result.bookingChanged, false);
    assert.equal(result.hashAfter, hash);
  }
  assert.equal(state.counts.GET, 3);
  assert.equal(state.booking.seat, "A1");
});

test("B4: PUT seat=A2 repeated lands on the same final state", () => {
  let state = lib.seedIdempotentState();
  const first = lib.applyIdempotentAction(state, { kind: "PUT", seat: "A2" });
  state = first.state;
  assert.equal(first.status, 200);
  assert.equal(first.bookingChanged, true);
  assert.equal(state.booking.seat, "A2");

  const second = lib.applyIdempotentAction(state, { kind: "PUT", seat: "A2" });
  state = second.state;
  assert.equal(second.status, 200);
  assert.equal(second.bookingChanged, false);
  assert.equal(second.hashAfter, first.hashAfter);
  assert.equal(state.counts.PUT, 2);
});

test("B4: DELETE twice — 200 then 404, but the final state is identical", () => {
  let state = lib.seedIdempotentState();
  const first = lib.applyIdempotentAction(state, { kind: "DELETE" });
  state = first.state;
  assert.equal(first.status, 200);
  assert.equal(state.booking.status, "deleted");

  const second = lib.applyIdempotentAction(state, { kind: "DELETE" });
  state = second.state;
  assert.equal(second.status, 404);
  assert.equal(second.bookingChanged, false);
  assert.equal(second.hashAfter, first.hashAfter);
  assert.equal(state.booking.status, "deleted");
  assert.equal(state.counts.DELETE, 2);
});

test("B4: POST payment without a key charges on every repeat", () => {
  let state = lib.seedIdempotentState();
  for (let i = 0; i < 2; i++) {
    const result = lib.applyIdempotentAction(state, {
      kind: "POST_PAYMENT",
      withKey: false,
    });
    state = result.state;
    assert.equal(result.status, 201);
  }
  assert.equal(lib.chargesWithoutKey(state), 2);
  assert.equal(state.charges.length, 2);
  assert.notEqual(state.charges[0].id, state.charges[1].id);
});

test("B4: POST payment with a key replays instead of re-charging", () => {
  let state = lib.seedIdempotentState();
  const first = lib.applyIdempotentAction(state, {
    kind: "POST_PAYMENT",
    withKey: true,
  });
  state = first.state;
  assert.equal(first.status, 201);

  const second = lib.applyIdempotentAction(state, {
    kind: "POST_PAYMENT",
    withKey: true,
  });
  state = second.state;
  assert.equal(second.status, 200);
  assert.equal(second.response.body.replayed, true);
  assert.equal(lib.chargesWithKey(state), 1);
  assert.equal(state.charges.length, 1);
  assert.equal(state.counts.POST_WITH_KEY, 2);
});

test("B4: paying for a deleted booking is a 409 and charges nothing", () => {
  let state = lib.seedIdempotentState();
  state = lib.applyIdempotentAction(state, { kind: "DELETE" }).state;
  const result = lib.applyIdempotentAction(state, {
    kind: "POST_PAYMENT",
    withKey: false,
  });
  assert.equal(result.status, 409);
  assert.equal(result.state.charges.length, 0);
});
