/* eslint-disable @typescript-eslint/no-require-imports -- Node's test runner loads the TypeScript module through this local compiler hook. */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
require.extensions[".ts"] = (module, filename) => {
  module._compile(ts.transpileModule(fs.readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, filename);
};
const { flashRounds } = require("./deck.ts");
const { advance, answer, cardKey, choices, current, emptyState, hint, parseSaved, startRound } = require("./quiz.ts");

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
