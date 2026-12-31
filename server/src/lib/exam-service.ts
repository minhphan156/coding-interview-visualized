import { createHash, randomUUID } from "node:crypto";
import { mkdirSync, statSync } from "node:fs";
import { dirname, resolve } from "node:path";
import type { CivDatabase } from "./db";
import type { AttemptInput, CandidateDecision, CandidateProposal, ExamCreate, GradeInput, QuestionProposal, TimingEventInput } from "./exam-schemas";

const DAY = 86_400_000;
const LADDER = [1, 3, 7, 14, 30, 60, 90] as const;
const iso = (timestamp = Date.now()) => new Date(timestamp).toISOString();
const digest = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");

export class ExamError extends Error {
  constructor(message: string, public status = 400, public code = "EXAM_ERROR") { super(message); }
}

type Stored<T> = { response: T; replayed: boolean };
function existingIdempotency<T>(db: CivDatabase, key: string, input: unknown): Stored<T> | undefined {
  const prior = db.prepare("SELECT request_hash, response_json FROM idempotency_keys WHERE key = ?").get(key) as
    { request_hash: string; response_json: string } | undefined;
  if (!prior) return undefined;
  if (prior.request_hash !== digest(input)) throw new ExamError("Idempotency key was already used with a different payload.", 409, "IDEMPOTENCY_CONFLICT");
  return { response: JSON.parse(prior.response_json) as T, replayed: true };
}

function idempotent<T>(db: CivDatabase, key: string, input: unknown, work: () => T, agent = "student"): Stored<T> {
  const requestHash = digest(input);
  return db.transaction(() => {
    const prior = db.prepare("SELECT request_hash, response_json FROM idempotency_keys WHERE key = ?").get(key) as
      { request_hash: string; response_json: string } | undefined;
    if (prior) {
      if (prior.request_hash !== requestHash) throw new ExamError("Idempotency key was already used with a different payload.", 409, "IDEMPOTENCY_CONFLICT");
      return { response: JSON.parse(prior.response_json) as T, replayed: true };
    }
    const result = work();
    db.prepare("INSERT INTO idempotency_keys (key, request_hash, response_json, created_at) VALUES (?, ?, ?, ?)")
      .run(key, requestHash, JSON.stringify(result), iso());
    audit(db, agent, "idempotent_write", "request", key, "ok", { requestHash });
    return { response: result, replayed: false };
  }).immediate();
}

export function audit(db: CivDatabase, agent: string, action: string, resourceType: string, resourceId: string | null, result: string, detail: unknown = {}) {
  db.prepare("INSERT INTO audit_log (id, agent, action, resource_type, resource_id, result, detail_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
    .run(randomUUID(), agent, action, resourceType, resourceId, result, JSON.stringify(detail), iso());
}

function ensureConcept(db: CivDatabase, slug: string, title: string) {
  db.prepare(`INSERT INTO concepts (id, title, kind, state, last_learned_at, next_review_at, updated_at)
    VALUES (?, ?, 'concept', 'not_learned', NULL, NULL, ?) ON CONFLICT(id) DO NOTHING`).run(slug, title, Date.now());
}

export function proposeConcepts(db: CivDatabase, input: CandidateProposal) {
  let artifactId = input.artifactId;
  if (input.noteId) {
    const note = db.prepare("SELECT id, body_md, updated_at FROM notes WHERE id = ? AND deleted_at IS NULL").get(input.noteId) as
      { id: string; body_md: string; updated_at: string } | undefined;
    if (!note) throw new ExamError("Source note was not found.", 404, "NOTE_NOT_FOUND");
    artifactId = note.id;
    const hash = createHash("sha256").update(note.body_md).digest("hex");
    db.prepare(`INSERT INTO artifacts (id, type, content_md, source_ref, content_hash, created_at)
      VALUES (?, 'note', ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET content_md = excluded.content_md,
      content_hash = excluded.content_hash, created_at = excluded.created_at`)
      .run(note.id, note.body_md, `note:${note.id}`, hash, note.updated_at);
  }
  const artifact = db.prepare("SELECT content_md FROM artifacts WHERE id = ?").get(artifactId) as { content_md: string } | undefined;
  if (!artifact || !artifactId) throw new ExamError("Source artifact was not found.", 404, "ARTIFACT_NOT_FOUND");
  const out: { id: string; slug: string; status: string }[] = [];
  const transaction = db.transaction(() => {
    for (const candidate of input.candidates) {
      if (!artifact.content_md.includes(candidate.evidenceQuote)) throw new ExamError("Candidate evidence must be an exact quote from its source artifact.", 400, "UNVERIFIED_SOURCE_QUOTE");
      const id = randomUUID();
      db.prepare(`INSERT INTO concept_candidates (id, artifact_id, proposed_slug, proposed_title, evidence_quote, status, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, 'pending', ?, ?)`)
        .run(id, artifactId, candidate.slug, candidate.title, candidate.evidenceQuote, iso(), iso());
      out.push({ id, slug: candidate.slug, status: "pending" });
    }
    audit(db, "agent", "propose_concepts", "artifact", artifactId ?? null, "ok", { count: out.length });
  });
  transaction();
  return { candidates: out };
}

export function decideCandidate(db: CivDatabase, id: string, decision: CandidateDecision, agent = "human") {
  const row = db.prepare("SELECT * FROM concept_candidates WHERE id = ?").get(id) as
    { status: string; proposed_slug: string; proposed_title: string; evidence_quote: string; artifact_id: string } | undefined;
  if (!row) throw new ExamError("Candidate was not found.", 404, "CANDIDATE_NOT_FOUND");
  if (row.status !== "pending") throw new ExamError("Candidate has already been resolved.", 409, "CANDIDATE_RESOLVED");
  const now = iso();
  if (decision.action === "reject") {
    db.prepare("UPDATE concept_candidates SET status = 'rejected', updated_at = ? WHERE id = ?").run(now, id);
  } else if (decision.action === "merge") {
    if (!db.prepare("SELECT 1 FROM concepts WHERE id = ?").get(decision.into)) throw new ExamError("Merge target concept was not found.", 404, "CONCEPT_NOT_FOUND");
    db.prepare("UPDATE concept_candidates SET status = 'merged', merged_into = ?, concept_slug = ?, updated_at = ? WHERE id = ?")
      .run(decision.into, decision.into, now, id);
  } else {
    const title = decision.title;
    const slug = decision.slug;
    ensureConcept(db, slug, title);
    db.prepare("UPDATE concept_candidates SET status = 'approved', proposed_slug = ?, proposed_title = ?, concept_slug = ?, updated_at = ? WHERE id = ?")
      .run(slug, title, slug, now, id);
  }
  audit(db, agent, `candidate_${decision.action}`, "concept_candidate", id, "ok", decision);
  return { id, status: decision.action === "approve" || decision.action === "rename" ? "approved" : decision.action === "merge" ? "merged" : "rejected" };
}

export function listCandidates(db: CivDatabase) {
  return db.prepare(`SELECT id, artifact_id AS artifactId, proposed_slug AS slug, proposed_title AS title,
    evidence_quote AS evidenceQuote, status, concept_slug AS conceptSlug, merged_into AS mergedInto, created_at AS createdAt
    FROM concept_candidates ORDER BY created_at DESC`).all();
}

function validateQuestionSource(db: CivDatabase, question: QuestionProposal) {
  for (const source of question.sources) {
    const artifact = db.prepare("SELECT content_md FROM artifacts WHERE id = ?").get(source.artifactId) as { content_md: string } | undefined;
    if (!artifact || !artifact.content_md.includes(source.quote)) throw new ExamError("Every question source must be an exact quote from a stored artifact.", 400, "UNVERIFIED_SOURCE_QUOTE");
    if (!db.prepare("SELECT 1 FROM concepts WHERE id = ?").get(source.conceptSlug)) throw new ExamError(`Unknown concept: ${source.conceptSlug}`, 400, "CONCEPT_NOT_FOUND");
  }
  const rubricText = question.rubric.map((criterion) => criterion.detail.toLowerCase()).join(" ");
  const promptText = question.prompt.toLowerCase();
  if (!question.sources.some((source) => source.relationship === "transfer") &&
    question.rubric.some((criterion) => criterion.critical && criterion.detail.length > 160 && !promptText.includes(criterion.detail.slice(0, 32).toLowerCase()) && !sourceAllows(db, question.sources, criterion.detail))) {
    throw new ExamError("A critical rubric criterion appears unsupported by the cited source. Mark the source as transfer and provide a basis.", 400, "UNSUPPORTED_RUBRIC");
  }
  if (rubricText.length === 0 || question.referenceAnswer.trim().length < 1) throw new ExamError("Question needs a rubric and reference answer.", 400, "INCOMPLETE_QUESTION");
}
function sourceAllows(db: CivDatabase, sources: QuestionProposal["sources"], text: string) {
  return sources.some((source) => source.relationship === "transfer" || source.quote.toLowerCase().includes(text.slice(0, 32).toLowerCase()));
}

export function importQuestions(db: CivDatabase, examId: string, input: { requestId: string; questions: QuestionProposal[] }, agent = "agent") {
  if (!db.prepare("SELECT 1 FROM exam_sessions WHERE id = ?").get(examId)) throw new ExamError("Exam session was not found.", 404, "EXAM_NOT_FOUND");
  return idempotent(db, input.requestId, input, () => {
    const acceptedIds: { id: string; version: number; qcStatus: string }[] = [];
    for (const question of input.questions) {
      validateQuestionSource(db, question);
      const id = question.id ?? randomUUID();
      const previous = db.prepare("SELECT MAX(version) AS version FROM question_bank WHERE id = ?").get(id) as { version: number | null };
      const version = (previous.version ?? 0) + 1;
      db.prepare(`INSERT INTO question_bank (id, version, prompt_md, format, difficulty, estimated_seconds, rubric_json,
        reference_answer_md, generator, qc_status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`)
        .run(id, version, question.prompt, question.format, question.difficulty, question.estimatedSeconds,
          JSON.stringify({ elements: question.rubric, misconceptions: question.misconceptions }), question.referenceAnswer, agent, iso());
      for (const source of question.sources) {
        db.prepare(`INSERT INTO question_sources (id, question_id, question_version, artifact_id, concept_slug, source_quote, relationship)
          VALUES (?, ?, ?, ?, ?, ?, ?)`)
          .run(randomUUID(), id, version, source.artifactId, source.conceptSlug, source.quote, source.relationship);
      }
      acceptedIds.push({ id, version, qcStatus: "pending" });
    }
    db.prepare("INSERT INTO agent_runs (id, agent, task, input_refs_json, status, created_at) VALUES (?, ?, 'question_generation', ?, 'completed', ?)")
      .run(randomUUID(), agent, JSON.stringify([examId]), iso());
    audit(db, agent, "propose_questions", "exam", examId, "pending_qc", { count: acceptedIds.length });
    return { acceptedIds, rejected: [], reviewRequired: true };
  }, agent);
}

export function reviewQuestion(db: CivDatabase, id: string, input: { action: "approve" | "reject" | "request_revision"; version: number; reviewer: string; reason?: string }) {
  const question = db.prepare("SELECT qc_status FROM question_bank WHERE id = ? AND version = ?").get(id, input.version) as { qc_status: string } | undefined;
  if (!question) throw new ExamError("Question version was not found.", 404, "QUESTION_NOT_FOUND");
  if (question.qc_status !== "pending") throw new ExamError("Only pending question versions can be reviewed.", 409, "QUESTION_ALREADY_REVIEWED");
  const next = input.action === "approve" ? "approved" : "rejected";
  if (input.action !== "request_revision") db.prepare("UPDATE question_bank SET qc_status = ? WHERE id = ? AND version = ?").run(next, id, input.version);
  db.prepare("INSERT INTO agent_runs (id, agent, task, input_refs_json, prompt_version, status, created_at) VALUES (?, ?, 'question_qc', ?, ?, ?, ?)")
    .run(randomUUID(), input.reviewer, JSON.stringify([id, input.version]), input.reason ?? null, input.action, iso());
  audit(db, input.reviewer, `question_${input.action}`, "question", id, "ok", { version: input.version, reason: input.reason ?? null });
  return { id, version: input.version, qcStatus: input.action === "request_revision" ? "pending" : next };
}

function artifactContext(db: CivDatabase, targetDate: string) {
  const target = new Date(`${targetDate}T00:00:00.000Z`).getTime();
  const yesterday = new Date(target - DAY).toISOString().slice(0, 10);
  const notes = db.prepare(`SELECT id, body_md AS content, updated_at AS createdAt FROM notes
    WHERE deleted_at IS NULL AND substr(updated_at, 1, 10) = ? ORDER BY updated_at DESC`).all(yesterday);
  return { yesterday, notes };
}

export function getExamContext(db: CivDatabase, targetDate = new Date().toISOString().slice(0, 10), budgetMinutes: 15 | 30 | 60 = 60) {
  const { yesterday, notes } = artifactContext(db, targetDate);
  const learning = db.prepare(`SELECT id, title, kind, state, last_learned_at AS lastLearnedAt, next_review_at AS nextReviewAt
    FROM concepts ORDER BY CASE state WHEN 'shaky' THEN 0 WHEN 'seen' THEN 1 WHEN 'not_learned' THEN 2 ELSE 3 END,
    COALESCE(next_review_at, 9223372036854775807), title COLLATE NOCASE`).all();
  const due = db.prepare(`SELECT id, title, state, next_review_at AS nextReviewAt FROM concepts WHERE next_review_at IS NOT NULL AND next_review_at <= ?
    ORDER BY next_review_at, id`).all(Date.now());
  const reteach = db.prepare(`SELECT r.id, r.concept_slug AS conceptSlug, c.title, r.action, r.created_at AS createdAt
    FROM reteach_queue r JOIN concepts c ON c.id = r.concept_slug WHERE r.status = 'open' ORDER BY r.created_at`).all();
  const recentQuestions = db.prepare(`SELECT q.id, q.version, q.prompt_md AS prompt, q.qc_status AS qcStatus, q.created_at AS createdAt
    FROM question_bank q ORDER BY q.created_at DESC LIMIT 20`).all();
  const candidates = db.prepare(`SELECT id, concept_slug AS conceptSlug, bucket, score, confidence, rationale, created_at AS createdAt
    FROM concept_judgments WHERE supersedes_id IS NULL ORDER BY created_at DESC LIMIT 30`).all();
  return {
    target_date: targetDate,
    budget_minutes: budgetMinutes,
    yesterday: { date: yesterday, notes },
    due_reviews: due,
    weak_concepts: (learning as { state: string }[]).filter((item) => item.state === "shaky" || item.state === "seen"),
    concepts: learning,
    recent_misconceptions: candidates,
    reteach_queue: reteach,
    recent_questions: recentQuestions,
    policy: { version: 1, intervals_days: LADDER, solid_requires_independent_passes: 3, confidence_values: [25, 50, 75, 95] },
  };
}

function itemConcepts(db: CivDatabase, questionId: string, version: number) {
  return db.prepare(`SELECT DISTINCT qs.concept_slug AS conceptSlug, c.title, qs.relationship
    FROM question_sources qs JOIN concepts c ON c.id = qs.concept_slug
    WHERE qs.question_id = ? AND qs.question_version = ? ORDER BY qs.concept_slug`).all(questionId, version) as
    { conceptSlug: string; title: string; relationship: string }[];
}

function publicQuestion(db: CivDatabase, questionId: string, version: number) {
  const row = db.prepare(`SELECT id, version, prompt_md AS prompt, format, difficulty, estimated_seconds AS estimatedSeconds
    FROM question_bank WHERE id = ? AND version = ? AND qc_status = 'approved'`).get(questionId, version) as
    { id: string; version: number; prompt: string; format: string; difficulty: number; estimatedSeconds: number } | undefined;
  if (!row) throw new ExamError("Question is not available to students.", 404, "QUESTION_UNAVAILABLE");
  return row;
}

export function createExam(db: CivDatabase, input: ExamCreate) {
  return idempotent(db, input.requestId, input, () => {
    const targetDate = input.targetDate ?? new Date().toISOString().slice(0, 10);
    const budgetSeconds = input.budgetMinutes * 60;
    const id = randomUUID();
    const context = getExamContext(db, targetDate, input.budgetMinutes);
    const yesterdayNoteIds = new Set((context.yesterday.notes as { id: string }[]).map((note) => note.id));
    const pool = db.prepare(`SELECT q.id, q.version, q.estimated_seconds, q.created_at, q.format, q.difficulty,
      MIN(CASE WHEN c.state = 'shaky' THEN 0 WHEN c.next_review_at IS NOT NULL AND c.next_review_at <= ? THEN 1
        WHEN qs.artifact_id IN (${yesterdayNoteIds.size ? [...yesterdayNoteIds].map(() => "?").join(",") : "NULL"}) THEN 2
        WHEN c.state = 'solid' THEN 3 ELSE 4 END) AS pool_rank,
      MIN(c.next_review_at) AS earliest_due
      FROM question_bank q JOIN question_sources qs ON qs.question_id = q.id AND qs.question_version = q.version
      JOIN concepts c ON c.id = qs.concept_slug WHERE q.qc_status = 'approved'
      GROUP BY q.id, q.version ORDER BY pool_rank, CASE WHEN q.difficulty >= 3 THEN 0 ELSE 1 END, q.difficulty DESC,
      CASE q.format WHEN 'system_design' THEN 0 WHEN 'behavioral_leadership' THEN 1 WHEN 'behavioral_scope' THEN 2
        WHEN 'coding' THEN 3 WHEN 'debugging' THEN 4 ELSE 5 END, earliest_due IS NULL, earliest_due, q.created_at DESC, q.id`)
      .all(Date.now(), ...[...yesterdayNoteIds]) as
      { id: string; version: number; estimated_seconds: number; format: string; difficulty: number; pool_rank: number; earliest_due: number | null }[];
    const planned: { id: string; questionId: string; version: number; seconds: number; reason: string; format: string; difficulty: number; concepts: ReturnType<typeof itemConcepts> }[] = []; 
    let seconds = 0;
    let previousConcept: string | undefined;
    for (const row of pool) {
      const concepts = itemConcepts(db, row.id, row.version);
      if (!concepts.length || concepts[0].conceptSlug === previousConcept) continue;
      const allocation = Math.min(row.estimated_seconds, Math.max(30, budgetSeconds - seconds));
      if (seconds + allocation > budgetSeconds) continue;
      const reason = row.pool_rank === 0 ? "shaky concept" : row.pool_rank === 1 ? "due review" : row.pool_rank === 2 ? "yesterday's learning" : row.pool_rank === 3 ? "solid audit" : "older retrieval";
      planned.push({ id: randomUUID(), questionId: row.id, version: row.version, seconds: allocation, reason, format: row.format, difficulty: row.difficulty, concepts });
      seconds += allocation;
      previousConcept = concepts[0].conceptSlug;
      if (seconds >= budgetSeconds - 300) break;
    }
    const seniorCoverage = {
      mediumHardItems: planned.filter((item) => item.difficulty >= 3).length,
      systemDesignItems: planned.filter((item) => item.format === "system_design").length,
      leadershipScopeItems: planned.filter((item) => item.format === "behavioral_leadership" || item.format === "behavioral_scope").length,
    };
    db.prepare(`INSERT INTO exam_sessions (id, target_date, status, budget_seconds, plan_json, created_at)
      VALUES (?, ?, 'planned', ?, ?, ?)`).run(id, targetDate, budgetSeconds, JSON.stringify({
      budgetMinutes: input.budgetMinutes, itemCount: planned.length, selection: planned.map((item) => item.reason),
      targetLevel: "senior", difficultyPolicy: "prioritize Medium/Hard fluency (difficulty 3-5)", seniorCoverage,
    }), iso());
    for (const [index, item] of planned.entries()) {
      db.prepare(`INSERT INTO exam_items (id, session_id, question_id, question_version, position, allocated_seconds, selection_reason)
        VALUES (?, ?, ?, ?, ?, ?, ?)`)
        .run(item.id, id, item.questionId, item.version, index, item.seconds, item.reason);
      for (const concept of item.concepts) {
        db.prepare(`INSERT INTO exam_item_concepts (item_id, concept_slug, role, expected_skill) VALUES (?, ?, ?, ?)`)
          .run(item.id, concept.conceptSlug, "primary", concept.relationship === "transfer" ? "apply" : "explain");
      }
    }
    audit(db, "student", "create_exam", "exam", id, "ok", { budgetSeconds, items: planned.length });
    return { examId: id, targetDate, budgetMinutes: input.budgetMinutes, itemCount: planned.length, targetLevel: "senior", seniorCoverage,
      blueprint: { blocks: ["retrieval", "medium_hard_fluency", "system_design_depth", "leadership_scope_behavioral", "debrief"], itemIds: planned.map((item) => item.id) } };
  });
}

export function startExam(db: CivDatabase, id: string) {
  const session = db.prepare("SELECT status, started_at FROM exam_sessions WHERE id = ?").get(id) as { status: string; started_at: string | null } | undefined;
  if (!session) throw new ExamError("Exam session was not found.", 404, "EXAM_NOT_FOUND");
  if (session.status === "graded" || session.status === "abandoned") throw new ExamError("Exam session is closed.", 409, "EXAM_CLOSED");
  if (!session.started_at) db.prepare("UPDATE exam_sessions SET status = 'in_progress', started_at = ? WHERE id = ?").run(iso(), id);
  return getStudentExam(db, id);
}

export function getStudentExam(db: CivDatabase, id: string) {
  const session = db.prepare(`SELECT id, target_date AS targetDate, status, budget_seconds AS budgetSeconds,
    plan_json AS plan, started_at AS startedAt, submitted_at AS submittedAt FROM exam_sessions WHERE id = ?`).get(id) as
    { id: string; targetDate: string; status: string; budgetSeconds: number; plan: string; startedAt: string | null; submittedAt: string | null } | undefined;
  if (!session) throw new ExamError("Exam session was not found.", 404, "EXAM_NOT_FOUND");
  const items = db.prepare(`SELECT i.id AS itemId, i.position, i.allocated_seconds AS allocatedSeconds,
    i.selection_reason AS selectionReason, i.question_id AS questionId, i.question_version AS questionVersion
    FROM exam_items i WHERE i.session_id = ? ORDER BY i.position`).all(id) as
    { itemId: string; position: number; allocatedSeconds: number; selectionReason: string; questionId: string; questionVersion: number }[];
  return { ...session, plan: JSON.parse(session.plan) as unknown,
    deadline: session.startedAt ? new Date(Date.parse(session.startedAt) + session.budgetSeconds * 1000).toISOString() : null,
    items: items.map((item) => ({ ...item, question: publicQuestion(db, item.questionId, item.questionVersion), concepts: itemConcepts(db, item.questionId, item.questionVersion).map(({ conceptSlug, title }) => ({ conceptSlug, title })) })) };
}

export function getGradingContext(db: CivDatabase, id: string) {
  const session = db.prepare("SELECT id, status, budget_seconds AS budgetSeconds FROM exam_sessions WHERE id = ?").get(id) as { id: string; status: string; budgetSeconds: number } | undefined;
  if (!session) throw new ExamError("Exam session was not found.", 404, "EXAM_NOT_FOUND");
  return { session, items: db.prepare(`SELECT i.id AS itemId, i.question_id AS questionId, i.question_version AS questionVersion,
    q.prompt_md AS prompt, q.rubric_json AS rubric, q.reference_answer_md AS referenceAnswer,
    a.id AS answerId, a.content_md AS answer, at.id AS attemptId, at.self_confidence AS confidence
    FROM exam_items i JOIN question_bank q ON q.id = i.question_id AND q.version = i.question_version
    LEFT JOIN attempts at ON at.item_id = i.id LEFT JOIN answers a ON a.attempt_id = at.id
    WHERE i.session_id = ? ORDER BY i.position`).all(id).map((item) => {
      const row = item as { rubric: string; [key: string]: unknown };
      return { ...row, rubric: JSON.parse(row.rubric) as unknown, concepts: itemConcepts(db, String(row.questionId), Number(row.questionVersion)) };
    }) };
}

function timingIdentity(input: TimingEventInput) {
  return { eventId: input.eventId, itemId: input.itemId, eventType: input.eventType, eventAt: input.eventAt, metadata: input.metadata };
}

export function recordTimingEvent(db: CivDatabase, examId: string, input: TimingEventInput) {
  const stored = idempotent(db, input.requestId, input, () => {
    const session = db.prepare("SELECT 1 FROM exam_sessions WHERE id = ?").get(examId);
    if (!session) throw new ExamError("Exam session was not found.", 404, "EXAM_NOT_FOUND");
    let format: string | null = null;
    let difficulty: number | null = null;
    if (input.itemId) {
      const item = db.prepare(`SELECT q.format, q.difficulty FROM exam_items i
        JOIN question_bank q ON q.id = i.question_id AND q.version = i.question_version
        WHERE i.id = ? AND i.session_id = ?`).get(input.itemId, examId) as { format: string; difficulty: number } | undefined;
      if (!item) throw new ExamError("Timing event item was not found in this exam.", 404, "ITEM_NOT_FOUND");
      format = item.format;
      difficulty = item.difficulty;
      if (input.eventType === "coding_milestone" && !["coding", "debugging"].includes(format)) {
        throw new ExamError("Coding milestones can only be recorded for coding or debugging items.", 400, "INVALID_TIMING_EVENT");
      }
      if (input.eventType === "system_design_phase" && format !== "system_design") {
        throw new ExamError("System-design phases can only be recorded for system-design items.", 400, "INVALID_TIMING_EVENT");
      }
    }
    const eventHash = digest(timingIdentity(input));
    const legacyHash = digest(input);
    const existing = db.prepare("SELECT event_hash FROM exam_timing_events WHERE event_id = ?").get(input.eventId) as { event_hash: string } | undefined;
    if (existing) {
      if (existing.event_hash !== eventHash && existing.event_hash !== legacyHash) {
        throw new ExamError("Timing event ID was reused with a different payload.", 409, "TIMING_EVENT_CONFLICT");
      }
      return { eventId: input.eventId, replayed: true };
    }
    db.prepare(`INSERT INTO exam_timing_events
      (event_id, event_hash, session_id, item_id, event_type, event_at, format, difficulty, verdict, metadata_json)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(input.eventId, eventHash, examId, input.itemId, input.eventType, input.eventAt, format, difficulty,
        input.eventType === "verdict_recorded" ? String(input.metadata.verdict) : null, JSON.stringify(input.metadata));
    return { eventId: input.eventId, replayed: false };
  });
  return { eventId: stored.response.eventId, replayed: stored.replayed || stored.response.replayed };
}

function median(values: number[]) {
  if (!values.length) return null;
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

export function getExamTiming(db: CivDatabase, examId?: string) {
  if (examId && !db.prepare("SELECT 1 FROM exam_sessions WHERE id = ?").get(examId)) {
    throw new ExamError("Exam session was not found.", 404, "EXAM_NOT_FOUND");
  }
  const params = examId ? [examId] : [];
  const events = db.prepare(`SELECT event_id AS eventId, session_id AS sessionId, item_id AS itemId, event_type AS eventType,
    event_at AS eventAt, format, difficulty, verdict, metadata_json AS metadataJson
    FROM exam_timing_events ${examId ? "WHERE session_id = ?" : ""} ORDER BY event_at, event_id`).all(...params) as
    { eventId: string; sessionId: string; itemId: string | null; eventType: string; eventAt: string; format: string | null; difficulty: number | null; verdict: string | null; metadataJson: string }[];
  const itemRows = db.prepare(`SELECT i.id AS itemId, i.session_id AS sessionId, q.format, q.difficulty,
    latest.submitted_at AS attemptSubmittedAt, latest.self_confidence AS attemptConfidence, latest.hints_used AS attemptHintsUsed
    FROM exam_items i JOIN question_bank q ON q.id = i.question_id AND q.version = i.question_version
    LEFT JOIN attempts latest ON latest.item_id = i.id AND latest.attempt_no =
      (SELECT MAX(a.attempt_no) FROM attempts a WHERE a.item_id = i.id)
    ${examId ? "WHERE i.session_id = ?" : ""} ORDER BY i.session_id, i.position`).all(...params) as
    { itemId: string; sessionId: string; format: string; difficulty: number; attemptSubmittedAt: string | null; attemptConfidence: number | null; attemptHintsUsed: number | null }[];
  const eventsByItem = new Map<string, typeof events>();
  for (const event of events) {
    if (!event.itemId) continue;
    const list = eventsByItem.get(event.itemId) ?? [];
    list.push(event);
    eventsByItem.set(event.itemId, list);
  }
  const items = itemRows.map((item) => {
    const itemEvents = eventsByItem.get(item.itemId) ?? [];
    const at = (type: string) => itemEvents.find((event) => event.eventType === type)?.eventAt ?? null;
    const shownAt = at("item_shown");
    const firstInputAt = at("first_input");
    const approachStatedAt = at("approach_stated");
    const submittedAt = at("submitted") ?? item.attemptSubmittedAt;
    const timestampSeconds = (start: string | null, end: string | null) => start && end
      ? Math.max(0, (Date.parse(end) - Date.parse(start)) / 1000) : null;
    const metadataEvents = itemEvents.map((event) => ({ ...event, metadata: JSON.parse(event.metadataJson) as Record<string, unknown> }));
    return {
      ...item, shownAt, firstInputAt, approachStatedAt, submittedAt,
      hintCount: Math.max(itemEvents.filter((event) => event.eventType === "hint_used").length, item.attemptHintsUsed ?? 0),
      hintTimes: itemEvents.filter((event) => event.eventType === "hint_used").map((event) => event.eventAt),
      confidence: [...metadataEvents].reverse().find((event) => event.eventType === "confidence_selected")?.metadata.confidence ?? item.attemptConfidence,
      verdict: [...itemEvents].reverse().find((event) => event.eventType === "verdict_recorded")?.verdict ?? null,
      milestones: metadataEvents.filter((event) => event.eventType === "coding_milestone").map((event) => ({ milestone: event.metadata.milestone, at: event.eventAt })),
      systemDesignPhases: metadataEvents.filter((event) => event.eventType === "system_design_phase").map((event) => ({ phase: event.metadata.phase, action: event.metadata.action, at: event.eventAt })),
      durationsSeconds: {
        shownToFirstInput: timestampSeconds(shownAt, firstInputAt),
        shownToApproach: timestampSeconds(shownAt, approachStatedAt),
        firstInputToSubmit: timestampSeconds(firstInputAt, submittedAt),
        shownToSubmit: timestampSeconds(shownAt, submittedAt),
      },
    };
  });
  const sampledItems = items.filter((item) => item.shownAt);
  const grouped = new Map<string, typeof sampledItems>();
  for (const item of sampledItems) {
    const key = `${item.format} · difficulty ${item.difficulty}`;
    const group = grouped.get(key) ?? [];
    group.push(item);
    grouped.set(key, group);
  }
  const mediansByTypeDifficulty = [...grouped.entries()].map(([key, rows]) => ({
    key,
    format: rows[0].format,
    difficulty: rows[0].difficulty,
    sampleCount: rows.length,
    medians: {
      shownToFirstInputSeconds: median(rows.map((row) => row.durationsSeconds.shownToFirstInput).filter((value): value is number => value !== null)),
      shownToApproachSeconds: median(rows.map((row) => row.durationsSeconds.shownToApproach).filter((value): value is number => value !== null)),
      firstInputToSubmitSeconds: median(rows.map((row) => row.durationsSeconds.firstInputToSubmit).filter((value): value is number => value !== null)),
      shownToSubmitSeconds: median(rows.map((row) => row.durationsSeconds.shownToSubmit).filter((value): value is number => value !== null)),
      hintCount: median(rows.map((row) => row.hintCount)),
    },
  }));
  const sectionEvents = events.filter((event) => event.itemId === null && ["section_started", "section_completed"].includes(event.eventType));
  const activeSections = new Map<string, string>();
  const sectionDurationsSeconds: { section: string; startedAt: string; completedAt: string; durationSeconds: number }[] = [];
  for (const event of sectionEvents) {
    const metadata = JSON.parse(event.metadataJson) as { section?: string };
    if (!metadata.section) continue;
    if (event.eventType === "section_started") activeSections.set(metadata.section, event.eventAt);
    if (event.eventType === "section_completed") {
      const startedAt = activeSections.get(metadata.section);
      if (startedAt) {
        sectionDurationsSeconds.push({ section: metadata.section, startedAt, completedAt: event.eventAt,
          durationSeconds: Math.max(0, (Date.parse(event.eventAt) - Date.parse(startedAt)) / 1000) });
        activeSections.delete(metadata.section);
      }
    }
  }
  return {
    events: events.map(({ metadataJson, ...event }) => ({ ...event, metadata: JSON.parse(metadataJson) as unknown })),
    items,
    sectionEvents: sectionEvents.map(({ metadataJson, ...event }) => ({ ...event, metadata: JSON.parse(metadataJson) as unknown })),
    sectionDurationsSeconds,
    mediansByTypeDifficulty,
  }; 
}

function recordSubmittedTiming(db: CivDatabase, itemId: string, attemptId: string, submittedAt: string, input: AttemptInput) {
  const source = db.prepare(`SELECT i.session_id AS sessionId, q.format, q.difficulty FROM exam_items i
    JOIN question_bank q ON q.id = i.question_id AND q.version = i.question_version WHERE i.id = ?`).get(itemId) as
    { sessionId: string; format: string; difficulty: number } | undefined;
  if (!source || db.prepare("SELECT 1 FROM exam_timing_events WHERE item_id = ? AND event_type = 'submitted'").get(itemId)) return;
  const eventId = randomUUID();
  const metadata = { source: "server", attemptId, confidence: input.confidence, hintsUsed: input.hintsUsed };
  db.prepare(`INSERT INTO exam_timing_events
    (event_id, event_hash, session_id, item_id, event_type, event_at, format, difficulty, metadata_json)
    VALUES (?, ?, ?, ?, 'submitted', ?, ?, ?, ?)`)
    .run(eventId, digest(metadata), source.sessionId, itemId, submittedAt, source.format, source.difficulty, JSON.stringify(metadata));
}

export function submitAttempt(db: CivDatabase, examId: string, input: AttemptInput) {
  const replay = existingIdempotency(db, input.requestId, input);
  if (replay) return replay;
  const item = db.prepare(`SELECT i.id, s.status FROM exam_items i JOIN exam_sessions s ON s.id = i.session_id
    WHERE i.id = ? AND s.id = ?`).get(input.itemId, examId) as { id: string; status: string } | undefined;
  if (!item) throw new ExamError("Exam item was not found.", 404, "ITEM_NOT_FOUND");
  if (item.status === "graded" || item.status === "abandoned") throw new ExamError("Exam is closed.", 409, "EXAM_CLOSED");
  if (input.answer.trim() && input.confidence === null) throw new ExamError("Choose confidence before submitting a non-blank answer.", 400, "CONFIDENCE_REQUIRED");
  return idempotent(db, input.requestId, input, () => {
    const attemptId = randomUUID();
    const answerId = randomUUID();
    const createdAt = iso();
    const nextNo = (db.prepare("SELECT COALESCE(MAX(attempt_no), 0) + 1 AS n FROM attempts WHERE item_id = ?").get(input.itemId) as { n: number }).n;
    db.prepare(`INSERT INTO attempts (id, item_id, attempt_no, started_at, submitted_at, duration_seconds, hints_used,
      self_confidence, self_label, cue_level) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(attemptId, input.itemId, nextNo, createdAt, createdAt, input.durationSeconds ?? null, input.hintsUsed,
        input.confidence, input.selfLabel, input.cueLevel);
    db.prepare("INSERT INTO answers (id, attempt_id, content_md, answer_type, created_at) VALUES (?, ?, ?, ?, ?)")
      .run(answerId, attemptId, input.answer, input.answer.trim() ? "text" : "blank", createdAt);
    recordSubmittedTiming(db, input.itemId, attemptId, createdAt, input);
    db.prepare("UPDATE exam_sessions SET status = 'in_progress', started_at = COALESCE(started_at, ?) WHERE id = ?").run(createdAt, examId);
    audit(db, "student", "submit_answer", "exam_item", input.itemId, "ok", { attemptId, confidence: input.confidence, cueLevel: input.cueLevel });
    return { attemptId, answerId, receivedAt: createdAt, status: "submitted" };
  });
}

function profile(db: CivDatabase, slug: string) {
  db.prepare("INSERT INTO concept_profile (concept_slug) VALUES (?) ON CONFLICT(concept_slug) DO NOTHING").run(slug);
  return db.prepare(`SELECT review_step AS reviewStep, next_review_at AS nextReviewAt, last_passed_at AS lastPassedAt,
    last_tested_at AS lastTestedAt, independent_passes AS independentPasses, lapse_count AS lapseCount,
    variant_pass AS variantPass, version FROM concept_profile WHERE concept_slug = ?`).get(slug) as
    { reviewStep: number; nextReviewAt: string | null; lastPassedAt: string | null; lastTestedAt: string | null; independentPasses: number; lapseCount: number; variantPass: number; version: number };
}

function validateJudgment(db: CivDatabase, judgment: GradeInput["judgments"][number]) {
  const attempt = db.prepare(`SELECT a.id, a.item_id, a.self_confidence, a.hints_used AS hintsUsed, a.cue_level AS cueLevel,
    an.id AS answer_id, an.content_md
    FROM attempts a JOIN answers an ON an.attempt_id = a.id WHERE a.id = ?`).get(judgment.attemptId) as
    { id: string; item_id: string; self_confidence: number | null; hintsUsed: number; cueLevel: number; answer_id: string; content_md: string } | undefined;
  if (!attempt) throw new ExamError("Judgment refers to an unknown attempt.", 400, "UNKNOWN_ATTEMPT");
  if (!db.prepare("SELECT 1 FROM exam_item_concepts WHERE item_id = ? AND concept_slug = ?").get(attempt.item_id, judgment.conceptSlug)) {
    throw new ExamError("Judged concept is not attached to this exam item.", 400, "CONCEPT_NOT_IN_ITEM");
  }
  if (judgment.confidence !== attempt.self_confidence) throw new ExamError("Judgment confidence must match the confidence saved before feedback.", 400, "CONFIDENCE_MISMATCH");
  const assisted = attempt.hintsUsed > 0 || attempt.cueLevel > 0;
  const enforced = { ...judgment, independent: assisted ? false : judgment.independent };
  const prof = profile(db, enforced.conceptSlug);
  const previousPass = prof.independentPasses > 0;
  if (enforced.bucket === "knows" && (enforced.score < 3 || !enforced.independent)) throw new ExamError("Knows requires an independent score of at least 3.", 400, "INVALID_GRADE");
  if ((enforced.bucket === "doesnt_know" || enforced.bucket === "forgot" || enforced.bucket === "doesnt_understand") && enforced.score > 2) {
    throw new ExamError("A failing diagnostic bucket cannot have a score above 2.", 400, "INVALID_GRADE");
  }
  if (enforced.bucket === "forgot" && !previousPass) throw new ExamError("Forgot requires previous independent demonstrated success.", 400, "INVALID_GRADE");
  if (enforced.bucket === "doesnt_know" && previousPass) throw new ExamError("Previously demonstrated knowledge must be classified as forgot or doesnt_understand.", 400, "INVALID_GRADE");
  if (enforced.bucket === "doesnt_understand" && !enforced.evidence.some((item) => item.finding === "not_understood")) throw new ExamError("Doesnt-understand requires a misconception finding.", 400, "INVALID_GRADE");
  for (const evidence of enforced.evidence) {
    if (evidence.finding === "missed") {
      if (evidence.evidenceQuote !== null) throw new ExamError("A missed criterion must use a null evidence quote.", 400, "INVALID_EVIDENCE");
    } else if (!evidence.evidenceQuote || !attempt.content_md.includes(evidence.evidenceQuote)) {
      throw new ExamError("Evidence quotes must exactly match the stored answer. Use null only for a missed criterion.", 400, "INVALID_EVIDENCE");
    }
  }
  return { attempt, profile: prof, judgment: enforced };
}

function attemptQuestionKey(db: CivDatabase, attemptId: string) {
  const row = db.prepare(`SELECT i.question_id AS questionId, i.question_version AS questionVersion
    FROM attempts a JOIN exam_items i ON i.id = a.item_id WHERE a.id = ?`).get(attemptId) as
    { questionId: string; questionVersion: number } | undefined;
  return row ? `${row.questionId}:${row.questionVersion}` : null;
}

function independentPassQuestionKeys(db: CivDatabase, conceptSlug: string, exceptAttemptId: string) {
  const rows = db.prepare(`SELECT DISTINCT i.question_id AS questionId, i.question_version AS questionVersion
    FROM concept_judgments j
    JOIN attempts a ON a.id = j.attempt_id
    JOIN exam_items i ON i.id = a.item_id
    WHERE j.concept_slug = ? AND j.bucket = 'knows' AND j.independent = 1
      AND j.attempt_id <> ?
      AND NOT EXISTS (SELECT 1 FROM concept_judgments child WHERE child.supersedes_id = j.id)`).all(conceptSlug, exceptAttemptId) as
    { questionId: string; questionVersion: number }[];
  return new Set(rows.map((row) => `${row.questionId}:${row.questionVersion}`));
}

function applyJudgment(db: CivDatabase, judgment: GradeInput["judgments"][number], answerId: string, supersedesId: string | null = null) {
  const checked = validateJudgment(db, judgment);
  const enforced = checked.judgment;
  const before = checked.profile;
  const nowDate = new Date();
  const now = nowDate.toISOString();
  const passed = enforced.bucket === "knows" && enforced.independent && enforced.score >= 3;
  let passCount = before.independentPasses;
  let step = before.reviewStep;
  let lapses = before.lapseCount;
  let state: "seen" | "shaky" | "solid" = "shaky";
  let nextReviewAt: string | null = before.nextReviewAt;
  let lastPassedAt = before.lastPassedAt;
  let reason = enforced.rationale;
  if (supersedesId) {
    const history = db.prepare(`SELECT COUNT(DISTINCT CASE WHEN j.bucket = 'knows' AND j.independent = 1 THEN substr(j.created_at, 1, 10) END) AS passes,
      MAX(CASE WHEN j.bucket = 'knows' AND j.independent = 1 THEN j.created_at END) AS lastPassedAt,
      COALESCE(SUM(CASE WHEN j.bucket = 'forgot' THEN 1 ELSE 0 END), 0) AS lapses
      FROM concept_judgments j WHERE j.concept_slug = ? AND j.attempt_id <> ?
        AND NOT EXISTS (SELECT 1 FROM concept_judgments child WHERE child.supersedes_id = j.id)`)
      .get(enforced.conceptSlug, enforced.attemptId) as { passes: number; lastPassedAt: string | null; lapses: number };
    passCount = history.passes;
    step = Math.min(6, Math.max(0, passCount - 1));
    lapses = history.lapses;
    lastPassedAt = history.lastPassedAt;
  }
  const priorQuestionKeys = independentPassQuestionKeys(db, enforced.conceptSlug, enforced.attemptId);
  const currentQuestionKey = attemptQuestionKey(db, enforced.attemptId);
  const thisVariant = passed && currentQuestionKey !== null && priorQuestionKeys.size > 0 && !priorQuestionKeys.has(currentQuestionKey);
  const variant = priorQuestionKeys.size >= 2 || thisVariant;
  const isNewDay = lastPassedAt?.slice(0, 10) !== now.slice(0, 10);
  if (passed) {
    if (isNewDay) passCount += 1;
    if (lastPassedAt === null) step = 0;
    else if (enforced.confidence !== null && enforced.confidence > 50) step = Math.min(6, step + (isNewDay ? 1 : 0));
    const interval = LADDER[step];
    lastPassedAt = isNewDay ? now : lastPassedAt;
    nextReviewAt = iso(nowDate.getTime() + interval * DAY);
    state = passCount >= 3 && variant ? "solid" : "seen";
    reason = `Independent pass; review in ${interval} day${interval === 1 ? "" : "s"}.`;
  } else if (enforced.bucket === "doesnt_understand") {
    state = "shaky";
    nextReviewAt = null;
    step = 0;
    reason = "Misconception routed to reteach; no spaced interval until reteaching succeeds.";
  } else if (enforced.bucket === "doesnt_know") {
    state = "seen";
    nextReviewAt = iso(nowDate.getTime() + DAY);
    step = 0;
    reason = "New knowledge gap; learn first, then retrieve tomorrow.";
  } else {
    state = "shaky";
    nextReviewAt = iso(nowDate.getTime() + DAY);
    step = 0;
    lapses += 1;
    reason = "Previously demonstrated knowledge missed; review tomorrow.";
  }
  const id = randomUUID();
  db.prepare(`INSERT INTO concept_judgments (id, attempt_id, concept_slug, bucket, score, confidence, grader_confidence, rationale,
    grader, rubric_version, supersedes_id, independent, variant_pass, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(id, enforced.attemptId, enforced.conceptSlug, enforced.bucket, enforced.score, enforced.confidence, enforced.graderConfidence,
      enforced.rationale, enforced.grader, enforced.rubricVersion, supersedesId, Number(enforced.independent), Number(thisVariant), now);
  for (const evidence of enforced.evidence) {
    db.prepare(`INSERT INTO judgment_evidence (id, judgment_id, answer_id, finding, evidence_quote, expected_detail, explanation)
      VALUES (?, ?, ?, ?, ?, ?, ?)`)
      .run(randomUUID(), id, answerId, evidence.finding, evidence.evidenceQuote, evidence.expectedDetail, evidence.explanation);
  }
  db.prepare(`INSERT INTO concept_profile (concept_slug, review_step, next_review_at, last_passed_at, last_tested_at,
    independent_passes, lapse_count, variant_pass, version) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
    ON CONFLICT(concept_slug) DO UPDATE SET review_step = excluded.review_step, next_review_at = excluded.next_review_at,
    last_passed_at = excluded.last_passed_at, last_tested_at = excluded.last_tested_at,
    independent_passes = excluded.independent_passes, lapse_count = excluded.lapse_count,
    variant_pass = excluded.variant_pass, version = concept_profile.version + 1`)
    .run(enforced.conceptSlug, step, nextReviewAt, lastPassedAt, now, passCount, lapses, Number(variant));
  const legacyState = state;
  db.prepare("UPDATE concepts SET state = ?, next_review_at = ?, last_learned_at = ?, updated_at = ? WHERE id = ?")
    .run(legacyState, nextReviewAt ? Date.parse(nextReviewAt) : null, Date.parse(now), Date.now(), enforced.conceptSlug);
  if (enforced.bucket === "doesnt_understand") {
    db.prepare(`INSERT INTO reteach_queue (id, concept_slug, judgment_id, action, status, created_at)
      VALUES (?, ?, ?, ?, 'open', ?)`)
      .run(randomUUID(), enforced.conceptSlug, id, enforced.evidence.find((item) => item.finding === "not_understood")?.expectedDetail ?? "Reteach and retest", now);
  } else if (passed || supersedesId) {
    db.prepare("UPDATE reteach_queue SET status = 'completed', completed_at = ? WHERE concept_slug = ? AND status = 'open'")
      .run(now, enforced.conceptSlug);
  }
  const eventKey = `exam:${enforced.attemptId}:${enforced.conceptSlug}:${supersedesId ?? "original"}`;
  db.prepare(`INSERT OR IGNORE INTO learning_events (concept_id, event_type, detail, created_at, event_key)
    VALUES (?, ?, ?, ?, ?)`)
    .run(enforced.conceptSlug, passed ? "recall_pass" : "recall_fail", JSON.stringify({ bucket: enforced.bucket, score: enforced.score, confidence: enforced.confidence }), Date.parse(now), eventKey);
  db.prepare(`INSERT INTO schedule_decisions (id, concept_slug, judgment_id, previous_state_json, proposed_change_json, applied_change_json, reason, policy_version, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`)
    .run(randomUUID(), enforced.conceptSlug, id, JSON.stringify(before), JSON.stringify({ state, nextReviewAt, step, passCount }), JSON.stringify({ state, nextReviewAt, step, passCount, lapses }), reason, now);
  return { id, conceptSlug: enforced.conceptSlug, bucket: enforced.bucket, state, nextReviewAt, independentPasses: passCount, reteach: enforced.bucket === "doesnt_understand" };
}

function recordVerdictTiming(db: CivDatabase, attemptId: string, verdict: string, judgmentId: string) {
  const source = db.prepare(`SELECT i.id AS itemId, i.session_id AS sessionId, q.format, q.difficulty
    FROM attempts a JOIN exam_items i ON i.id = a.item_id
    JOIN question_bank q ON q.id = i.question_id AND q.version = i.question_version WHERE a.id = ?`).get(attemptId) as
    { itemId: string; sessionId: string; format: string; difficulty: number } | undefined;
  if (!source) return;
  const eventId = randomUUID();
  const eventAt = iso();
  const metadata = { verdict, judgmentId };
  db.prepare(`INSERT INTO exam_timing_events
    (event_id, event_hash, session_id, item_id, event_type, event_at, format, difficulty, verdict, metadata_json)
    VALUES (?, ?, ?, ?, 'verdict_recorded', ?, ?, ?, ?, ?)`)
    .run(eventId, digest(metadata), source.sessionId, source.itemId, eventAt, source.format, source.difficulty, verdict, JSON.stringify(metadata));
}

export function gradeExam(db: CivDatabase, examId: string, input: GradeInput, agent = "grader") {
  const replay = existingIdempotency(db, input.requestId, input);
  if (replay) return replay;
  const session = db.prepare("SELECT status FROM exam_sessions WHERE id = ?").get(examId) as { status: string } | undefined;
  if (!session) throw new ExamError("Exam session was not found.", 404, "EXAM_NOT_FOUND");
  if (session.status === "graded") throw new ExamError("Exam is already graded.", 409, "EXAM_GRADED");
  if (input.judgments.some((judgment) => !db.prepare(`SELECT 1 FROM attempts a JOIN exam_items i ON i.id = a.item_id
    WHERE a.id = ? AND i.session_id = ?`).get(judgment.attemptId, examId))) throw new ExamError("A judgment refers to another exam.", 400, "ATTEMPT_NOT_IN_EXAM");
  return idempotent(db, input.requestId, input, () => {
    const results = [];
    for (const judgment of input.judgments) {
      const answerId = (db.prepare("SELECT id FROM answers WHERE attempt_id = ?").get(judgment.attemptId) as { id: string }).id;
      const result = applyJudgment(db, judgment, answerId);
      recordVerdictTiming(db, judgment.attemptId, judgment.bucket, result.id);
      results.push(result);
    }
    const now = iso();
    const ungraded = (db.prepare(`SELECT COUNT(*) AS count FROM attempts a
      JOIN exam_items i ON i.id = a.item_id JOIN exam_item_concepts ec ON ec.item_id = i.id
      WHERE i.session_id = ? AND a.attempt_no = (SELECT MAX(latest.attempt_no) FROM attempts latest WHERE latest.item_id = i.id)
      AND NOT EXISTS (SELECT 1 FROM concept_judgments j WHERE j.attempt_id = a.id AND j.concept_slug = ec.concept_slug
        AND NOT EXISTS (SELECT 1 FROM concept_judgments child WHERE child.supersedes_id = j.id))`).get(examId) as { count: number }).count;
    const complete = ungraded === 0;
    db.prepare("UPDATE exam_sessions SET status = ?, submitted_at = COALESCE(submitted_at, ?), graded_at = ? WHERE id = ?")
      .run(complete ? "graded" : "submitted", now, complete ? now : null, examId);
    const needsReview = input.judgments.some((j) => j.graderConfidence < 0.8 || j.bucket === "doesnt_understand");
    db.prepare("INSERT INTO agent_runs (id, agent, task, input_refs_json, status, created_at) VALUES (?, ?, 'grading', ?, ?, ?)")
      .run(randomUUID(), agent, JSON.stringify([examId]), needsReview ? "needs_review" : "completed", now);
    audit(db, agent, "grade_exam", "exam", examId, "ok", { judgmentCount: results.length, needsReview });
    return { examId, gradedAt: complete ? now : null, status: complete ? "graded" : "submitted", pendingJudgments: ungraded, judgments: results, reviewRequired: needsReview };
  }, agent);
}

export function reviseJudgment(db: CivDatabase, judgmentId: string, input: { requestId: string; bucket: "knows" | "doesnt_know" | "forgot" | "doesnt_understand"; score: number; rationale: string; reason: string; confidence: 25 | 50 | 75 | 95 | null; evidence: GradeInput["judgments"][number]["evidence"] }, agent = "human") {
  const original = db.prepare(`SELECT j.*, e.id AS answer_id, e.content_md, i.session_id
    FROM concept_judgments j JOIN attempts a ON a.id = j.attempt_id JOIN answers e ON e.attempt_id = a.id
    JOIN exam_items i ON i.id = a.item_id WHERE j.id = ?`).get(judgmentId) as
    { id: string; attempt_id: string; concept_slug: string; grader: string; rubric_version: number; independent: number; variant_pass: number; answer_id: string; content_md: string; session_id: string } | undefined;
  if (!original) throw new ExamError("Judgment was not found.", 404, "JUDGMENT_NOT_FOUND");
  return idempotent(db, input.requestId, input, () => {
    const revised = { attemptId: original.attempt_id, conceptSlug: original.concept_slug, bucket: input.bucket, score: input.score,
      confidence: input.confidence, graderConfidence: 1, rationale: `${input.rationale}\nAppeal: ${input.reason}`, grader: agent,
      rubricVersion: original.rubric_version, independent: Boolean(original.independent), variantPass: Boolean(original.variant_pass), evidence: input.evidence } as const;
    const newJudgment = applyJudgment(db, revised as GradeInput["judgments"][number], original.answer_id, judgmentId);
    recordVerdictTiming(db, original.attempt_id, input.bucket, newJudgment.id);
    db.prepare("UPDATE concept_judgments SET supersedes_id = ? WHERE id = ?").run(judgmentId, newJudgment.id);
    db.prepare("INSERT INTO agent_runs (id, agent, task, input_refs_json, status, created_at) VALUES (?, ?, 'judgment_appeal', ?, 'completed', ?)")
      .run(randomUUID(), agent, JSON.stringify([judgmentId, newJudgment.id]), iso());
    audit(db, agent, "revise_judgment", "judgment", judgmentId, "superseded", { revisedId: newJudgment.id, reason: input.reason });
    return { status: "superseded", originalJudgmentId: judgmentId, judgment: newJudgment };
  }, agent);
}

export function getExamReport(db: CivDatabase, examId: string) {
  const exam = db.prepare("SELECT id, target_date AS targetDate, status, budget_seconds AS budgetSeconds, submitted_at AS submittedAt FROM exam_sessions WHERE id = ?").get(examId);
  if (!exam) throw new ExamError("Exam session was not found.", 404, "EXAM_NOT_FOUND");
  const judgments: { id: string; conceptSlug: string; title: string; bucket: "knows" | "doesnt_know" | "forgot" | "doesnt_understand"; score: number; confidence: number | null; rationale: string; createdAt: string; supersedesId: string | null; isSuperseded: number; evidence: unknown }[] =
    (db.prepare(`SELECT j.id, j.concept_slug AS conceptSlug, c.title, j.bucket, j.score, j.confidence,
      j.rationale, j.created_at AS createdAt, j.supersedes_id AS supersedesId,
      EXISTS(SELECT 1 FROM concept_judgments child WHERE child.supersedes_id = j.id) AS isSuperseded,
      (SELECT json_group_array(json_object('finding', e.finding, 'evidenceQuote', e.evidence_quote, 'expectedDetail', e.expected_detail, 'explanation', e.explanation))
        FROM judgment_evidence e WHERE e.judgment_id = j.id) AS evidence
      FROM concept_judgments j JOIN concepts c ON c.id = j.concept_slug JOIN attempts a ON a.id = j.attempt_id JOIN exam_items i ON i.id = a.item_id
      WHERE i.session_id = ? ORDER BY j.created_at`).all(examId) as { id: string; conceptSlug: string; title: string; bucket: "knows" | "doesnt_know" | "forgot" | "doesnt_understand"; score: number; confidence: number | null; rationale: string; createdAt: string; supersedesId: string | null; isSuperseded: number; evidence: string }[])
      .map((row) => ({ ...row, evidence: JSON.parse(row.evidence) as unknown }));
  const counts = { knows: 0, doesnt_know: 0, forgot: 0, doesnt_understand: 0 };
  for (const row of judgments) if (!row.isSuperseded) counts[row.bucket] += 1;
  const reteach = db.prepare(`SELECT r.id, r.concept_slug AS conceptSlug, c.title, r.action, r.created_at AS createdAt
    FROM reteach_queue r JOIN concepts c ON c.id = r.concept_slug WHERE r.status = 'open' ORDER BY r.created_at`).all();
  const nextActions = [
    ...judgments.filter((j) => j.bucket === "doesnt_understand").slice(0, 1).map((j) => `Reteach ${j.title}: ${j.rationale}`),
    ...judgments.filter((j) => j.bucket === "forgot").slice(0, 1).map((j) => `Retrieve ${j.title} again tomorrow without notes.`),
    ...judgments.filter((j) => j.bucket === "doesnt_know").slice(0, 1).map((j) => `Study one worked example for ${j.title}, then explain it tomorrow.`),
  ].slice(0, 3);
  while (nextActions.length < 3) nextActions.push(["Review the weakest concept with a fresh example.", "Capture one unresolved question in today's note.", "Try one unfamiliar application before the next review."][nextActions.length]);
  return { exam, counts, judgments, reteachQueue: reteach, nextActions, timing: getExamTiming(db, examId) };
}

export function finalizeExam(db: CivDatabase, examId: string) {
  const session = db.prepare("SELECT id, status FROM exam_sessions WHERE id = ?").get(examId) as { id: string; status: string } | undefined;
  if (!session) throw new ExamError("Exam session was not found.", 404, "EXAM_NOT_FOUND");
  const pendingJudgments = (db.prepare(`SELECT COUNT(*) AS count FROM attempts a
    JOIN exam_items i ON i.id = a.item_id JOIN exam_item_concepts ec ON ec.item_id = i.id
    WHERE i.session_id = ? AND a.attempt_no = (SELECT MAX(latest.attempt_no) FROM attempts latest WHERE latest.item_id = i.id)
    AND NOT EXISTS (SELECT 1 FROM concept_judgments j WHERE j.attempt_id = a.id AND j.concept_slug = ec.concept_slug
      AND NOT EXISTS (SELECT 1 FROM concept_judgments child WHERE child.supersedes_id = j.id))`).get(examId) as { count: number }).count;
  if (pendingJudgments === 0 && session.status !== "graded") {
    const now = iso();
    db.prepare("UPDATE exam_sessions SET status = 'graded', submitted_at = COALESCE(submitted_at, ?), graded_at = ? WHERE id = ?").run(now, now, examId);
  }
  return { ...getExamReport(db, examId), pendingJudgments, finalized: pendingJudgments === 0 };
}

export function listExamProgress(db: CivDatabase) {
  const ledger = db.prepare(`SELECT c.id AS conceptSlug, c.title, c.state, cp.review_step AS reviewStep,
    cp.next_review_at AS nextReviewAt, cp.last_passed_at AS lastPassedAt, cp.independent_passes AS independentPasses,
    cp.lapse_count AS lapseCount, cp.variant_pass AS variantPass,
    (SELECT j.bucket FROM concept_judgments j WHERE j.concept_slug = c.id ORDER BY j.created_at DESC LIMIT 1) AS latestBucket,
    (SELECT j.rationale FROM concept_judgments j WHERE j.concept_slug = c.id ORDER BY j.created_at DESC LIMIT 1) AS latestEvidence
    FROM concepts c LEFT JOIN concept_profile cp ON cp.concept_slug = c.id ORDER BY c.title COLLATE NOCASE`).all();
  const reteach = db.prepare("SELECT * FROM reteach_queue WHERE status = 'open' ORDER BY created_at").all();
  const stats = db.prepare(`SELECT COUNT(*) AS exams FROM exam_sessions WHERE status = 'graded'`).get();
  return { concepts: ledger, reteachQueue: reteach, completedExams: (stats as { exams: number }).exams };
}

export function exportExams(db: CivDatabase) {
  const tables = ["artifacts", "question_bank", "question_sources", "exam_sessions", "exam_items", "exam_item_concepts", "exam_timing_events", "attempts", "answers", "concept_judgments", "judgment_evidence", "concept_profile", "schedule_decisions", "agent_runs", "idempotency_keys", "concept_candidates", "reteach_queue", "audit_log"] as const;
  return Object.fromEntries(tables.map((table) => [table, db.prepare(`SELECT * FROM ${table}`).all()]));
}

export function createSqliteBackup(db: CivDatabase, filename = `civ-exam-${new Date().toISOString().replace(/[:.]/g, "-")}.db`) {
  const directory = resolve(process.env.CIV_BACKUP_DIR ?? "data/backups");
  mkdirSync(directory, { recursive: true });
  const destination = resolve(directory, filename);
  if (dirname(destination) !== directory) throw new ExamError("Backup filename is invalid.", 400, "INVALID_BACKUP_NAME");
  db.exec(`VACUUM INTO '${destination.replaceAll("'", "''")}'`);
  return { backupName: filename, createdAt: iso(), bytes: statSync(destination).size };
}

export function getReteachQueue(db: CivDatabase) {
  return db.prepare(`SELECT r.id, r.concept_slug AS conceptSlug, c.title, r.judgment_id AS judgmentId, r.action,
    r.status, r.created_at AS createdAt FROM reteach_queue r JOIN concepts c ON c.id = r.concept_slug
    WHERE r.status = 'open' ORDER BY r.created_at`).all();
}
