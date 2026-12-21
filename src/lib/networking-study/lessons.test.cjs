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
const { lessons, confusableScenarios, scenarioQuestions, recallCards } = require("./lessons.ts");

const steps = lessons.flatMap((lesson) => lesson.steps);

function assertChoiceStep(step) {
  assert.ok(step.choices.length >= 2, step.id);
  assert.equal(new Set(step.choices).size, step.choices.length, step.id);
  assert.ok(step.choices.every((c) => c.trim()), step.id);
  assert.ok(Number.isInteger(step.correct) && step.correct >= 0 && step.correct < step.choices.length, step.id);
  assert.ok(step.explain.trim(), step.id);
}

test("lessons: ordered path with unique lesson and step ids", () => {
  assert.equal(lessons.length, 7);
  assert.equal(new Set(lessons.map((l) => l.id)).size, lessons.length);
  assert.equal(new Set(steps.map((s) => s.id)).size, steps.length);
  for (const lesson of lessons) {
    assert.ok(lesson.unit.trim() && lesson.title.trim() && lesson.subtitle.trim(), lesson.id);
    assert.ok(lesson.steps.length, lesson.id);
  }
  // 40 networking questions + 146 flash cards = the 186 the UI advertises.
  assert.equal(steps.filter((s) => s.kind === "question").length, 40);
});

test("lessons: every step kind is well-formed", () => {
  for (const step of steps) {
    if (step.kind === "teach") {
      assert.ok(step.title.trim() && step.body.trim() && step.diagram.trim(), step.id);
    } else if (step.kind === "question") {
      assert.ok(step.tag.trim() && step.prompt.trim(), step.id);
      assertChoiceStep(step);
    } else if (step.kind === "match") {
      assert.equal(step.pairs.length, 5, step.id);
      assert.equal(new Set(step.pairs.map((p) => p.id)).size, 5, step.id);
      assert.equal(new Set(step.pairs.map((p) => p.term)).size, 5, step.id);
      assert.equal(new Set(step.pairs.map((p) => p.definition)).size, 5, step.id);
      for (const pair of step.pairs) assert.ok(pair.term.trim() && pair.definition.trim(), step.id);
    } else {
      assert.fail(`unexpected step kind ${step.kind} in lessons (${step.id})`);
    }
  }
});

test("lessons: mixed-review extras are well-formed and ids stay unique", () => {
  assert.equal(confusableScenarios.length, 6);
  assert.equal(scenarioQuestions.length, 3);
  assert.equal(recallCards.length, 3);
  for (const step of confusableScenarios) {
    assert.ok(step.tag.trim() && step.scenario.trim(), step.id);
    assertChoiceStep(step);
  }
  for (const step of scenarioQuestions) {
    assert.ok(step.tag.trim() && step.prompt.trim(), step.id);
    assertChoiceStep(step);
  }
  for (const step of recallCards) {
    assert.ok(step.tag.trim() && step.prompt.trim() && step.answer.trim() && step.explain.trim(), step.id);
  }
  const allIds = [...steps, ...confusableScenarios, ...scenarioQuestions, ...recallCards].map((s) => s.id);
  assert.equal(new Set(allIds).size, allIds.length);
});
