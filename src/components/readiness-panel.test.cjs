/* eslint-disable @typescript-eslint/no-require-imports -- Renders the readiness panel without a browser or the local API. */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
require.extensions[".tsx"] = (module, filename) => {
  const source = fs.readFileSync(filename, "utf8");
  module._compile(ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true, jsx: ts.JsxEmit.ReactJSX },
  }).outputText, filename);
};
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const { ReadinessPanel } = require("./readiness-panel.tsx");

const emptyReport = {
  framing: "provisional",
  framingDetail: "Provisional practice estimate. This is not a verified interview-ready score and not a hiring probability.",
  profile: {
    id: "senior-full-stack",
    label: "Senior Full-Stack",
    frontendNote: "Frontend engineering is an existing professional strength. It is not a scored domain on the Senior Full-Stack profile.",
    weights: { coding: 0.4, systemDesign: 0.3, backend: 0.2, behavioral: 0.1 },
  },
  composite: { headline: null, verified: null },
  band: { id: "establishing-baseline", label: "Establishing baseline" },
  readyBandBlocked: true,
  uncertainty: { low: null, high: null },
  evidence: { windowDays: 28, judgments: 0, independentJudgments: 0, novelCoding: 0, freshness: "none", freshnessDays: null },
  domains: [
    { id: "coding", label: "Coding", weight: 0.4, score: null, independentCount: 0, minimumIndependent: 20, distinctConcepts: 0, sufficient: false },
    { id: "systemDesign", label: "System design", weight: 0.3, score: null, independentCount: 0, minimumIndependent: 4, distinctConcepts: 0, sufficient: false },
    { id: "backend", label: "Backend", weight: 0.2, score: null, independentCount: 0, minimumIndependent: 12, distinctConcepts: 0, sufficient: false },
    { id: "behavioral", label: "Behavioral", weight: 0.1, score: null, independentCount: 0, minimumIndependent: 4, distinctConcepts: 0, sufficient: false },
  ],
  gates: [{ id: "insufficient_evidence", label: "Evidence", status: "open", reason: "Coding, System design, Backend, Behavioral are below the evidence minimum. No verified score." }],
  phases: [
    { id: "time_to_approach", label: "Time to approach", medianSeconds: null, medianHintCount: null, completionRate: null, completed: 0, sampled: 0 },
    { id: "first_complete", label: "First complete", medianSeconds: null, medianHintCount: null, completionRate: null, completed: 0, sampled: 0 },
    { id: "debugging", label: "Debugging", medianSeconds: null, medianHintCount: null, completionRate: null, completed: 0, sampled: 0 },
    { id: "hints", label: "Hints", medianSeconds: null, medianHintCount: null, completionRate: null, completed: 0, sampled: 0 },
  ],
  gradedExams: 0,
  deferredUntilGradedExams: 5,
  learningHealth: {
    note: "Learning health tracks retention, review, misconceptions, and coverage. It is not an input to interview readiness.",
    retention: { solidConcepts: 0, independentPasses: 0, lapses: 0 },
    due: { count: 0 },
    misconceptions: { openReteach: 0 },
    coverage: { assessedConcepts: 0, totalConcepts: 0, rate: null },
  },
};

test("the readiness panel keeps a missing score blank and separates learning health", () => {
  const unavailable = renderToStaticMarkup(React.createElement(ReadinessPanel, { report: null, status: "unavailable" }));
  assert.match(unavailable, /No score is assumed/);
  assert.doesNotMatch(unavailable, /XP|streak/i);

  const html = renderToStaticMarkup(React.createElement(ReadinessPanel, { report: emptyReport, status: "ready" }));
  assert.match(html, /Provisional/);
  assert.match(html, /No verified score/);
  assert.match(html, /aria-label="Readiness headline"[^>]*>—</);
  assert.match(html, /Open · Evidence/);
  assert.match(html, /Frontend engineering is an existing professional strength/);
  assert.match(html, /Coding/);
  assert.match(html, /not enough evidence/);
  assert.match(html, /Time to approach/);
  assert.match(html, /Learning health/);
  assert.match(html, /not an input to interview readiness/);
  assert.match(html, /min-w-0/);
  assert.match(html, /break-words/);
  assert.doesNotMatch(html, /whitespace-nowrap|min-w-\[|XP|streak/i);
  const headline = html.match(/aria-label="Readiness headline"[^>]*>([^<]*)</);
  assert.equal(headline?.[1], "—");
});

test("gates sit with the score and phase rates sit with the times", () => {
  const report = {
    ...emptyReport,
    composite: { headline: 80, verified: null },
    band: { id: "approaching", label: "Approaching interview conditions" },
    uncertainty: { low: 65, high: 90 },
    framingDetail: "Provisional practice estimate.",
    gates: [{ id: "no_mock", label: "Mock", status: "open", reason: "No mock interview is recorded. Readiness stays unverified." }],
    phases: [
      { id: "time_to_approach", label: "Time to approach", medianSeconds: 90, medianHintCount: null, completionRate: 2 / 3, completed: 2, sampled: 3 },
      { id: "first_complete", label: "First complete", medianSeconds: 240, medianHintCount: null, completionRate: 2 / 3, completed: 2, sampled: 3 },
      { id: "debugging", label: "Debugging", medianSeconds: 105, medianHintCount: null, completionRate: 2 / 3, completed: 2, sampled: 3 },
      { id: "hints", label: "Hints", medianSeconds: null, medianHintCount: 1, completionRate: 2 / 3, completed: 2, sampled: 3 },
    ],
    domains: emptyReport.domains.map((domain) => domain.id === "coding" ? { ...domain, score: 80, independentCount: 20, sufficient: true } : domain),
  };
  const html = renderToStaticMarkup(React.createElement(ReadinessPanel, { report, status: "ready" }));
  assert.match(html, /aria-label="Readiness headline"[^>]*>80</);
  assert.match(html, /Open · Mock/);
  assert.match(html, /ready band blocked/);
  assert.match(html, /1m 30s/);
  assert.match(html, /67% · 2\/3/);
  assert.match(html, /1 median/);
  assert.match(html, /Plausible 65/);
});
