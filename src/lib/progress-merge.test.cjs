/* eslint-disable @typescript-eslint/no-require-imports -- Node loads the TypeScript module without a separate runner. */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
require.extensions[".ts"] = (module, filename) => {
  const source = fs.readFileSync(filename, "utf8");
  module._compile(ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
  }).outputText, filename);
};
const { mergeDoneMaps, mergeProgressSnapshots, setObjectEntry } = require("./progress-merge.ts");
const { validateLearningBackup } = require("./progress-store.ts");

const entry = (value, updatedAt = 0) => ({ value, updatedAt });

test("merge: URL imports union the done map and keep the greatest timestamp per slug", () => {
  assert.deepEqual(mergeDoneMaps({ kept: 10, shared: 20 }, { imported: 5, shared: 15 }), {
    kept: 10, imported: 5, shared: 20,
  });
});

test("merge: a partial why answer update preserves the other step answers", () => {
  assert.deepEqual(setObjectEntry({ first: "because" }, "second", "also because"), {
    first: "because", second: "also because",
  });
});

test("merge: completed maps union slugs and keep the greatest timestamp", () => {
  const result = mergeProgressSnapshots(
    { "coding-interview-visualized:done": entry({ twoSum: 10, container: 30, localOnly: 4 }, 1) },
    { "coding-interview-visualized:done": entry({ twoSum: 20, remoteOnly: 5 }, 2) },
  );
  assert.deepEqual(result["coding-interview-visualized:done"].value, {
    twoSum: 20, container: 30, localOnly: 4, remoteOnly: 5,
  });
});

test("merge: a newer explicit unmark tombstone removes only the matching completed item", () => {
  const result = mergeProgressSnapshots(
    {
      "coding-interview-visualized:done": entry({ keep: 10, remove: 20 }, 30),
      "coding-interview-visualized:done-tombstones:v1": entry({ remove: 21 }, 31),
    },
    { "coding-interview-visualized:done": entry({ remote: 12, remove: 20 }, 25) },
  );
  assert.deepEqual(result["coding-interview-visualized:done"].value, { keep: 10, remote: 12 });
});

test("merge: newest timestamp wins when a value has a conflict", () => {
  const result = mergeProgressSnapshots(
    { "coding-interview-visualized:problem-sort": entry("number", 20) },
    { "coding-interview-visualized:problem-sort": entry("learned-newest", 10) },
  );
  assert.equal(result["coding-interview-visualized:problem-sort"].value, "number");
});

test("merge: browser-only full progress uploads and backend-only full progress downloads", () => {
  const browser = { "coding-interview-visualized:notes:two-sum": entry("My useful notes", 10) };
  assert.deepEqual(mergeProgressSnapshots(browser, {}), browser);
  assert.deepEqual(mergeProgressSnapshots({}, browser), browser);
});

test("merge: notes keep newest timestamp and preserve the longer non-empty note when legacy data has no timestamp", () => {
  const key = "coding-interview-visualized:notes:two-sum";
  assert.equal(mergeProgressSnapshots({ [key]: entry("old", 10) }, { [key]: entry("new", 20) })[key].value, "new");
  assert.equal(mergeProgressSnapshots({ [key]: entry("longer note", 0) }, { [key]: entry("x", 0) })[key].value, "longer note");
});

test("merge: newer timestamp wins even when its array is shorter", () => {
  const key = "coding-interview-visualized:flash-cards:v1";
  const result = mergeProgressSnapshots(
    { [key]: entry(["old-a", "old-b", "old-c"], 10) },
    { [key]: entry(["new"], 20) },
  );
  assert.deepEqual(result[key].value, ["new"]);
});

test("merge: planning and object-shaped progress retain keys from both sides", () => {
  const key = "coding-interview-visualized:networking-study:v1";
  const result = mergeProgressSnapshots(
    { [key]: entry({ completed: { lessonA: 1 }, schedule: ["Mon"] }, 0) },
    { [key]: entry({ completed: { lessonB: 2 }, schedule: ["Mon", "Tue"] }, 0) },
  );
  assert.deepEqual(result[key].value, { completed: { lessonA: 1, lessonB: 2 }, schedule: ["Mon", "Tue"] });
});

test("learning backup validation accepts a ledger snapshot and rejects invalid event references", () => {
  const backup = {
    concepts: [{ id: "two-sum", title: "Two Sum", kind: "problem", state: "seen", lastLearnedAt: 10, nextReviewAt: 20, updatedAt: 10 }],
    events: [{ eventKey: "db-id:event-1", conceptId: "two-sum", eventType: "marked_done", detail: null, createdAt: 10 }],
  };
  assert.equal(validateLearningBackup(backup), true);
  assert.equal(validateLearningBackup({ ...backup, events: [{ ...backup.events[0], conceptId: "missing" }] }), false);
});
