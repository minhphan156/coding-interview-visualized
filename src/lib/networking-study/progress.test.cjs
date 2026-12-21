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
  REVIEW_SESSION_CAP,
  addDays,
  buildMixedSession,
  buildReviewSession,
  clampBox,
  currentStreak,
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
  assert.equal(addDays("2026-12-20", -1), "2026-12-19");
  assert.equal(addDays("2027-01-01", -1), "2026-12-31");
});

test("dayKey: LOCAL calendar day, not UTC (evening PT must not roll to tomorrow)", () => {
  // Local-constructor dates: 11:30 PM and 12:30 AM local stay on their own
  // calendar day in every timezone. The old toISOString version reported
  // the UTC day, rolling over ~4 PM PT.
  assert.equal(dayKey(new Date(2026, 11, 20, 23, 30)), "2026-12-20");
  assert.equal(dayKey(new Date(2026, 11, 20, 0, 30)), "2026-12-20");
  assert.equal(dayKey(new Date(2026, 0, 5, 12, 0)), "2026-01-05"); // zero-padding
  // An instant that is already tomorrow in UTC but still today in any
  // UTC-negative zone (e.g. 2026-12-21T04:00Z = Dec 20 8 PM PT): the key
  // must match the local getters, whatever zone the test runs in.
  const instant = new Date("2026-12-21T04:00:00Z");
  const pad = (n) => String(n).padStart(2, "0");
  assert.equal(dayKey(instant), `${instant.getFullYear()}-${pad(instant.getMonth() + 1)}-${pad(instant.getDate())}`);
  if (instant.getTimezoneOffset() > 0) assert.equal(dayKey(instant), "2026-12-20");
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

test("currentStreak: consecutive days ending today or yesterday, gap resets", () => {
  assert.equal(currentStreak([], "2026-12-20"), 0);
  assert.equal(currentStreak(["2026-12-20"], "2026-12-20"), 1);
  assert.equal(currentStreak(["2026-12-18", "2026-12-19", "2026-12-20"], "2026-12-20"), 3);
  // Not studied yet today: streak ending yesterday stays alive.
  assert.equal(currentStreak(["2026-12-18", "2026-12-19"], "2026-12-20"), 2);
  // Full missed day: reset, even with many total study days.
  assert.equal(currentStreak(["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-18"], "2026-12-20"), 0);
  // Gap inside the run stops the count.
  assert.equal(currentStreak(["2026-12-15", "2026-12-16", "2026-12-18", "2026-12-19", "2026-12-20"], "2026-12-20"), 3);
  // Month/year boundaries and duplicates.
  assert.equal(currentStreak(["2026-12-31", "2027-01-01", "2027-01-01"], "2027-01-01"), 2);
  assert.equal(currentStreak(["2026-11-30", "2026-12-01"], "2026-12-02"), 2);
  // Future-dated entries (e.g. old UTC keys) don't inflate the streak.
  assert.equal(currentStreak(["2026-12-21"], "2026-12-20"), 0);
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

test("parseProgress: corrupt quest counts coerce to safe numbers", () => {
  const parsed = parseProgress(
    JSON.stringify({ completed: {}, xp: 10, bestStreak: 2, quest: { date: "2026-12-20", reviews: "many", lessons: null } }),
  );
  assert.deepEqual(parsed.quest, { date: "2026-12-20", reviews: 0, lessons: 0 });
  const negative = parseProgress(
    JSON.stringify({ completed: {}, xp: -5, bestStreak: 2.9, quest: { date: "2026-12-20", reviews: -3, lessons: 1.7 } }),
  );
  assert.deepEqual(negative.quest, { date: "2026-12-20", reviews: 0, lessons: 1 });
  assert.equal(negative.xp, 0);
  assert.equal(negative.bestStreak, 2);
});

test("clampBox/parseMemory/recordAnswer: corrupt box can never break the interval table", () => {
  assert.equal(clampBox(-1), 0);
  assert.equal(clampBox(99), 3);
  assert.equal(clampBox(1.9), 1);
  assert.equal(clampBox(NaN), 0);
  assert.equal(clampBox(Infinity), 0);
  const parsed = parseMemory({
    neg: { box: -2, lastSeen: "2026-12-19", nextDue: "2026-12-20", correctStreak: -4 },
    huge: { box: 42, lastSeen: "2026-12-19", nextDue: "2026-12-20" },
  });
  assert.equal(parsed.neg.box, 0);
  assert.equal(parsed.neg.correctStreak, 0);
  assert.equal(parsed.huge.box, 3);
  // Even bypassing parseMemory, recordAnswer clamps before indexing.
  const memory = { q1: { box: -5, lastSeen: "2026-12-19", nextDue: "2026-12-20", correctStreak: 1 } };
  const next = recordAnswer(memory, "q1", true, "2026-12-20");
  assert.equal(next.q1.box, 1);
  assert.equal(next.q1.nextDue, "2026-12-23"); // +3d, a real date
  const sameDay = recordAnswer({ q1: { box: 99, lastSeen: "2026-12-20", nextDue: "2027-01-05", correctStreak: 3 } }, "q1", true, "2026-12-20");
  assert.equal(sameDay.q1.box, 3);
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

test("buildReviewSession: only due items, across lessons, teach excluded, most overdue first", () => {
  const memory = { q1: due("2026-12-20"), q2: due("2026-12-25"), q3: due("2026-12-18"), m1: due("2026-12-20") };
  const session = buildReviewSession(memory, "2026-12-20", pools, identity);
  // Identity shuffle preserves the most-overdue-first selection order.
  assert.deepEqual(session.steps.map((s) => s.id), ["q3", "q1", "m1"]);
  assert.equal(session.index, 0);
  assert.equal(session.hearts, 5);
  assert.equal(session.finished, false);
  assert.equal(session.match, null); // first step is a question
});

test("buildReviewSession: capped at 20, most overdue selected, rest stay due", () => {
  assert.equal(REVIEW_SESSION_CAP, 20);
  const many = {};
  const bigPools = {
    lessons: [{ id: "big", unit: "u", title: "B", subtitle: "s", steps: Array.from({ length: 60 }, (_, i) => question(`b${i}`)) }],
    confusableScenarios: [],
    scenarioQuestions: [],
  };
  // b59 is most overdue (due Nov 21), b0 least (due Dec 20): nextDue
  // decreases as the index grows.
  for (let i = 0; i < 60; i += 1) many[`b${i}`] = due(addDays("2026-12-20", -i));
  const session = buildReviewSession(many, "2026-12-20", bigPools, identity);
  assert.equal(session.steps.length, 20);
  assert.deepEqual(
    session.steps.map((s) => s.id),
    Array.from({ length: 20 }, (_, i) => `b${59 - i}`),
  );
  // The 40 unselected items are untouched in memory: still due, and they
  // form the next session once the selected ones are answered.
  const remaining = { ...many };
  for (const step of session.steps) delete remaining[step.id];
  const next = buildReviewSession(remaining, "2026-12-20", bigPools, identity);
  assert.equal(next.steps.length, 20);
  assert.equal(next.steps[0].id, "b39");
});

test("buildReviewSession: mixed-review ids map to question steps; match-first initializes round", () => {
  const memory = { c1: due("2026-12-20"), s1: due("2026-12-19") };
  const session = buildReviewSession(memory, "2026-12-20", pools, identity);
  assert.deepEqual(
    session.steps.map((s) => [s.id, s.kind, s.prompt]),
    [
      ["s1", "question", "prompt"], // due Dec 19: more overdue, picked first
      ["c1", "question", "scen"],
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
