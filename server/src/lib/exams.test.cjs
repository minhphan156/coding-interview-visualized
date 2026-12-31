/* eslint-disable @typescript-eslint/no-require-imports -- Tests exercise the local SQLite core and Route Handlers with isolated databases. */
const { test, beforeEach, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const ts = require("typescript");
const Database = require("better-sqlite3");
require.extensions[".ts"] = (module, filename) => {
  const source = fs.readFileSync(filename, "utf8");
  module._compile(ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText, filename);
};
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "civ-exam-test-"));
process.env.CIV_DB_PATH = path.join(tempDir, "exam.db");
process.env.CIV_BACKUP_DIR = path.join(tempDir, "backups");
const { getDatabase, closeDatabase, SCHEMA_VERSION } = require("./db.ts");
const service = require("./exam-service.ts");
const repository = require("./repository.ts");
const { randomUUID } = require("node:crypto");
const { timingEventSchema } = require("./exam-schemas.ts");
const exportRoute = require("../app/api/export/route.ts");
const fullExportRoute = require("../app/api/export/full/route.ts");
const contextRoute = require("../app/api/exams/context/route.ts");
const reviseRoute = require("../app/api/judgments/[id]/revise/route.ts");

beforeEach(() => {
  closeDatabase();
  for (const suffix of ["", "-wal", "-shm"]) {
    try { fs.unlinkSync(`${process.env.CIV_DB_PATH}${suffix}`); } catch { /* no previous test db */ }
  }
  fs.rmSync(process.env.CIV_BACKUP_DIR, { recursive: true, force: true });
});
after(() => {
  closeDatabase();
  fs.rmSync(tempDir, { recursive: true, force: true });
});

const quote = "Cache-aside reads Redis first, then queries the database on a cache miss.";
const concept = { slug: "cache-aside", title: "Cache-aside", kind: "concept" };
function setup() {
  const db = getDatabase();
  repository.seedConcepts(db, { concepts: [concept], done: {} });
  const artifactId = randomUUID();
  db.prepare(`INSERT INTO artifacts (id, type, content_md, source_ref, content_hash, created_at)
    VALUES (?, 'note', ?, 'test:note', 'hash', ?)`)
    .run(artifactId, `## Cache-aside\n${quote}`, new Date().toISOString());
  const initial = service.createExam(db, { targetDate: new Date().toISOString().slice(0, 10), budgetMinutes: 15, requestId: `initial-${randomUUID()}` }).response;
  const proposal = {
    id: randomUUID(), prompt: "From memory, explain the cache-aside read flow and what happens on a miss.",
    format: "free_recall", difficulty: 2, estimatedSeconds: 240,
    referenceAnswer: "Check Redis first; on a miss, query the database and populate the cache.",
    rubric: [{ id: "flow", detail: "Explains the cache-first read and database fallback.", critical: true, acceptable: [] }],
    misconceptions: ["The cache is always authoritative."],
    sources: [{ artifactId, conceptSlug: concept.slug, quote, relationship: "grounded" }],
  };
  const imported = service.importQuestions(db, initial.examId, { requestId: `proposal-${randomUUID()}`, questions: [proposal] });
  const question = imported.response.acceptedIds[0];
  service.reviewQuestion(db, question.id, { action: "approve", version: question.version, reviewer: "test-reviewer" });
  const exam = service.createExam(db, { targetDate: new Date().toISOString().slice(0, 10), budgetMinutes: 15, requestId: `exam-${randomUUID()}` }).response;
  return { db, examId: exam.examId, questionId: question.id, itemId: service.getStudentExam(db, exam.examId).items[0].itemId };
}
function answer(db, examId, itemId, text = "I check Redis first, then query the database on a miss.", confidence = 75, requestId = `answer-${randomUUID()}`) {
  service.startExam(db, examId);
  return service.submitAttempt(db, examId, { requestId, itemId, answer: text, confidence, selfLabel: null, hintsUsed: 0, cueLevel: 0 }).response;
}
function addQuestion(db, examId, patch = {}) {
  const artifactId = db.prepare("SELECT id FROM artifacts LIMIT 1").get().id;
  const proposal = {
    id: patch.id ?? randomUUID(),
    prompt: patch.prompt ?? "From memory, explain cache-aside when a product catalog read has never been cached.",
    format: "application", difficulty: 3, estimatedSeconds: 240,
    referenceAnswer: "Check Redis first; on a miss, query the database and populate the cache.",
    rubric: [{ id: "flow", detail: "Explains the cache-first read and database fallback.", critical: true, acceptable: [] }],
    misconceptions: ["The cache is always authoritative."],
    sources: [{ artifactId, conceptSlug: concept.slug, quote, relationship: "grounded" }],
  };
  const imported = service.importQuestions(db, examId, { requestId: `variant-q-${randomUUID()}`, questions: [proposal] }).response;
  const question = imported.acceptedIds[0];
  service.reviewQuestion(db, question.id, { action: "approve", version: question.version, reviewer: "test-reviewer" });
  return question;
}
function grade(attemptId, options = {}) {
  return {
    requestId: options.requestId ?? `grade-${randomUUID()}`,
    judgments: [{
      attemptId, conceptSlug: concept.slug,
      bucket: options.bucket ?? "knows", score: options.score ?? 4, confidence: Object.hasOwn(options, "confidence") ? options.confidence : 75,
      graderConfidence: options.graderConfidence ?? 0.95, rationale: options.rationale ?? "Evidence demonstrates the read path.",
      grader: "test-grader", rubricVersion: 1, independent: options.independent ?? true,
      variantPass: options.variantPass ?? false,
      evidence: options.evidence ?? [{ finding: "correct", evidenceQuote: "I check Redis first", expectedDetail: "Check cache before database.", explanation: "The answer states the cache-first read." }],
    }],
  };
}

test("v5 migration preserves v4 questions and creates timing/behavioral schema with foreign keys enabled", () => {
  closeDatabase();
  const legacy = new Database(process.env.CIV_DB_PATH);
  legacy.exec(`CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    INSERT INTO meta (key, value) VALUES ('schema_version', '4');
    CREATE TABLE question_bank (
      id TEXT NOT NULL, version INTEGER NOT NULL CHECK (version > 0), prompt_md TEXT NOT NULL,
      format TEXT NOT NULL CHECK (format IN ('free_recall', 'cued_short_answer', 'application', 'recognition', 'coding', 'system_design', 'debugging')),
      difficulty INTEGER NOT NULL CHECK (difficulty BETWEEN 1 AND 5),
      estimated_seconds INTEGER NOT NULL CHECK (estimated_seconds BETWEEN 30 AND 3600),
      rubric_json TEXT NOT NULL, reference_answer_md TEXT NOT NULL, generator TEXT NOT NULL,
      qc_status TEXT NOT NULL CHECK (qc_status IN ('pending', 'approved', 'rejected')), created_at TEXT NOT NULL,
      PRIMARY KEY (id, version));
    INSERT INTO question_bank VALUES ('legacy-question', 1, 'Legacy prompt', 'free_recall', 2, 120, '{}', 'Legacy answer', 'test', 'pending', '2026-12-29T00:00:00.000Z');`);
  legacy.close();
  const db = getDatabase();
  assert.equal(SCHEMA_VERSION, 5);
  assert.equal(db.pragma("foreign_keys", { simple: true }), 1);
  const tables = new Set(db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((row) => row.name));
  for (const table of ["artifacts", "question_bank", "question_sources", "exam_sessions", "exam_items", "exam_item_concepts", "attempts", "answers", "concept_judgments", "judgment_evidence", "concept_profile", "schedule_decisions", "agent_runs", "idempotency_keys", "concept_candidates", "reteach_queue", "audit_log", "exam_timing_events"]) assert.ok(tables.has(table), table);
  assert.equal(db.prepare("SELECT prompt_md FROM question_bank WHERE id = 'legacy-question'").get().prompt_md, "Legacy prompt");
  db.prepare(`INSERT INTO question_bank (id, version, prompt_md, format, difficulty, estimated_seconds, rubric_json,
    reference_answer_md, generator, qc_status, created_at) VALUES ('behavioral-check', 1, 'Leadership scope prompt',
    'behavioral_scope', 4, 180, '{}', 'Answer', 'test', 'pending', '2026-12-29T00:00:00.000Z')`).run();
  const artifactId = randomUUID();
  db.prepare(`INSERT INTO concepts (id, title, kind, state, updated_at) VALUES ('legacy-concept', 'Legacy', 'concept', 'seen', 0)`).run();
  db.prepare(`INSERT INTO artifacts (id, type, content_md, content_hash, created_at) VALUES (?, 'note', 'Legacy source', 'hash', '2026-12-29T00:00:00.000Z')`).run(artifactId);
  db.prepare(`INSERT INTO question_sources (id, question_id, question_version, artifact_id, concept_slug, source_quote, relationship)
    VALUES (?, 'legacy-question', 1, ?, 'legacy-concept', 'Legacy source', 'grounded')`).run(randomUUID(), artifactId);
  assert.deepEqual(db.pragma("foreign_key_check"), []);
});

test("senior leadership/scope formats import and feed planner coverage metadata", () => {
  const { db, examId } = setup();
  const artifactId = db.prepare("SELECT id FROM artifacts LIMIT 1").get().id;
  const proposal = {
    id: randomUUID(), prompt: "Describe a leadership decision that changed a project’s scope and outcome.",
    format: "behavioral_leadership", difficulty: 4, estimatedSeconds: 300,
    referenceAnswer: "Explain the context, options, decision, influence, and measurable result.",
    rubric: [{ id: "scope-decision", detail: "States the scope decision and explains its measurable impact.", critical: true, acceptable: [] }],
    misconceptions: [], sources: [{ artifactId, conceptSlug: concept.slug, quote, relationship: "transfer" }],
  };
  const imported = service.importQuestions(db, examId, { requestId: `behavioral-${randomUUID()}`, questions: [proposal] }).response;
  const question = imported.acceptedIds[0];
  service.reviewQuestion(db, question.id, { action: "approve", version: question.version, reviewer: "test-reviewer" });
  const planned = service.createExam(db, {
    targetDate: new Date().toISOString().slice(0, 10), budgetMinutes: 15, requestId: `senior-plan-${randomUUID()}`,
  }).response;
  assert.equal(planned.targetLevel, "senior");
  assert.ok(planned.seniorCoverage.leadershipScopeItems >= 1);
  assert.ok(planned.seniorCoverage.mediumHardItems >= 1);
  assert.ok(planned.blueprint.blocks.includes("system_design_depth"));
  assert.equal(service.getStudentExam(db, planned.examId).items[0].question.format, "behavioral_leadership");
});

test("timing events persist raw item/section milestones and report medians by type and difficulty", () => {
  const first = setup();
  const secondExam = service.createExam(first.db, {
    targetDate: new Date().toISOString().slice(0, 10), budgetMinutes: 15, requestId: `second-timing-${randomUUID()}`,
  }).response;
  const secondItemId = service.getStudentExam(first.db, secondExam.examId).items[0].itemId;
  const base = Date.parse("2026-12-29T10:00:00.000Z");
  const send = (examId, itemId, eventType, seconds, metadata = {}) => {
    const input = { eventId: randomUUID(), requestId: `timing-${randomUUID()}`, itemId, eventType,
      eventAt: new Date(base + seconds * 1000).toISOString(), metadata };
    assert.equal(timingEventSchema.safeParse(input).success, true);
    return service.recordTimingEvent(first.db, examId, input);
  };
  send(first.examId, null, "section_started", 0, { section: "Exam" });
  send(first.examId, first.itemId, "item_shown", 0);
  send(first.examId, first.itemId, "first_input", 20);
  send(first.examId, first.itemId, "approach_stated", 45);
  send(first.examId, first.itemId, "hint_used", 60, { hintCount: 1 });
  send(first.examId, first.itemId, "hint_used", 80, { hintCount: 2 });
  send(first.examId, first.itemId, "confidence_selected", 90, { confidence: 75 });
  send(first.examId, first.itemId, "submitted", 120);
  send(first.examId, null, "section_completed", 300, { section: "Exam" });
  send(secondExam.examId, secondItemId, "item_shown", 3600);
  send(secondExam.examId, secondItemId, "first_input", 3630);
  send(secondExam.examId, secondItemId, "approach_stated", 3670);
  send(secondExam.examId, secondItemId, "hint_used", 3700, { hintCount: 1 });
  send(secondExam.examId, secondItemId, "confidence_selected", 3720, { confidence: 95 });
  send(secondExam.examId, secondItemId, "submitted", 3780);

  assert.equal(timingEventSchema.safeParse({ eventId: randomUUID(), requestId: "timing-leak-check-0001", itemId: first.itemId,
    eventType: "item_shown", eventAt: new Date(base).toISOString(), metadata: { answer: "must not be stored as timing metadata" } }).success, false);
  const report = service.getExamTiming(first.db);
  assert.equal(report.events.length, 15);
  const firstTiming = report.items.find((item) => item.itemId === first.itemId);
  assert.equal(firstTiming.shownAt, new Date(base).toISOString());
  assert.equal(firstTiming.firstInputAt, new Date(base + 20_000).toISOString());
  assert.equal(firstTiming.approachStatedAt, new Date(base + 45_000).toISOString());
  assert.equal(firstTiming.submittedAt, new Date(base + 120_000).toISOString());
  assert.deepEqual(firstTiming.hintTimes, [new Date(base + 60_000).toISOString(), new Date(base + 80_000).toISOString()]);
  assert.equal(firstTiming.confidence, 75);
  assert.equal(report.sectionDurationsSeconds[0].durationSeconds, 300);
  assert.deepEqual(report.mediansByTypeDifficulty[0].medians, {
    shownToFirstInputSeconds: 25,
    shownToApproachSeconds: 57.5,
    firstInputToSubmitSeconds: 125,
    shownToSubmitSeconds: 150,
    hintCount: 1.5,
  });
  assert.equal(service.getExamReport(first.db, first.examId).timing.events.length, 9);

  const replayEvent = { eventId: randomUUID(), requestId: "timing-replay-0001", itemId: first.itemId,
    eventType: "first_input", eventAt: new Date(base + 22_000).toISOString(), metadata: {} };
  assert.equal(service.recordTimingEvent(first.db, first.examId, replayEvent).replayed, false);
  assert.equal(service.recordTimingEvent(first.db, first.examId, replayEvent).replayed, true);
  assert.throws(() => service.recordTimingEvent(first.db, first.examId, { ...replayEvent, eventAt: new Date(base + 23_000).toISOString() }),
    (error) => error.status === 409 && error.code === "IDEMPOTENCY_CONFLICT");
  assert.throws(() => service.recordTimingEvent(first.db, first.examId, { ...replayEvent, requestId: "timing-replay-0002", eventAt: new Date(base + 23_000).toISOString() }),
    (error) => error.status === 409 && error.code === "TIMING_EVENT_CONFLICT");
  assert.equal(service.recordTimingEvent(first.db, first.examId, { ...replayEvent, requestId: "timing-replay-0003" }).replayed, true);
  assert.equal(first.db.prepare("SELECT COUNT(*) AS count FROM exam_timing_events WHERE event_id = ?").get(replayEvent.eventId).count, 1);
});

test("answer and confidence are persisted before student-safe exam serialization reveals no key", () => {
  const { db, examId, itemId } = setup();
  const publicExam = service.getStudentExam(db, examId);
  const serialized = JSON.stringify(publicExam);
  assert.equal(publicExam.items.length, 1);
  assert.ok(!serialized.includes("referenceAnswer"));
  assert.ok(!serialized.includes("rubric"));
  assert.ok(!serialized.includes(quote));
  const started = service.startExam(db, examId);
  const result = answer(db, examId, itemId, "I check Redis first, then query the database on a miss.", 95);
  const context = service.getGradingContext(db, examId);
  assert.equal(context.items[0].answer, "I check Redis first, then query the database on a miss.");
  assert.equal(context.items[0].confidence, 95);
  assert.equal(started.startedAt, service.startExam(db, examId).startedAt);
  assert.ok(service.getStudentExam(db, examId).deadline);
  assert.ok(result.attemptId);
});

test("attempt retry is idempotent and a reused key with a different body conflicts", () => {
  const { db, examId, itemId } = setup();
  const requestId = "retry-answer-key-0001";
  const input = { requestId, itemId, answer: "I check Redis first.", confidence: 50, selfLabel: null, hintsUsed: 0, cueLevel: 0 };
  const first = service.submitAttempt(db, examId, input);
  const retry = service.submitAttempt(db, examId, input);
  assert.equal(first.response.attemptId, retry.response.attemptId);
  assert.equal(retry.replayed, true);
  assert.equal(db.prepare("SELECT COUNT(*) AS count FROM attempts").get().count, 1);
  assert.throws(() => service.submitAttempt(db, examId, { ...input, answer: "different answer" }), (error) => error.status === 409);
});

test("invalid forgotten grade without earlier independent success is rejected transactionally", () => {
  const { db, examId, itemId } = setup();
  const attemptResult = answer(db, examId, itemId);
  const bad = grade(attemptResult.attemptId, { bucket: "forgot", score: 1, evidence: [{ finding: "missed", evidenceQuote: null, expectedDetail: "Cache lookup first.", explanation: "No answer evidence." }] });
  assert.throws(() => service.gradeExam(db, examId, bad), (error) => error.status === 400 && error.code === "INVALID_GRADE");
  assert.equal(db.prepare("SELECT COUNT(*) AS count FROM concept_judgments").get().count, 0);
  assert.equal(db.prepare("SELECT COUNT(*) AS count FROM schedule_decisions").get().count, 0);
});

test("three independent passes on separate days including a variant are required for solid", () => {
  const { db, questionId } = setup();
  const DAY = 86_400_000;
  for (let index = 0; index < 3; index += 1) {
    const exam = service.createExam(db, { targetDate: new Date().toISOString().slice(0, 10), budgetMinutes: 15, requestId: `solid-exam-${index}-${randomUUID()}` }).response;
    const itemId = service.getStudentExam(db, exam.examId).items[0].itemId;
    if (index === 2) {
      const variant = addQuestion(db, exam.examId);
      assert.notEqual(`${variant.id}:${variant.version}`, `${questionId}:1`);
      db.prepare("UPDATE exam_items SET question_id = ?, question_version = ? WHERE id = ?").run(variant.id, variant.version, itemId);
    }
    const attemptResult = answer(db, exam.examId, itemId);
    if (index > 0) db.prepare("UPDATE concept_profile SET last_passed_at = ? WHERE concept_slug = ?")
      .run(new Date(Date.now() - index * DAY).toISOString(), concept.slug);
    service.gradeExam(db, exam.examId, grade(attemptResult.attemptId, { variantPass: false }));
  }
  const profile = db.prepare("SELECT independent_passes AS passes, variant_pass AS variant FROM concept_profile WHERE concept_slug = ?").get(concept.slug);
  const row = db.prepare("SELECT state FROM concepts WHERE id = ?").get(concept.slug);
  assert.equal(profile.passes, 3);
  assert.equal(profile.variant, 1);
  assert.equal(row.state, "solid");
});

test("the same question stays short of solid even when the grader sets variantPass", () => {
  const { db } = setup();
  const DAY = 86_400_000;
  for (let index = 0; index < 3; index += 1) {
    const exam = service.createExam(db, { targetDate: new Date().toISOString().slice(0, 10), budgetMinutes: 15, requestId: `same-q-${index}-${randomUUID()}` }).response;
    const itemId = service.getStudentExam(db, exam.examId).items[0].itemId;
    const attemptResult = answer(db, exam.examId, itemId);
    if (index > 0) db.prepare("UPDATE concept_profile SET last_passed_at = ? WHERE concept_slug = ?")
      .run(new Date(Date.now() - index * DAY).toISOString(), concept.slug);
    service.gradeExam(db, exam.examId, grade(attemptResult.attemptId, { variantPass: true }));
  }
  const profile = db.prepare("SELECT independent_passes AS passes, variant_pass AS variant FROM concept_profile WHERE concept_slug = ?").get(concept.slug);
  assert.equal(profile.passes, 3);
  assert.equal(profile.variant, 0);
  assert.equal(db.prepare("SELECT state FROM concepts WHERE id = ?").get(concept.slug).state, "seen");
  assert.equal(db.prepare("SELECT MAX(variant_pass) AS variant FROM concept_judgments").get().variant, 0);
});

test("a new version of the same question counts as an unfamiliar variant", () => {
  const { db, questionId } = setup();
  const DAY = 86_400_000;
  for (let index = 0; index < 3; index += 1) {
    const exam = service.createExam(db, { targetDate: new Date().toISOString().slice(0, 10), budgetMinutes: 15, requestId: `version-q-${index}-${randomUUID()}` }).response;
    const itemId = service.getStudentExam(db, exam.examId).items[0].itemId;
    if (index === 2) {
      const variant = addQuestion(db, exam.examId, { id: questionId, prompt: "Version two: explain cache-aside for a catalog read that has never been cached." });
      assert.equal(variant.id, questionId);
      assert.equal(variant.version, 2);
      db.prepare("UPDATE exam_items SET question_id = ?, question_version = ? WHERE id = ?").run(variant.id, variant.version, itemId);
    }
    const attemptResult = answer(db, exam.examId, itemId);
    if (index > 0) db.prepare("UPDATE concept_profile SET last_passed_at = ? WHERE concept_slug = ?")
      .run(new Date(Date.now() - index * DAY).toISOString(), concept.slug);
    service.gradeExam(db, exam.examId, grade(attemptResult.attemptId, { variantPass: false }));
  }
  const profile = db.prepare("SELECT independent_passes AS passes, variant_pass AS variant FROM concept_profile WHERE concept_slug = ?").get(concept.slug);
  assert.equal(profile.passes, 3);
  assert.equal(profile.variant, 1);
  assert.equal(db.prepare("SELECT state FROM concepts WHERE id = ?").get(concept.slug).state, "solid");
});

test("hints or cues force independent false regardless of the grader flag", () => {
  const { db, examId, itemId } = setup();
  service.startExam(db, examId);
  const hinted = service.submitAttempt(db, examId, {
    requestId: `hinted-${randomUUID()}`, itemId, answer: "I check Redis first, then query the database on a miss.",
    confidence: 75, selfLabel: null, hintsUsed: 2, cueLevel: 0,
  }).response;
  assert.throws(() => service.gradeExam(db, examId, grade(hinted.attemptId, { independent: true })),
    (error) => error.status === 400 && error.code === "INVALID_GRADE");
  assert.equal(db.prepare("SELECT COUNT(*) AS count FROM concept_judgments").get().count, 0);

  const cuedExam = service.createExam(db, { targetDate: new Date().toISOString().slice(0, 10), budgetMinutes: 15, requestId: `cued-exam-${randomUUID()}` }).response;
  const cuedItem = service.getStudentExam(db, cuedExam.examId).items[0].itemId;
  const cued = service.submitAttempt(db, cuedExam.examId, {
    requestId: `cued-${randomUUID()}`, itemId: cuedItem, answer: "I check Redis first, then query the database on a miss.",
    confidence: 75, selfLabel: null, hintsUsed: 0, cueLevel: 2,
  }).response;
  assert.throws(() => service.gradeExam(db, cuedExam.examId, grade(cued.attemptId, { independent: true })),
    (error) => error.status === 400 && error.code === "INVALID_GRADE");

  const gapExam = service.createExam(db, { targetDate: new Date().toISOString().slice(0, 10), budgetMinutes: 15, requestId: `gap-exam-${randomUUID()}` }).response;
  const gapItem = service.getStudentExam(db, gapExam.examId).items[0].itemId;
  const gap = service.submitAttempt(db, gapExam.examId, {
    requestId: `gap-${randomUUID()}`, itemId: gapItem, answer: "I check Redis first, then query the database on a miss.",
    confidence: 75, selfLabel: null, hintsUsed: 1, cueLevel: 0,
  }).response;
  const graded = service.gradeExam(db, gapExam.examId, grade(gap.attemptId, {
    bucket: "doesnt_know", score: 1, independent: true,
    evidence: [{ finding: "missed", evidenceQuote: null, expectedDetail: "Unaided cache-first read.", explanation: "Hints were used." }],
  }));
  assert.equal(db.prepare("SELECT independent FROM concept_judgments WHERE id = ?").get(graded.response.judgments[0].id).independent, 0);
  assert.equal(db.prepare("SELECT independent_passes AS passes FROM concept_profile WHERE concept_slug = ?").get(concept.slug).passes, 0);
});

test("first miss is doesnt_know/seen; a demonstrated concept that later fails is forgot/shaky", () => {
  const { db, examId, itemId } = setup();
  const firstAttempt = answer(db, examId, itemId, "", null);
  const first = service.gradeExam(db, examId, grade(firstAttempt.attemptId, { bucket: "doesnt_know", score: 0, confidence: null, evidence: [{ finding: "missed", evidenceQuote: null, expectedDetail: "Cache-first read.", explanation: "No answer was submitted." }] }));
  assert.equal(first.response.judgments[0].state, "seen");
  assert.equal(db.prepare("SELECT next_review_at AS nextReviewAt FROM concept_profile WHERE concept_slug = ?").get(concept.slug).nextReviewAt !== null, true);

  const secondExam = service.createExam(db, { targetDate: new Date().toISOString().slice(0, 10), budgetMinutes: 15, requestId: `known-exam-${randomUUID()}` }).response;
  const secondItem = service.getStudentExam(db, secondExam.examId).items[0].itemId;
  const successful = answer(db, secondExam.examId, secondItem);
  service.gradeExam(db, secondExam.examId, grade(successful.attemptId));

  const thirdExam = service.createExam(db, { targetDate: new Date().toISOString().slice(0, 10), budgetMinutes: 15, requestId: `forgot-exam-${randomUUID()}` }).response;
  const thirdItem = service.getStudentExam(db, thirdExam.examId).items[0].itemId;
  const forgotten = answer(db, thirdExam.examId, thirdItem, "Indexes make every write faster.", 95);
  const forgottenGrade = service.gradeExam(db, thirdExam.examId, grade(forgotten.attemptId, { bucket: "forgot", score: 0, confidence: 95, evidence: [{ finding: "not_understood", evidenceQuote: "Indexes make every write faster.", expectedDetail: "Maintaining indexes adds write overhead.", explanation: "This is a misconception." }] }));
  assert.equal(forgottenGrade.response.judgments[0].bucket, "forgot");
  const profile = db.prepare("SELECT lapse_count AS lapses, next_review_at AS nextReviewAt FROM concept_profile WHERE concept_slug = ?").get(concept.slug);
  assert.equal(profile.lapses, 1);
  assert.ok(Date.parse(profile.nextReviewAt) > Date.now());
});

test("persistent misunderstanding queues reteaching and low-confidence grades request review", () => {
  const { db, examId, itemId } = setup();
  const attemptResult = answer(db, examId, itemId, "TTL prevents all simultaneous misses from reaching the database.", 95);
  const result = service.gradeExam(db, examId, grade(attemptResult.attemptId, {
    bucket: "doesnt_understand", score: 1, confidence: 95, graderConfidence: 0.62, rationale: "Confuses expiry with request coalescing.",
    evidence: [{ finding: "not_understood", evidenceQuote: "TTL prevents all simultaneous misses", expectedDetail: "TTL alone does not prevent concurrent cache misses.", explanation: "A stampede still needs coordination or stale serving." }],
  }));
  assert.equal(result.response.reviewRequired, true);
  assert.equal(result.response.judgments[0].state, "shaky");
  assert.equal(result.response.judgments[0].nextReviewAt, null);
  assert.equal(service.getReteachQueue(db).length, 1);
  assert.equal(db.prepare("SELECT COUNT(*) AS count FROM schedule_decisions WHERE concept_slug = ?").get(concept.slug).count, 1);
  const timingVerdict = db.prepare("SELECT verdict, event_type AS eventType FROM exam_timing_events WHERE item_id = ? AND event_type = 'verdict_recorded'").get(itemId);
  assert.deepEqual(timingVerdict, { verdict: "doesnt_understand", eventType: "verdict_recorded" });
});

test("appeal supersedes old judgment while preserving its history and recomputing current bucket", () => {
  const { db, examId, itemId } = setup();
  const attemptResult = answer(db, examId, itemId);
  const originalResult = service.gradeExam(db, examId, grade(attemptResult.attemptId));
  const originalId = originalResult.response.judgments[0].id;
  const revised = service.reviseJudgment(db, originalId, {
    requestId: "appeal-request-00001", bucket: "forgot", score: 1, confidence: 75,
    rationale: "The cited evidence was not sufficient for a pass.", reason: "I disagree with the interpretation.",
    evidence: [{ finding: "missed", evidenceQuote: null, expectedDetail: "Explains fallback behavior.", explanation: "The answer did not explain the fallback." }],
  });
  assert.equal(revised.response.status, "superseded");
  assert.equal(db.prepare("SELECT COUNT(*) AS count FROM concept_judgments WHERE id = ?").get(originalId).count, 1);
  const child = db.prepare("SELECT supersedes_id AS parent FROM concept_judgments WHERE id = ?").get(revised.response.judgment.id);
  assert.equal(child.parent, originalId);
  const report = service.getExamReport(db, examId);
  assert.equal(report.counts.knows, 0);
  assert.equal(report.counts.forgot, 1);
  assert.equal(db.prepare("SELECT state FROM concepts WHERE id = ?").get(concept.slug).state, "shaky");
});

test("graded request retries return the original result, not duplicate ledger events", () => {
  const { db, examId, itemId } = setup();
  const attemptResult = answer(db, examId, itemId);
  const payload = grade(attemptResult.attemptId, { requestId: "grade-retry-key-0001" });
  const first = service.gradeExam(db, examId, payload);
  const retry = service.gradeExam(db, examId, payload);
  assert.equal(retry.replayed, true);
  assert.deepEqual(retry.response, first.response);
  assert.equal(db.prepare("SELECT COUNT(*) AS count FROM concept_judgments").get().count, 1);
  assert.equal(db.prepare("SELECT COUNT(*) AS count FROM schedule_decisions").get().count, 1);
});

test("backup uses VACUUM INTO and a copied restore passes integrity and foreign-key checks", () => {
  const { db } = setup();
  const saved = service.createSqliteBackup(db, "restore-proof.db");
  const file = path.join(process.env.CIV_BACKUP_DIR, saved.backupName);
  assert.ok(fs.existsSync(file));
  assert.ok(saved.bytes > 0);
  const restored = new Database(file, { readonly: true });
  try {
    assert.equal(restored.pragma("integrity_check", { simple: true }), "ok");
    assert.deepEqual(restored.pragma("foreign_key_check"), []);
    assert.equal(restored.prepare("SELECT value FROM meta WHERE key = 'schema_version'").get().value, "5");
    assert.equal(restored.prepare("SELECT COUNT(*) AS count FROM question_bank").get().count, 1);
  } finally { restored.close(); }
});

test("unauthorized MCP tools are denied and the attempt is written to audit_log", () => {
  closeDatabase();
  const input = [
    JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "test", version: "1" } } }),
    JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "append_daily_note", arguments: { date: "2026-12-30", text: "No access", requestId: "unauthorized-write-0001" } } }),
  ].join("\n") + "\n";
  const child = spawnSync(process.execPath, ["server/src/mcp-server.mjs"], {
    cwd: path.resolve(__dirname, "../../.."), input, encoding: "utf8",
    env: { ...process.env, CIV_DB_PATH: process.env.CIV_DB_PATH, CIV_MCP_AGENT: "intruder", CIV_MCP_PERMISSIONS: "{}" },
  });
  assert.equal(child.status, 0, child.stderr);
  const messages = child.stdout.trim().split("\n").map((line) => JSON.parse(line));
  assert.equal(messages[1].result.isError, true);
  assert.match(messages[1].result.content[0].text, /denied/i);
  const auditRow = getDatabase().prepare("SELECT agent, result FROM audit_log WHERE action = 'append_daily_note'").get();
  assert.deepEqual(auditRow, { agent: "intruder", result: "denied" });
});

function agentConfig() {
  process.env.CIV_AGENT_CONFIG = JSON.stringify({
    "reviewer-agent": { token: "test-token-value", permissions: ["revise_judgment", "read_context", "export_full"] },
  });
}
function callMcp(calls, tools) {
  closeDatabase();
  const messages = [
    { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "test", version: "1" } } },
    ...calls.map((call, index) => ({ jsonrpc: "2.0", id: index + 2, method: "tools/call", params: call })),
  ];
  const child = spawnSync(process.execPath, ["server/src/mcp-server.mjs"], {
    cwd: path.resolve(__dirname, "../../.."),
    input: `${messages.map((message) => JSON.stringify(message)).join("\n")}\n`,
    encoding: "utf8",
    env: {
      ...process.env,
      CIV_DB_PATH: process.env.CIV_DB_PATH,
      CIV_MCP_AGENT: "grader",
      CIV_MCP_PERMISSIONS: JSON.stringify({ grader: tools }),
    },
  });
  assert.equal(child.status, 0, child.stderr);
  return child.stdout.trim().split("\n").map((line) => JSON.parse(line));
}

test("student export hides planted rubric, reference, judgment, evidence, idempotency, and audit secrets", async () => {
  agentConfig();
  const { db, examId, itemId } = setup();
  const attemptResult = answer(db, examId, itemId);
  service.gradeExam(db, examId, grade(attemptResult.attemptId));
  db.prepare("UPDATE question_bank SET rubric_json = ?, reference_answer_md = ?").run(JSON.stringify({ detail: "DO-NOT-SHOW" }), "SECRET REFERENCE ANSWER");
  db.prepare("UPDATE judgment_evidence SET explanation = ?").run("EVIDENCE-SECRET-MARKER");
  db.prepare("INSERT INTO idempotency_keys (key, request_hash, response_json, created_at) VALUES (?, 'hash', ?, ?)")
    .run("idem-secret-key", JSON.stringify({ marker: "IDEMPOTENCY-SECRET-MARKER" }), new Date().toISOString());
  db.prepare("UPDATE audit_log SET detail_json = ?").run(JSON.stringify({ marker: "AUDIT-SECRET-MARKER" }));
  const secrets = ["DO-NOT-SHOW", "SECRET REFERENCE ANSWER", "EVIDENCE-SECRET-MARKER", "IDEMPOTENCY-SECRET-MARKER", "AUDIT-SECRET-MARKER"];
  const studentResponse = exportRoute.GET(new Request("http://127.0.0.1/api/export"));
  assert.equal(studentResponse.status, 200);
  const student = await studentResponse.json();
  const studentText = JSON.stringify(student);
  assert.equal(Object.hasOwn(student, "exam"), false);
  for (const secret of secrets) assert.equal(studentText.includes(secret), false, secret);

  const denied = await fullExportRoute.GET(new Request("http://127.0.0.1/api/export/full"));
  assert.equal(denied.status, 403);
  assert.equal((await denied.json()).error.code, "AGENT_UNAUTHORIZED");
  const denial = db.prepare("SELECT result, detail_json AS detail FROM audit_log WHERE action = 'unauthorized' ORDER BY created_at DESC LIMIT 1").get();
  assert.equal(denial.result, "denied");
  assert.match(denial.detail, /export_full/);

  const allowed = await fullExportRoute.GET(new Request("http://127.0.0.1/api/export/full", {
    headers: { "X-CIV-Agent": "reviewer-agent", "X-CIV-Agent-Token": "test-token-value" },
  }));
  assert.equal(allowed.status, 200);
  const fullText = JSON.stringify(await allowed.json());
  for (const secret of secrets) assert.equal(fullText.includes(secret), true, secret);
});

test("appeal and exam context require an agent and audit denials", async () => {
  agentConfig();
  const { db, examId, itemId } = setup();
  const deniedContext = await contextRoute.GET(new Request("http://127.0.0.1/api/exams/context?date=2026-12-30&minutes=15", {
    headers: { Origin: "http://127.0.0.1:4318", "X-CIV-Client": "1" },
  }));
  assert.equal(deniedContext.status, 403);
  assert.equal((await deniedContext.json()).error.code, "AGENT_UNAUTHORIZED");
  const allowedContext = await contextRoute.GET(new Request("http://127.0.0.1/api/exams/context?date=2026-12-30&minutes=15", {
    headers: { "X-CIV-Agent": "reviewer-agent", "X-CIV-Agent-Token": "test-token-value" },
  }));
  assert.equal(allowedContext.status, 200);
  assert.equal((await allowedContext.json()).policy.solid_requires_independent_passes, 3);

  const deniedRevise = await reviseRoute.POST(new Request("http://127.0.0.1/api/judgments/not-real/revise", {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: "http://127.0.0.1:4318", "X-CIV-Client": "1" },
    body: JSON.stringify({ requestId: "denied-appeal-0001" }),
  }), { params: Promise.resolve({ id: "not-real" }) });
  assert.equal(deniedRevise.status, 403);
  assert.equal((await deniedRevise.json()).error.code, "AGENT_UNAUTHORIZED");
  const denials = db.prepare("SELECT detail_json AS detail FROM audit_log WHERE action = 'unauthorized' AND result = 'denied'").all();
  assert.ok(denials.some((row) => row.detail.includes("read_context")));
  assert.ok(denials.some((row) => row.detail.includes("revise_judgment")));

  const attemptResult = answer(db, examId, itemId);
  const original = service.gradeExam(db, examId, grade(attemptResult.attemptId));
  const revised = await reviseRoute.POST(new Request(`http://127.0.0.1/api/judgments/${original.response.judgments[0].id}/revise`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-CIV-Client": "1", "X-CIV-Agent": "reviewer-agent", "X-CIV-Agent-Token": "test-token-value" },
    body: JSON.stringify({
      requestId: "appeal-allowed-0001", bucket: "forgot", score: 1, confidence: 75,
      rationale: "The cited evidence was not sufficient for a pass.", reason: "I disagree with the interpretation.",
      evidence: [{ finding: "missed", evidenceQuote: null, expectedDetail: "Explains fallback behavior.", explanation: "The answer did not explain the fallback." }],
    }),
  }), { params: Promise.resolve({ id: original.response.judgments[0].id }) });
  assert.equal(revised.status, 201);
  assert.equal((await revised.json()).status, "superseded");
});

test("MCP submit_answer stores hintsUsed and submit_judgment forwards every concept", () => {
  const { db, examId, itemId, questionId } = setup();
  repository.seedConcepts(db, { concepts: [{ slug: "cache-stampede", title: "Cache stampede", kind: "concept" }], done: {} });
  const artifactId = db.prepare("SELECT id FROM artifacts LIMIT 1").get().id;
  const question = db.prepare("SELECT question_id AS id, question_version AS version FROM exam_items WHERE id = ?").get(itemId);
  db.prepare(`INSERT INTO question_sources (id, question_id, question_version, artifact_id, concept_slug, source_quote, relationship)
    VALUES (?, ?, ?, ?, 'cache-stampede', ?, 'grounded')`).run(randomUUID(), question.id, question.version, artifactId, quote);
  db.prepare("INSERT INTO exam_item_concepts (item_id, concept_slug, role, expected_skill) VALUES (?, 'cache-stampede', 'primary', 'explain')").run(itemId);
  const evidence = { finding: "missed", evidenceQuote: null, expectedDetail: "Unaided cache-first read.", explanation: "Hints were used." };
  const judgment = (attemptId, slug, bucket) => ({
    attemptId, conceptSlug: slug, bucket, score: bucket === "knows" ? 4 : 1, confidence: 75, graderConfidence: 0.9,
    rationale: "Grade from the shared contract.", grader: "grader", rubricVersion: 1, independent: true, variantPass: true, evidence: [evidence],
  });

  const answered = callMcp([{
    name: "submit_answer",
    arguments: { examId, questionId, answer: "I check Redis first, then query the database on a miss.", confidence: 75, hintsUsed: 2, requestId: "mcp-answer-hints-0001" },
  }], ["submit_answer", "submit_judgment"]);
  assert.equal(answered[1].result.isError, undefined);
  const attempt = getDatabase().prepare("SELECT id, hints_used AS hintsUsed, cue_level AS cueLevel FROM attempts").get();
  assert.equal(attempt.hintsUsed, 2);
  assert.equal(attempt.cueLevel, 0);

  const rejected = callMcp([{
    name: "submit_judgment",
    arguments: { examId, requestId: "mcp-knows-hinted-0001", judgments: [judgment(attempt.id, concept.slug, "knows"), judgment(attempt.id, "cache-stampede", "knows")] },
  }], ["submit_answer", "submit_judgment"]);
  assert.equal(rejected[1].result.isError, true);
  assert.equal(getDatabase().prepare("SELECT COUNT(*) AS count FROM concept_judgments").get().count, 0);

  const graded = callMcp([{
    name: "submit_judgment",
    arguments: { examId, requestId: "mcp-both-concepts-0001", judgments: [judgment(attempt.id, concept.slug, "doesnt_know"), judgment(attempt.id, "cache-stampede", "doesnt_know")] },
  }], ["submit_answer", "submit_judgment"]);
  assert.equal(graded[1].result.isError, undefined);
  const body = JSON.parse(graded[1].result.content[0].text);
  assert.equal(body.pendingJudgments, 0);
  assert.equal(body.judgments.length, 2);
  const rows = getDatabase().prepare("SELECT concept_slug AS slug, independent, variant_pass AS variant FROM concept_judgments ORDER BY concept_slug").all();
  assert.deepEqual(rows.map((row) => row.slug), ["cache-aside", "cache-stampede"]);
  assert.ok(rows.every((row) => row.independent === 0 && row.variant === 0));
});
