/* eslint-disable @typescript-eslint/no-require-imports -- Node tests use CommonJS hooks to compile TypeScript helpers. */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
require.extensions[".ts"] = (module, filename) => {
  module._compile(ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, filename);
};
const { getExamShortcutAction } = require("./exam-keyboard.ts");

function key(key, options = {}) {
  return { key, ctrlKey: true, metaKey: false, altKey: false, isComposing: false, ...options };
}

test("exam shortcuts cover submit, navigation, confidence, hint, and approach", () => {
  assert.deepEqual(getExamShortcutAction(key("Enter")), { type: "submit" });
  assert.deepEqual(getExamShortcutAction(key("ArrowLeft", { altKey: true })), { type: "previous" });
  assert.deepEqual(getExamShortcutAction(key("ArrowRight", { altKey: true })), { type: "next" });
  assert.deepEqual(getExamShortcutAction(key("3", { altKey: true })), { type: "confidence", value: 75 });
  assert.deepEqual(getExamShortcutAction(key("h", { altKey: true })), { type: "hint" });
  assert.deepEqual(getExamShortcutAction(key("a", { altKey: true })), { type: "approach" });
});

test("exam shortcuts ignore plain keys, unsupported numbers, and IME composition", () => {
  assert.equal(getExamShortcutAction(key("Enter", { ctrlKey: false })), null);
  assert.equal(getExamShortcutAction(key("5", { altKey: true })), null);
  assert.equal(getExamShortcutAction(key("Enter", { isComposing: true })), null);
});
