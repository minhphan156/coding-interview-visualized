/* eslint-disable @typescript-eslint/no-require-imports -- Tests exercise the readiness service against an isolated SQLite file. */
const { test, beforeEach, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const ts = require("typescript");
const { randomUUID } = require("node:crypto");
require.extensions[".ts"] = (module, filename) => {
  const source = fs.readFileSync(filename, "utf8");
  module._compile(ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText, filename);
};

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "civ-readiness-test-"));
process.env.CIV_DB_PATH = path.join(tempDir, "readiness.db");
const { getDatabase, closeDatabase } = require("./db.ts");
const { getReadiness, seniorFullStackGeometricMean, roundToNearest5 } = require("./readiness.ts");
const route = require("../app/api/readiness/route.ts");

beforeEach(() => {
  closeDatabase();
  for (const suffix of ["", "-wal", "-shm"]) {
    try { fs.unlinkSync(`${process.env.CIV_DB_PATH}${suffix}`); } catch { /* no previous test db */ }
  }
});
after(() => {
  closeDatabase();
  fs.rmSync(tempDir, { recursive: true, force: true });
});

function iso(offsetMs = 0) {
  return new Date(Date.now() + offsetMs).toISOString();
}
function artifactId(db) {
  const existing = db.prepare("SELECT id FROM artifacts LIMIT 1").get();
  if (existing) return existing.id;
  const id = randomUUID();
  db.prepare("INSERT INTO artifacts (id, type, content_md, content_hash, created_at) VALUES (?, 'note', 'source', 'hash', ?)").run(id, iso());
  return id;
}
function ensureConcept(db, slug) {
  db.prepare("INSERT OR IGNORE INTO concepts (id, title, kind, state, updated_at) VALUES (?, ?, 'concept', 'seen', ?)").run(slug, slug, Date.now());
}
function addJudgment(db, { format, concept, score, independent = true, questionId, createdAt = iso(), relationship = "grounded" }) {
  ensureConcept(db, concept);
  const source = artifactId(db);
  const qid = questionId ?? randomUUID();
  if (!db.prepare("SELECT 1 FROM question_bank WHERE id = ? AND version = 1").get(qid)) {
    db.prepare(`INSERT INTO question_bank (id, version, prompt_md, format, difficulty, estimated_seconds, rubric_json,
      reference_answer_md, generator, qc_status, created_at) VALUES (?, 1, 'prompt', ?, 3, 120, '{}', 'answer', 'test', 'approved', ?)`)
      .run(qid, format, createdAt);
    db.prepare(`INSERT INTO question_sources (id, question_id, question_version, artifact_id, concept_slug, source_quote, relationship)
      VALUES (?, ?, 1, ?, ?, 'source', ?)`).run(randomUUID(), qid, source, concept, relationship);
  }
  const sessionId = randomUUID();
  const itemId = randomUUID();
  const attemptId = randomUUID();
  const judgmentId = randomUUID();
  db.prepare("INSERT INTO exam_sessions (id, target_date, status, budget_seconds, plan_json, created_at) VALUES (?, ?, 'graded', 3600, '{}', ?)")
    .run(sessionId, createdAt.slice(0, 10), createdAt);
  db.prepare("INSERT INTO exam_items (id, session_id, question_id, question_version, position, allocated_seconds, selection_reason) VALUES (?, ?, ?, 1, 0, 120, 'test')")
    .run(itemId, sessionId, qid);
  db.prepare("INSERT INTO attempts (id, item_id, attempt_no, started_at, submitted_at, hints_used, cue_level) VALUES (?, ?, 1, ?, ?, 0, 0)")
    .run(attemptId, itemId, createdAt, createdAt);
  db.prepare(`INSERT INTO concept_judgments (id, attempt_id, concept_slug, bucket, score, confidence, grader_confidence, rationale,
    grader, rubric_version, independent, variant_pass, created_at) VALUES (?, ?, ?, 'knows', ?, 75, 1, 'evidence', 'test', 1, ?, 0, ?)`)
    .run(judgmentId, attemptId, concept, score, independent ? 1 : 0, createdAt);
  return { sessionId, itemId, judgmentId, questionId: qid };
}
function addTiming(db, { sessionId, itemId, eventType, at, metadata = {}, format = "coding" }) {
  const eventId = randomUUID();
  db.prepare(`INSERT INTO exam_timing_events (event_id, event_hash, session_id, item_id, event_type, event_at, format, difficulty, metadata_json)
    VALUES (?, ?, ?, ?, ?, ?, ?, 3, ?)`).run(eventId, eventId, sessionId, itemId, eventType, at, format, JSON.stringify(metadata));
}
function seedDomain(db, { format, count, concepts, score, questionReuse = 1, formatAt = () => format }) {
  const questions = Array.from({ length: questionReuse }, () => randomUUID());
  let sample = null;
  for (let index = 0; index < count; index += 1) {
    sample = addJudgment(db, {
      format: formatAt(index),
      concept: concepts[index % concepts.length],
      score,
      questionId: questions[index % questions.length],
      createdAt: iso(index * 1000),
    });
  }
  return sample;
}
function seedMeasured(db, scores, codingQuestions = 20) {
  const coding = seedDomain(db, {
    format: "coding", count: 20, concepts: ["coding-main"], score: scores.coding, questionReuse: codingQuestions,
    formatAt: (index) => index === 0 ? "debugging" : "coding",
  });
  const design = seedDomain(db, { format: "system_design", count: 4, concepts: ["design-a", "design-b"], score: scores.design });
  seedDomain(db, {
    format: "application", count: 12, concepts: ["backend-a", "backend-b", "backend-c", "backend-d"], score: scores.backend,
    formatAt: (index) => index < 6 ? "application" : "free_recall",
  });
  seedDomain(db, {
    format: "behavioral_leadership", count: 4, concepts: ["own", "influence", "incident", "tradeoff"], score: scores.behavioral,
    formatAt: (index) => index % 2 ? "behavioral_scope" : "behavioral_leadership",
  });
  return { coding, design };
}
function closePracticeGates(db, refs) {
  const at = iso(-30_000);
  addTiming(db, { sessionId: refs.coding.sessionId, itemId: refs.coding.itemId, eventType: "item_shown", at });
  addTiming(db, { sessionId: refs.coding.sessionId, itemId: refs.coding.itemId, eventType: "submitted", at: iso(-20_000) });
  addTiming(db, {
    sessionId: refs.design.sessionId, itemId: refs.design.itemId, eventType: "system_design_phase", at: iso(-10_000),
    metadata: { phase: "deep_dive", action: "completed" }, format: "system_design",
  });
  db.prepare("UPDATE exam_sessions SET plan_json = '{\"mode\":\"mock\"}' WHERE id = ?").run(refs.coding.sessionId);
}

test("geometric mean keeps a real zero and refuses to zero-fill a missing domain", () => {
  const raw = seniorFullStackGeometricMean({ coding: 100, systemDesign: 50, backend: 50, behavioral: 100 });
  assert.ok(Math.abs(raw - Math.sqrt(5000)) < 1e-6);
  assert.equal(roundToNearest5(raw), 70);
  assert.equal(roundToNearest5(72), 70);
  assert.equal(roundToNearest5(73), 75);
  assert.equal(seniorFullStackGeometricMean({ coding: 100, systemDesign: 50, backend: 50, behavioral: null }), null);
  assert.equal(seniorFullStackGeometricMean({ coding: 0, systemDesign: 80, backend: 80, behavioral: 80 }), 0);
});

test("a measured history uses the geometric mean and rounds the headline to the nearest 5", () => {
  const db = getDatabase();
  seedMeasured(db, { coding: 4, design: 2, backend: 2, behavioral: 4 });
  const report = getReadiness(db);
  assert.equal(report.domains.find((domain) => domain.id === "coding").independentCount, 20);
  assert.equal(report.domains.find((domain) => domain.id === "coding").rawScore, 100);
  assert.equal(report.domains.find((domain) => domain.id === "systemDesign").rawScore, 50);
  assert.equal(report.domains.find((domain) => domain.id === "backend").rawScore, 50);
  assert.equal(report.domains.find((domain) => domain.id === "behavioral").rawScore, 100);
  assert.ok(Math.abs(report.composite.raw - Math.sqrt(5000)) < 1e-6);
  assert.equal(report.composite.headline, 70);
  assert.equal(report.profile.id, "senior-full-stack");
  assert.match(report.profile.frontendNote, /Frontend engineering is an existing professional strength/);
  assert.equal(report.evidence.freshness, "fresh");
  assert.ok(report.uncertainty.low <= 70 && report.uncertainty.high >= 70);
  assert.equal(report.uncertainty.low % 5, 0);
  assert.equal(report.uncertainty.high % 5, 0);
});

test("open gates block the interview-ready band until every gate is clear", () => {
  const db = getDatabase();
  const refs = seedMeasured(db, { coding: 4, design: 4, backend: 4, behavioral: 4 });
  const blocked = getReadiness(db);
  assert.equal(blocked.composite.headline, 100);
  assert.equal(blocked.composite.verified, null);
  assert.equal(blocked.framing, "provisional");
  assert.equal(blocked.readyBandBlocked, true);
  assert.equal(blocked.band.id, "approaching");
  assert.equal(blocked.gates.find((gate) => gate.id === "no_mock").status, "open");
  assert.ok(!["interview-ready", "strong"].includes(blocked.band.id));

  closePracticeGates(db, refs);
  const open = getReadiness(db);
  assert.equal(open.composite.verified, 100);
  assert.equal(open.framing, "verified");
  assert.equal(open.band.id, "strong");
  assert.equal(open.gates.every((gate) => gate.status === "clear"), true);
});

test("novel coding below the minimum blocks the ready band even when the composite is high", () => {
  const db = getDatabase();
  const refs = seedMeasured(db, { coding: 4, design: 4, backend: 4, behavioral: 4 }, 5);
  closePracticeGates(db, refs);
  const report = getReadiness(db);
  assert.equal(report.evidence.novelCoding, 5);
  assert.equal(report.composite.headline, 100);
  assert.equal(report.composite.verified, null);
  assert.equal(report.gates.find((gate) => gate.id === "novel_coding").status, "open");
  assert.equal(report.band.id, "approaching");
});

test("insufficient evidence stays provisional and never zero-fills a missing domain", () => {
  const db = getDatabase();
  const empty = getReadiness(db);
  assert.equal(empty.framing, "provisional");
  assert.equal(empty.composite.headline, null);
  assert.equal(empty.composite.raw, null);
  assert.equal(empty.composite.verified, null);
  assert.equal(empty.band.id, "establishing-baseline");
  assert.deepEqual(empty.uncertainty, { low: null, high: null, method: "wilson-half-width-around-headline" });
  assert.equal(empty.learningHealth.coverage.rate, null);
  for (const domain of empty.domains) {
    assert.equal(domain.score, null);
    assert.equal(domain.rawScore, null);
  }

  for (let index = 0; index < 20; index += 1) {
    addJudgment(db, { format: "coding", concept: "coding-main", score: 4, questionId: randomUUID(), createdAt: iso(index * 1000) });
  }
  const partial = getReadiness(db);
  assert.equal(partial.domains.find((domain) => domain.id === "coding").score, 100);
  for (const id of ["systemDesign", "backend", "behavioral"]) {
    const domain = partial.domains.find((item) => item.id === id);
    assert.equal(domain.score, null);
    assert.equal(domain.rawScore, null);
  }
  assert.equal(partial.composite.headline, null);
  assert.equal(partial.composite.raw, null);
  assert.equal(partial.gates.find((gate) => gate.id === "insufficient_evidence").status, "open");

  for (let index = 0; index < 5; index += 1) {
    addJudgment(db, { format: "coding", concept: "assisted", score: 4, independent: false, createdAt: iso(30_000 + index * 1000) });
  }
  const assisted = getReadiness(db);
  assert.equal(assisted.domains.find((domain) => domain.id === "coding").rawScore, 100);

  const staleAt = new Date(Date.now() - 40 * 24 * 60 * 60 * 1000).toISOString();
  closeDatabase();
  for (const suffix of ["", "-wal", "-shm"]) fs.rmSync(`${process.env.CIV_DB_PATH}${suffix}`, { force: true });
  const fresh = getDatabase();
  addJudgment(fresh, { format: "coding", concept: "old-coding", score: 4, createdAt: staleAt });
  const stale = getReadiness(fresh);
  assert.equal(stale.composite.headline, null);
  assert.equal(stale.domains.find((domain) => domain.id === "coding").rawScore, null);
  assert.equal(stale.evidence.freshness, "stale");

  const superseded = addJudgment(fresh, { format: "application", concept: "backend-a", score: 0, createdAt: iso() });
  const replacement = randomUUID();
  fresh.prepare(`INSERT INTO concept_judgments (id, attempt_id, concept_slug, bucket, score, confidence, grader_confidence, rationale,
    grader, rubric_version, supersedes_id, independent, variant_pass, created_at)
    SELECT ?, attempt_id, concept_slug, 'knows', 4, 75, 1, 'replaced', 'test', 1, id, 1, 0, ? FROM concept_judgments WHERE id = ?`)
    .run(replacement, iso(5000), superseded.judgmentId);
  const current = getReadiness(fresh);
  assert.equal(current.domains.find((domain) => domain.id === "backend").rawScore, 100);
});

test("phase medians come from timing events and sit beside completion rates", () => {
  const db = getDatabase();
  const base = Date.now() - 60_000;
  const at = (seconds) => new Date(base + seconds * 1000).toISOString();
  const first = addJudgment(db, { format: "coding", concept: "pace", score: 4, createdAt: at(0) });
  const second = addJudgment(db, { format: "coding", concept: "pace", score: 4, createdAt: at(1000) });
  const third = addJudgment(db, { format: "debugging", concept: "pace", score: 3, createdAt: at(2000) });
  const stamp = (item, eventType, seconds, metadata) => addTiming(db, {
    sessionId: item.sessionId, itemId: item.itemId, eventType, at: at(seconds), metadata, format: "coding",
  });
  stamp(first, "item_shown", 0);
  stamp(first, "approach_stated", 60);
  stamp(first, "coding_milestone", 120, { milestone: "first_code" });
  stamp(first, "coding_milestone", 180, { milestone: "tests_passed" });
  stamp(first, "submitted", 200);
  stamp(second, "item_shown", 1000);
  stamp(second, "approach_stated", 1120);
  stamp(second, "coding_milestone", 1150, { milestone: "first_code" });
  stamp(second, "hint_used", 1160, { hintCount: 1 });
  stamp(second, "hint_used", 1170, { hintCount: 2 });
  stamp(second, "coding_milestone", 1300, { milestone: "tests_passed" });
  stamp(second, "submitted", 1320);
  stamp(third, "item_shown", 2000);

  const phases = getReadiness(db).phases;
  const row = (id) => phases.find((phase) => phase.id === id);
  assert.equal(row("time_to_approach").medianSeconds, 90);
  assert.equal(row("time_to_approach").completed, 2);
  assert.equal(row("time_to_approach").sampled, 3);
  assert.equal(row("first_complete").medianSeconds, 240);
  assert.equal(row("first_complete").completed, 2);
  assert.equal(row("debugging").medianSeconds, 105);
  assert.equal(row("debugging").completed, 2);
  assert.equal(row("hints").medianHintCount, 1);
  assert.equal(row("hints").medianSeconds, null);
  assert.equal(row("hints").completed, 2);
  assert.equal(row("hints").sampled, 3);
  for (const phase of phases) assert.ok(Math.abs(phase.completionRate - 2 / 3) < 1e-9);
});

test("learning health changes do not move interview readiness", () => {
  const db = getDatabase();
  seedMeasured(db, { coding: 4, design: 2, backend: 2, behavioral: 4 });
  const before = getReadiness(db);
  const judgment = db.prepare("SELECT id, concept_slug FROM concept_judgments LIMIT 1").get();
  db.prepare("INSERT INTO concepts (id, title, kind, state, next_review_at, updated_at) VALUES ('extra-due', 'Extra due', 'concept', 'shaky', ?, ?)")
    .run(Date.now() - 1000, Date.now());
  db.prepare("INSERT INTO reteach_queue (id, concept_slug, judgment_id, action, status, created_at) VALUES (?, ?, ?, 'Reteach the gap', 'open', ?)")
    .run(randomUUID(), judgment.concept_slug, judgment.id, iso());
  const after = getReadiness(db);
  assert.deepEqual(after.composite, before.composite);
  assert.deepEqual(after.domains.map((domain) => domain.rawScore), before.domains.map((domain) => domain.rawScore));
  assert.ok(after.learningHealth.due.count > before.learningHealth.due.count);
  assert.ok(after.learningHealth.misconceptions.openReteach > before.learningHealth.misconceptions.openReteach);
  assert.equal(after.learningHealth.separated, true);
  assert.match(after.learningHealth.note, /not an input to interview readiness/);
  assert.notEqual(after.learningHealth.coverage.rate, before.learningHealth.coverage.rate);
});

test("GET /api/readiness returns the provisional report", async () => {
  const response = route.GET(new Request("http://127.0.0.1/api/readiness"));
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.framing, "provisional");
  assert.equal(body.composite.headline, null);
  assert.equal(body.profile.weights.coding, 0.4);
  assert.equal(body.profile.weights.systemDesign, 0.3);
  assert.equal(body.profile.weights.backend, 0.2);
  assert.equal(body.profile.weights.behavioral, 0.1);
  assert.equal(body.deferredUntilGradedExams, 5);
});
