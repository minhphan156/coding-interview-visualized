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
const { sortProblems, parseProblemSort, PROBLEM_SORT_STORAGE_KEY, DEFAULT_PROBLEM_SORT } = require("./problem-sort.ts");

function slugs(items) {
  return items.map((item) => item.slug);
}

test("problem sort: number order matches LeetCode number ascending and ignores learned dates", () => {
  const items = [
    { slug: "ten", number: 10 },
    { slug: "one", number: 1 },
    { slug: "none" },
    { slug: "two", number: 2 },
  ];
  const learnedAt = { ten: 1, one: 9_000, none: 50, two: 3 };
  assert.deepEqual(slugs(sortProblems(items, "number", learnedAt)), ["one", "two", "ten", "none"]);
  assert.deepEqual(slugs(sortProblems(items, DEFAULT_PROBLEM_SORT, {})), ["one", "two", "ten", "none"]);
});

test("problem sort: newest learned first, oldest learned first, not-learned last in both", () => {
  const items = [
    { slug: "old", number: 1 },
    { slug: "fresh", number: 20 },
    { slug: "mid", number: 4 },
    { slug: "later-gap", number: 3 },
    { slug: "early-gap", number: 2 },
  ];
  const learnedAt = { old: 100, fresh: 500, mid: 300 };
  assert.deepEqual(slugs(sortProblems(items, "learned-newest", learnedAt)), [
    "fresh",
    "mid",
    "old",
    "early-gap",
    "later-gap",
  ]);
  assert.deepEqual(slugs(sortProblems(items, "learned-oldest", learnedAt)), [
    "old",
    "mid",
    "fresh",
    "early-gap",
    "later-gap",
  ]);
});

test("problem sort: equal timestamps and missing numbers tie-break by number, missing number last", () => {
  const items = [
    { slug: "high", number: 9 },
    { slug: "unnumbered" },
    { slug: "low", number: 2 },
    { slug: "also-unnumbered" },
  ];
  const learnedAt = { high: 40, unnumbered: 40, low: 40, "also-unnumbered": 40 };
  const expected = ["low", "high", "unnumbered", "also-unnumbered"];
  assert.deepEqual(slugs(sortProblems(items, "learned-newest", learnedAt)), expected);
  assert.deepEqual(slugs(sortProblems(items, "learned-oldest", learnedAt)), expected);
  assert.deepEqual(slugs(sortProblems(items, "number", {})), expected);
});

test("problem sort: a not-learned problem stays last even when its number is smaller", () => {
  const items = [
    { slug: "learned-late", number: 50 },
    { slug: "not-yet", number: 1 },
  ];
  const learnedAt = { "learned-late": 10 };
  assert.deepEqual(slugs(sortProblems(items, "learned-newest", learnedAt)), ["learned-late", "not-yet"]);
  assert.deepEqual(slugs(sortProblems(items, "learned-oldest", learnedAt)), ["learned-late", "not-yet"]);
});

test("problem sort: non-finite timestamps count as not learned", () => {
  const items = [
    { slug: "bad", number: 1 },
    { slug: "good", number: 8 },
  ];
  const learnedAt = { bad: Number.NaN, good: 20 };
  assert.deepEqual(slugs(sortProblems(items, "learned-newest", learnedAt)), ["good", "bad"]);
  assert.deepEqual(slugs(sortProblems(items, "learned-oldest", learnedAt)), ["good", "bad"]);
});

test("problem sort: does not mutate the input array", () => {
  const items = [
    { slug: "b", number: 2 },
    { slug: "a", number: 1 },
  ];
  const before = items.map((item) => ({ ...item }));
  const sorted = sortProblems(items, "learned-newest", { b: 5, a: 1 });
  assert.deepEqual(items, before);
  assert.notEqual(sorted, items);
  assert.deepEqual(slugs(sorted), ["b", "a"]);
  assert.equal(sorted[0], items[0]);
  sorted.reverse();
  assert.deepEqual(slugs(items), ["b", "a"]);
});

test("problem sort: stored value parses defensively", () => {
  assert.equal(PROBLEM_SORT_STORAGE_KEY, "coding-interview-visualized:problem-sort");
  assert.equal(parseProblemSort(null), "number");
  assert.equal(parseProblemSort(""), "number");
  assert.equal(parseProblemSort("newest"), "number");
  assert.equal(parseProblemSort("learned-newest"), "learned-newest");
  assert.equal(parseProblemSort("learned-oldest"), "learned-oldest");
  assert.equal(parseProblemSort("number"), "number");
});
