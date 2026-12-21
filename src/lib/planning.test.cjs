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
const { getUncompletedProblems } = require("./planning.ts");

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
