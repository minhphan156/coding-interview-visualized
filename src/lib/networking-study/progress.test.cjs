/* eslint-disable @typescript-eslint/no-require-imports -- Node loads the TypeScript module without a separate runner. */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");
require.extensions[".ts"] = (module, filename) => {
  module._compile(
    ts.transpileModule(fs.readFileSync(filename, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    }).outputText,
    filename,
  );
};
// progress.ts pulls in flash-cards/as-lessons, which uses the "@/..." alias.
const resolveFilename = Module._resolveFilename;
Module._resolveFilename = function (request, ...args) {
  if (request.startsWith("@/")) {
    request = path.join(__dirname, "..", "..", request.slice(2));
  }
  return resolveFilename.call(this, request, ...args);
};
const {
  LEITNER_INTERVALS,
  addDays,
  buildMixedSession,
  buildReviewSession,
  dayKey,
  emptyProgress,
  isDue,
  parseMemory,
  parseProgress,
  recordAnswer,
  shuffle,
  startMatchRound,
  startSession,
  weekDots,
} = require("./progress.ts");

// Deterministic rng: always picks j = i (identity shuffle).
const identity = () => 0.999999;

test("leitner: intervals are 1/3/7/16 days", () => {
  assert.deepEqual(LEITNER_INTERVALS, [1, 3, 7, 16]);
});

test("recordAnswer: first learn lands in box 0, due tomorrow", () => {
  const correct = recordAnswer({}, "q1", true, "2026-12-20");
  assert.deepEqual(correct.q1, { box: 0, lastSeen: "2026-12-20", nextDue: "2026-12-21", correctStreak: 1 });
  const missed = recordAnswer({}, "q1", false, "2026-12-20");
  assert.deepEqual(missed.q1, { box: 0, lastSeen: "2026-12-20", nextDue: "2026-12-21", correctStreak: 0 });
});

test("recordAnswer: correct on a later day graduates 0->1->2->3 with 3/7/16d dues, capped at box 3", () => {
  let memory = recordAnswer({}, "q1", true, "2026-12-01");
  memory = recordAnswer(memory, "q1", true, "2026-12-02");
  assert.deepEqual(memory.q1, { box: 1, lastSeen: "2026-12-02", nextDue: "2026-12-05", correctStreak: 2 });
  memory = recordAnswer(memory, "q1", true, "2026-12-05");
  assert.deepEqual(memory.q1, { box: 2, lastSeen: "2026-12-05", nextDue: "2026-12-12", correctStreak: 3 });
  memory = recordAnswer(memory, "q1", true, "2026-12-12");
  assert.deepEqual(memory.q1, { box: 3, lastSeen: "2026-12-12", nextDue: "2026-12-28", correctStreak: 4 });
  // Box 3 is the ceiling: another later-day correct stays at 16d.
  memory = recordAnswer(memory, "q1", true, "2026-12-28");
  assert.deepEqual(memory.q1, { box: 3, lastSeen: "2026-12-28", nextDue: "2027-01-13", correctStreak: 5 });
});

test("recordAnswer: same-day repeat never graduates, only streak grows", () => {
  let memory = recordAnswer({}, "q1", true, "2026-12-20");
  memory = recordAnswer(memory, "q1", true, "2026-12-20");
  memory = recordAnswer(memory, "q1", true, "2026-12-20");
  assert.deepEqual(memory.q1, { box: 0, lastSeen: "2026-12-20", nextDue: "2026-12-21", correctStreak: 3 });
});

test("recordAnswer: a miss resets to box 0 due tomorrow, from any box", () => {
  const memory = { q1: { box: 3, lastSeen: "2026-12-01", nextDue: "2026-12-17", correctStreak: 9 } };
  const next = recordAnswer(memory, "q1", false, "2026-12-20");
  assert.deepEqual(next.q1, { box: 0, lastSeen: "2026-12-20", nextDue: "2026-12-21", correctStreak: 0 });
  // Same-day miss after a correct also resets (no same-day protection on misses).
  const sameDay = recordAnswer({ q1: { box: 2, lastSeen: "2026-12-20", nextDue: "2026-12-27", correctStreak: 4 } }, "q1", false, "2026-12-20");
  assert.deepEqual(sameDay.q1, { box: 0, lastSeen: "2026-12-20", nextDue: "2026-12-21", correctStreak: 0 });
});

test("recordAnswer: does not mutate the input memory", () => {
  const memory = { q1: { box: 1, lastSeen: "2026-12-19", nextDue: "2026-12-22", correctStreak: 2 } };
  const snapshot = JSON.parse(JSON.stringify(memory));
  recordAnswer(memory, "q1", true, "2026-12-20");
  recordAnswer(memory, "q2", false, "2026-12-20");
  assert.deepEqual(memory, snapshot);
});

test("isDue: due on nextDue day and after, not before", () => {
  const entry = { box: 1, lastSeen: "2026-12-17", nextDue: "2026-12-20", correctStreak: 2 };
  assert.equal(isDue(entry, "2026-12-19"), false);
  assert.equal(isDue(entry, "2026-12-20"), true);
  assert.equal(isDue(entry, "2026-12-21"), true);
  assert.equal(isDue(entry, "2027-01-01"), true);
});

test("addDays/dayKey: month, year, and leap boundaries", () => {
  assert.equal(addDays("2026-12-20", 1), "2026-12-21");
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2026-01-31", 16), "2026-02-16");
  assert.equal(addDays("2028-02-28", 1), "2028-02-29"); // leap year
  assert.equal(addDays("2026-02-28", 1), "2026-03-01");
  assert.equal(dayKey(new Date("2026-12-20T12:00:00Z")), "2026-12-20");
});

test("weekDots: Mon-Sun week containing today, Sunday belongs to prior Monday", () => {
  // 2026-12-20 is a Sunday; its week is Mon 2026-12-14 .. Sun 2026-12-20.
  assert.deepEqual(weekDots(["2026-12-14", "2026-12-20"], "2026-12-20"), [true, false, false, false, false, false, true]);
  // 2026-12-21 is a Monday: new week, yesterday no longer counts.
  assert.deepEqual(weekDots(["2026-12-20", "2026-12-21"], "2026-12-21"), [true, false, false, false, false, false, false]);
  // Mid-week Wednesday, month boundary inside the week (2026-12-30 Wed).
  assert.deepEqual(weekDots(["2026-12-28", "2027-01-01"], "2026-12-30"), [true, false, false, false, true, false, false]);
  assert.deepEqual(weekDots([], "2026-12-20"), [false, false, false, false, false, false, false]);
});

test("parseProgress: null/empty/corrupt saves fall back to empty progress", () => {
  assert.deepEqual(parseProgress(null), emptyProgress);
  assert.deepEqual(parseProgress(""), emptyProgress);
  assert.deepEqual(parseProgress("not json {"), emptyProgress);
  assert.deepEqual(parseProgress("42"), emptyProgress);
  assert.deepEqual(parseProgress('"a string"'), emptyProgress);
  assert.deepEqual(parseProgress("null"), emptyProgress);
});

test("parseProgress: valid save round-trips, wrong-typed fields are sanitized", () => {
  const saved = {
    completed: { "lesson-1": { xp: 50, accuracy: 0.8 } },
    xp: 120,
    bestStreak: 7,
    memory: { q1: { box: 2, lastSeen: "2026-12-13", nextDue: "2026-12-20", correctStreak: 3 } },
    studyDays: ["2026-12-19", "2026-12-20"],
    quest: { date: "2026-12-20", reviews: 2, lessons: 1 },
    teachBack: { "lesson-1": "SSE pushes" },
  };
  assert.deepEqual(parseProgress(JSON.stringify(saved)), saved);

  const dirty = parseProgress(
    JSON.stringify({
      completed: "nope",
      xp: "lots",
      bestStreak: null,
      studyDays: ["2026-12-20", 42, null],
      quest: { date: 20261220 },
      memory: { good: { box: 1, lastSeen: "2026-12-19", nextDue: "2026-12-22" }, bad: { box: "1" }, worse: 7 },
    }),
  );
  assert.deepEqual(dirty.completed, {});
  assert.equal(dirty.xp, 0);
  assert.equal(dirty.bestStreak, 0);
  assert.deepEqual(dirty.studyDays, ["2026-12-20"]);
  assert.equal(dirty.quest, undefined);
  assert.deepEqual(dirty.memory, { good: { box: 1, lastSeen: "2026-12-19", nextDue: "2026-12-22", correctStreak: 0 } });
});

test("parseProgress: pre-Task-6 save (no memory/quest) still loads", () => {
  const parsed = parseProgress(JSON.stringify({ completed: {}, xp: 30, bestStreak: 4 }));
  assert.equal(parsed.xp, 30);
  assert.equal(parsed.memory, undefined);
  assert.deepEqual(parsed.studyDays, []);
  assert.equal(parsed.quest, undefined);
});

test("parseMemory: non-objects and malformed entries are dropped", () => {
  assert.deepEqual(parseMemory(null), {});
  assert.deepEqual(parseMemory("x"), {});
  assert.deepEqual(parseMemory({ a: null, b: { box: 0, lastSeen: "2026-12-20" } }), {});
});

function question(id) {
  return { kind: "question", id, tag: "t", prompt: `p-${id}`, choices: ["a", "b"], correct: 0, explain: "e" };
}
function teach(id) {
  return { kind: "teach", id, title: "t", body: "b", diagram: "d" };
}
function match(id) {
  return {
    kind: "match",
    id,
    title: "m",
    pairs: [
      { id: `${id}-p1`, term: "t1", definition: "d1" },
      { id: `${id}-p2`, term: "t2", definition: "d2" },
    ],
  };
}
const pools = {
  lessons: [
    { id: "l1", unit: "u", title: "L1", subtitle: "s", steps: [teach("t1"), question("q1"), question("q2")] },
    { id: "l2", unit: "u", title: "L2", subtitle: "s", steps: [question("q3"), match("m1")] },
  ],
  confusableScenarios: [
    { kind: "confusable", id: "c1", tag: "t", scenario: "scen", choices: ["a", "b"], correct: 1, explain: "e" },
  ],
  scenarioQuestions: [
    { kind: "scenario", id: "s1", tag: "t", prompt: "prompt", choices: ["a", "b"], correct: 0, explain: "e" },
  ],
};
const due = (nextDue) => ({ box: 0, lastSeen: "2026-12-19", nextDue, correctStreak: 1 });

test("buildReviewSession: null when nothing is due or due ids are unknown", () => {
  assert.equal(buildReviewSession({}, "2026-12-20", pools, identity), null);
  assert.equal(buildReviewSession({ q1: due("2026-12-21") }, "2026-12-20", pools, identity), null);
  assert.equal(buildReviewSession({ ghost: due("2026-12-20") }, "2026-12-20", pools, identity), null);
  // A due teach step never becomes a review item.
  assert.equal(buildReviewSession({ t1: due("2026-12-20") }, "2026-12-20", pools, identity), null);
});

test("buildReviewSession: only due items, across lessons, teach excluded, no cap", () => {
  const memory = { q1: due("2026-12-20"), q2: due("2026-12-25"), q3: due("2026-12-18"), m1: due("2026-12-20") };
  const session = buildReviewSession(memory, "2026-12-20", pools, identity);
  assert.deepEqual(session.steps.map((s) => s.id), ["q1", "q3", "m1"]);
  assert.equal(session.index, 0);
  assert.equal(session.hearts, 5);
  assert.equal(session.finished, false);
  assert.equal(session.match, null); // first step is a question

  // No cap exists today: a large due queue comes back whole.
  const many = {};
  const bigPools = {
    lessons: [{ id: "big", unit: "u", title: "B", subtitle: "s", steps: Array.from({ length: 60 }, (_, i) => question(`b${i}`)) }],
    confusableScenarios: [],
    scenarioQuestions: [],
  };
  for (let i = 0; i < 60; i += 1) many[`b${i}`] = due("2026-12-20");
  assert.equal(buildReviewSession(many, "2026-12-20", bigPools, identity).steps.length, 60);
});

test("buildReviewSession: mixed-review ids map to question steps; match-first initializes round", () => {
  const memory = { c1: due("2026-12-20"), s1: due("2026-12-19") };
  const session = buildReviewSession(memory, "2026-12-20", pools, identity);
  assert.deepEqual(
    session.steps.map((s) => [s.id, s.kind, s.prompt]),
    [
      ["c1", "question", "scen"],
      ["s1", "question", "prompt"],
    ],
  );

  const matchFirst = buildReviewSession({ m1: due("2026-12-20") }, "2026-12-20", pools, identity);
  assert.equal(matchFirst.match.stepId, "m1");
  assert.deepEqual(matchFirst.match.cells, ["m1-p1", "def:m1-p1", "m1-p2", "def:m1-p2"]);
});

test("startMatchRound: terms left, definitions right, never same-side", () => {
  const round = startMatchRound(match("m"), identity);
  assert.deepEqual(round.cells, ["m-p1", "def:m-p1", "m-p2", "def:m-p2"]);
  assert.deepEqual(round.selected, []);
  assert.equal(round.done, false);
});

test("startSession: fresh state, queue copies steps, match-first lesson initializes", () => {
  const lesson = pools.lessons[0];
  const session = startSession(lesson, identity);
  assert.equal(session.hearts, 5);
  assert.equal(session.index, 0);
  assert.deepEqual(session.queue.map((s) => s.id), ["t1", "q1", "q2"]);
  assert.notEqual(session.queue, lesson.steps);
  assert.equal(session.match, null);

  const matchLesson = { id: "ml", unit: "u", title: "M", subtitle: "s", steps: [match("m9")] };
  assert.equal(startSession(matchLesson, identity).match.stepId, "m9");
});

test("buildMixedSession: confusables + scenarios + exactly 2 recall cards, fresh state", () => {
  const session = buildMixedSession(identity);
  assert.equal(session.steps.filter((s) => s.kind === "confusable").length, 6);
  assert.equal(session.steps.filter((s) => s.kind === "scenario").length, 3);
  assert.equal(session.steps.filter((s) => s.kind === "recall").length, 2);
  assert.equal(session.hearts, 5);
  assert.equal(session.recallGraded, null);
  assert.equal(session.finished, false);
});

test("shuffle: identity rng preserves order, input not mutated, output is a permutation", () => {
  const input = [1, 2, 3, 4, 5];
  assert.deepEqual(shuffle(input, identity), [1, 2, 3, 4, 5]);
  assert.deepEqual(input, [1, 2, 3, 4, 5]);
  const reversed = shuffle(input, () => 0);
  assert.deepEqual([...reversed].sort(), [1, 2, 3, 4, 5]);
});
