/* eslint-disable @typescript-eslint/no-require-imports -- Node loads the TypeScript modules without a separate runner. */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");

const resolve = Module._resolveFilename;
Module._resolveFilename = function (request, ...args) {
  return resolve.call(this, request.startsWith("@/") ? path.join(__dirname, "..", request.slice(2)) : request, ...args);
};
require.extensions[".ts"] = (module, filename) => {
  module._compile(
    ts.transpileModule(fs.readFileSync(filename, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    }).outputText,
    filename,
  );
};
const { problems, getProblem, problemHeading } = require("./index.ts");

test("registry: slugs and numbers are unique, slugs are URL-safe", () => {
  assert.equal(problems.length, 16);
  assert.equal(new Set(problems.map((p) => p.slug)).size, problems.length);
  const numbered = problems.filter((p) => p.number !== undefined);
  assert.equal(new Set(numbered.map((p) => p.number)).size, numbered.length);
  for (const p of problems) assert.match(p.slug, /^[a-z0-9]+(-[a-z0-9]+)*$/, p.slug);
});

test("registry: sorted by problem number, unnumbered topics last", () => {
  const keys = problems.map((p) => p.number ?? Infinity);
  assert.deepEqual(keys, [...keys].sort((a, b) => a - b));
  assert.equal(problems.at(-1).slug, "rate-limiter");
  assert.equal(problems.at(-1).number, undefined);
});

test("registry: every problem carries the fields the UI renders", () => {
  for (const p of problems) {
    assert.ok(p.title.trim(), p.slug);
    assert.ok(["Easy", "Medium", "Hard"].includes(p.difficulty), `${p.slug}: ${p.difficulty}`);
    assert.ok(p.pattern.trim(), p.slug);
    assert.ok(p.tags.length && p.tags.every((t) => t.trim()), p.slug);
    assert.ok(p.description.length && p.description.every((d) => d.trim()), p.slug);
    assert.ok(p.keyIdeas.length && p.keyIdeas.every((k) => k.trim()), p.slug);
    assert.ok(p.complexity.time.trim() && p.complexity.space.trim(), p.slug);
    assert.ok(p.code.trim(), p.slug);
    assert.equal(typeof p.trace, "function", p.slug);
    // Guide sections the study view renders unconditionally.
    assert.ok(p.guide.why.intro.trim() && p.guide.why.points.length, p.slug);
    assert.ok(p.guide.what.summary.trim(), p.slug);
    assert.ok(p.guide.how.insight.trim(), p.slug);
    assert.ok(p.guide.pitfalls.length, p.slug);
  }
});

test("registry: presets supply exactly the declared inputs", () => {
  for (const p of problems) {
    assert.ok(p.inputs.length, p.slug);
    assert.equal(new Set(p.inputs.map((i) => i.name)).size, p.inputs.length, p.slug);
    for (const input of p.inputs) {
      assert.ok(input.name.trim() && input.label.trim(), p.slug);
      assert.ok(["json", "string"].includes(input.type), `${p.slug}: ${input.name}`);
    }
    assert.ok(p.presets.length, p.slug);
    for (const preset of p.presets) {
      assert.ok(preset.label.trim(), p.slug);
      assert.deepEqual(
        Object.keys(preset.values).sort(),
        p.inputs.map((i) => i.name).sort(),
        `${p.slug}: ${preset.label}`,
      );
      for (const input of p.inputs) {
        if (input.type === "json") assert.doesNotThrow(() => JSON.parse(preset.values[input.name]), `${p.slug}: ${preset.label}`);
      }
    }
  }
});

test("registry: lookup and heading helpers", () => {
  assert.equal(getProblem("two-sum").title, "Two Sum");
  assert.equal(getProblem("not-a-problem"), undefined);
  assert.equal(problemHeading(getProblem("two-sum")), "1. Two Sum");
  assert.equal(problemHeading(getProblem("rate-limiter")), "Rate Limiter");
});
