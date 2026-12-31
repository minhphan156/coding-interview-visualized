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
const {
  SIDEBAR_COLLAPSED_STORAGE_KEY,
  SIDEBAR_COLLAPSED_VALUE,
  SIDEBAR_EXPANDED_VALUE,
  parseSidebarCollapsed,
  serializeSidebarCollapsed,
} = require("./sidebar-pref.ts");

test("sidebar pref: storage key and collapsed token", () => {
  assert.equal(
    SIDEBAR_COLLAPSED_STORAGE_KEY,
    "coding-interview-visualized:sidebar-collapsed:v1",
  );
  assert.equal(SIDEBAR_COLLAPSED_VALUE, "1");
  assert.equal(SIDEBAR_EXPANDED_VALUE, "0");
});

test("sidebar pref: collapsed value parses true", () => {
  assert.equal(parseSidebarCollapsed("1"), true);
  assert.equal(parseSidebarCollapsed(serializeSidebarCollapsed(true)), true);
});

test("sidebar pref: expanded, null, and garbage parse false", () => {
  assert.equal(parseSidebarCollapsed("0"), false);
  assert.equal(parseSidebarCollapsed(serializeSidebarCollapsed(false)), false);
  assert.equal(parseSidebarCollapsed(null), false);
  assert.equal(parseSidebarCollapsed(""), false);
  assert.equal(parseSidebarCollapsed("true"), false);
  assert.equal(parseSidebarCollapsed("false"), false);
  assert.equal(parseSidebarCollapsed("collapsed"), false);
  assert.equal(parseSidebarCollapsed("garbage"), false);
  assert.equal(parseSidebarCollapsed("2"), false);
});
