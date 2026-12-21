/* eslint-disable @typescript-eslint/no-require-imports -- Node's test runner loads the TypeScript module through this local compiler hook. */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const resolve = Module._resolveFilename;
Module._resolveFilename = function (request, ...args) {
  return resolve.call(this, request.startsWith("@/") ? path.join(__dirname, "..", "..", request.slice(2)) : request, ...args);
};
const ts = require("typescript");
require.extensions[".ts"] = (module, filename) => {
  module._compile(ts.transpileModule(fs.readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, filename);
};
const { flashRounds } = require("./deck.ts");
const { advance, answer, cardKey, choices, current, emptyState, hint, parseSaved, startRound } = require("./quiz.ts");
const { flashLessons, flashCardCount } = require("./as-lessons.ts");

test("the public deck keeps ordered rounds and unique composite identities", () => {
  assert.deepEqual(flashRounds.map((r) => r.round), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);
  assert.deepEqual(flashRounds.map((r) => r.items.length), [...Array(12).fill(10), 6, 20]);
  assert.deepEqual(flashRounds.filter((r) => r.reviewOnly).map((r) => r.round), [11, 12]);
  const ids = flashRounds.flatMap((r) => r.items.map((item) => cardKey(r.round, item.id)));
  assert.equal(new Set(ids).size, 146);
  assert.notEqual(cardKey(1, "url-cache-ttl"), cardKey(2, "url-cache-ttl"));
});

test("a question settles only after a correct answer or two misses", () => {
  let state = startRound(emptyState(), 1);
  const first = current(state);
  assert.equal(choices(first.card, 0).indexOf(first.card.correct), 2);
  assert.equal(choices(flashRounds[0].items[1], 1).indexOf(flashRounds[0].items[1].correct), 1);
  state = hint(state);
  assert.equal(current(state).attempt.hints, 1);
  state = hint(state);
  assert.equal(current(state).attempt.hints, 2);
  assert.deepEqual(hint(state), state);
  state = answer(state, first.card.distractors[0]);
  assert.equal(current(state).attempt.misses, 1);
  assert.equal(current(state).attempt.settled, false);
  assert.deepEqual(advance(state), state);
  state = answer(state, first.card.distractors[1]);
  assert.equal(current(state).attempt.misses, 2);
  assert.equal(current(state).attempt.settled, true);
  assert.deepEqual(answer(state, first.card.correct), state);
  state = advance(state);
  assert.equal(state.session.index, 1);
});

test("completion preserves the original score while practice repeats missed cards", () => {
  let state = startRound(emptyState(), 1);
  const first = current(state);
  state = answer(state, first.card.distractors[0]);
  state = answer(state, first.card.correct);
  state = advance(state);
  state = hint(state);
  state = answer(state, current(state).card.correct);
  state = advance(state);
  for (let i = 2; i < 10; i++) {
    state = answer(state, current(state).card.correct);
    state = advance(state);
  }
  assert.equal(state.session.index, 10);
  assert.equal(state.results["1"].filter((a) => a.misses === 0 && a.hints === 0).length, 8);
  assert.deepEqual(parseSaved(JSON.stringify(state)), state);
  const missingResult = JSON.parse(JSON.stringify(state));
  delete missingResult.results["1"];
  assert.deepEqual(parseSaved(JSON.stringify(missingResult)), emptyState());
  const original = state.results["1"];
  state = startRound(state, 1, true);
  assert.deepEqual(state.session.ids, [first.card.id]);
  state = answer(state, current(state).card.correct);
  state = advance(state);
  assert.deepEqual(state.results["1"], original);
  const invalid = JSON.parse(JSON.stringify(state));
  invalid.session.ids[0] = "not-a-card";
  assert.deepEqual(parseSaved(JSON.stringify(invalid)), emptyState());
});

test("every card is well-formed: 3 unique distractors, 2 hints, no blank fields", () => {
  const prompts = new Set();
  for (const round of flashRounds) {
    const ids = round.items.map((item) => item.id);
    assert.equal(new Set(ids).size, ids.length, `round ${round.round} duplicate ids`);
    for (const card of round.items) {
      const where = cardKey(round.round, card.id);
      assert.match(card.id, /^[a-z0-9]+(-[a-z0-9]+)*$/, where);
      assert.ok(card.prompt.trim() && card.correct.trim() && card.worked.trim(), where);
      assert.equal(card.distractors.length, 3, where);
      assert.equal(new Set(card.distractors).size, 3, where);
      assert.ok(card.distractors.every((d) => d.trim() && d !== card.correct), where);
      assert.equal(card.hints.length, 2, where);
      assert.ok(card.hints.every((h) => h.trim()), where);
      assert.ok(!prompts.has(card.prompt), `duplicate prompt: ${where}`);
      prompts.add(card.prompt);
    }
  }
  assert.equal(prompts.size, 146);
});

test("choices() always offers the correct answer exactly once", () => {
  const positions = [0, 0, 0, 0];
  for (const round of flashRounds) {
    round.items.forEach((card, index) => {
      const opts = choices(card, index);
      assert.equal(opts.length, 4, card.id);
      assert.deepEqual(new Set(opts), new Set([card.correct, ...card.distractors]), card.id);
      positions[opts.indexOf(card.correct)] += 1;
    });
  }
  // Correct answer is spread across positions, never pinned to one slot.
  assert.ok(positions.every((n) => n >= 20), `positions ${positions}`);
});

test("round 14 is the API Design unit: 20 api-* cards, not review-only", () => {
  const round = flashRounds.find((r) => r.round === 14);
  assert.equal(round.title, "API Design");
  assert.equal(round.unit, "Unit \u00b7 API Design");
  assert.equal(round.reviewOnly, false);
  assert.deepEqual(
    round.items.map((item) => item.id),
    [
      "api-resources-not-actions",
      "api-visualize-endpoints",
      "api-path-query-body",
      "api-naturally-idempotent",
      "api-rest-vs-rpc-boundary",
      "api-proto-contract",
      "api-grpc-efficient",
      "api-graphql-when",
      "api-graphql-n-plus-1",
      "api-pagination-cursor",
      "api-idempotency-double-charge",
      "api-idempotency-key-scope",
      "api-rate-limit-429",
      "api-401-vs-403",
      "api-keys-vs-jwt",
      "api-versioning-additive",
      "api-error-envelope",
      "api-stateless",
      "api-status-201",
      "api-consistency",
    ],
  );
  const positions = [0, 0, 0, 0];
  round.items.forEach((card, index) => {
    positions[choices(card, index).indexOf(card.correct)] += 1;
  });
  assert.ok(positions.every((n) => n >= 4), `positions ${positions}`);
  // The unit is playable end to end through the quiz state machine.
  let state = startRound(emptyState(), 14);
  for (let i = 0; i < 20; i++) {
    state = answer(state, current(state).card.correct);
    state = advance(state);
  }
  assert.equal(current(state), null);
  assert.equal(state.results["14"].length, 20);
  assert.deepEqual(parseSaved(JSON.stringify(state)), state);
});

test("deck converts to lessons without losing or mis-keying cards", () => {
  assert.equal(flashCardCount, 146);
  assert.equal(flashLessons.length, flashRounds.length);
  const stepIds = flashLessons.flatMap((lesson) => lesson.steps.map((step) => step.id));
  assert.equal(new Set(stepIds).size, 146);
  flashLessons.forEach((lesson, roundIndex) => {
    const round = flashRounds[roundIndex];
    assert.equal(lesson.id, `flash-round-${round.round}`);
    assert.equal(lesson.steps.length, round.items.length);
    lesson.steps.forEach((step, cardIndex) => {
      const card = round.items[cardIndex];
      assert.equal(step.kind, "question");
      assert.equal(step.prompt, card.prompt);
      assert.equal(step.choices[step.correct], card.correct, card.id);
      assert.equal(step.explain, card.worked, card.id);
    });
  });
  const apiLesson = flashLessons.at(-1);
  assert.equal(apiLesson.title, "API Design");
  assert.ok(apiLesson.steps.every((step) => step.tag === "API design"));
});

test("invalid moves are no-ops and corrupt saves reset to empty", () => {
  const empty = emptyState();
  assert.deepEqual(startRound(empty, 999), empty);
  assert.deepEqual(startRound(empty, 14, true), empty); // practice needs prior results
  let state = startRound(empty, 14);
  assert.deepEqual(answer(state, "not one of the choices"), state);
  assert.deepEqual(advance(state), state); // unsettled card cannot advance
  assert.deepEqual(parseSaved(null), empty);
  assert.deepEqual(parseSaved("not json"), empty);
  assert.deepEqual(parseSaved(JSON.stringify({ version: 2, session: null, results: {} })), empty);
  assert.deepEqual(parseSaved(JSON.stringify({ version: 1, session: null, results: {}, extra: true })), empty);
  assert.deepEqual(parseSaved(JSON.stringify({ version: 1, session: null, results: [] })), empty);
  // Tampered attempt counters are rejected, not trusted.
  state = answer(state, current(state).card.correct);
  const tampered = JSON.parse(JSON.stringify(state));
  tampered.session.attempts[0].misses = 99;
  assert.deepEqual(parseSaved(JSON.stringify(tampered)), empty);
  const tamperedHints = JSON.parse(JSON.stringify(state));
  tamperedHints.session.attempts[0].hints = 99;
  assert.deepEqual(parseSaved(JSON.stringify(tamperedHints)), empty);
  const tamperedIndex = JSON.parse(JSON.stringify(state));
  tamperedIndex.session.index = 999;
  assert.deepEqual(parseSaved(JSON.stringify(tamperedIndex)), empty);
});
