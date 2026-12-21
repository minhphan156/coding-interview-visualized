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
// Only the pure helper is exercised; the storage/hook half of planning.ts
// needs a browser (window/localStorage) and is intentionally not imported
// beyond module load.
const { getUncompletedProblems, createDefaultEntry, ensureTodayEntry } = require("./planning.ts");

const available = [{ slug: "two-sum" }, { slug: "move-zeroes" }, { slug: "counting-bits" }];

function entry(problems, completed) {
  return {
    date: "2026-12-20",
    leetcode: { problems, minutes: 30, completed },
    systemDesign: { topic: "API design", notes: [], completed: false },
    backendProject: { project: "MUSE", tasks: [], completed: false },
    review: { completed: false, notes: "" },
  };
}

test("planning: done map and completed entries exclude problems, order preserved", () => {
  assert.deepEqual(getUncompletedProblems(available, {}, []), ["two-sum", "move-zeroes", "counting-bits"]);
  assert.deepEqual(getUncompletedProblems(available, { "two-sum": 123 }, []), ["move-zeroes", "counting-bits"]);
  assert.deepEqual(getUncompletedProblems(available, {}, [entry(["move-zeroes"], true)]), ["two-sum", "counting-bits"]);
  assert.deepEqual(
    getUncompletedProblems(available, { "two-sum": 1 }, [entry(["counting-bits"], true)]),
    ["move-zeroes"],
  );
});

test("planning: incomplete entries and unknown slugs exclude nothing", () => {
  assert.deepEqual(getUncompletedProblems(available, {}, [entry(["two-sum"], false)]), [
    "two-sum",
    "move-zeroes",
    "counting-bits",
  ]);
  assert.deepEqual(getUncompletedProblems(available, { "not-a-problem": 1 }, [entry(["also-not"], true)]), [
    "two-sum",
    "move-zeroes",
    "counting-bits",
  ]);
  assert.deepEqual(getUncompletedProblems([], { "two-sum": 1 }, []), []);
});

test("planning: default entry uses LOCAL calendar day, not UTC", () => {
  // 11:30 PM local Dec 20 is already Dec 21 in UTC for PT; the entry
  // must still be keyed Dec 20 (same rule as progress dayKey).
  assert.equal(createDefaultEntry(new Date(2026, 11, 20, 23, 30)).date, "2026-12-20");
  assert.equal(createDefaultEntry(new Date(2026, 11, 20, 0, 30)).date, "2026-12-20");
  assert.equal(createDefaultEntry(new Date(2026, 0, 5, 12, 0)).date, "2026-01-05");
});

test("planning: ensureTodayEntry appends local today, preserves UTC-keyed history", () => {
  const evening = new Date(2026, 11, 20, 20, 0); // PT evening; old code keyed 2026-12-21
  const utcKeyed = { ...entry(["two-sum"], true), date: "2026-12-21" };
  const ensured = ensureTodayEntry([utcKeyed], evening);
  assert.equal(ensured.length, 2);
  assert.equal(ensured[0], utcKeyed); // history untouched, never wiped
  assert.equal(ensured[1].date, "2026-12-20");
  // Idempotent once today exists; empty history gets today's entry.
  assert.equal(ensureTodayEntry(ensured, evening), ensured);
  assert.deepEqual(ensureTodayEntry([], evening).map((e) => e.date), ["2026-12-20"]);
});
