import Database from "better-sqlite3";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { randomUUID } from "node:crypto";

export const SCHEMA_VERSION = 5;

export type CivDatabase = Database.Database;

let database: CivDatabase | undefined;
let openedPath: string | undefined;

export function databasePath(): string {
  return resolve(process.env.CIV_DB_PATH ?? "data/progress.db");
}

function migrate(db: CivDatabase) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS progress_entries (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS notes (
      id TEXT PRIMARY KEY,
      body_md TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      deleted_at TEXT
    );
    CREATE INDEX IF NOT EXISTS notes_updated_at ON notes(updated_at DESC, id);
    CREATE TABLE IF NOT EXISTS concepts (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      kind TEXT NOT NULL CHECK (kind IN ('problem', 'system-design', 'concept')),
      state TEXT NOT NULL CHECK (state IN ('not_learned', 'seen', 'shaky', 'solid')),
      last_learned_at INTEGER,
      next_review_at INTEGER,
      updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS learning_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      concept_id TEXT REFERENCES concepts(id),
      event_type TEXT NOT NULL CHECK (event_type IN ('marked_done', 'recall_pass', 'recall_fail', 'studied', 'note')),
      detail TEXT,
      created_at INTEGER NOT NULL,
      event_key TEXT
    );
    CREATE INDEX IF NOT EXISTS learning_events_concept_created
      ON learning_events(concept_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS concepts_review_due
      ON concepts(next_review_at, id);
  `);

  const columns = db.prepare("PRAGMA table_info(learning_events)").all() as { name: string; notnull: number }[];
  if (!columns.some((column) => column.name === "event_key")) {
    db.exec("ALTER TABLE learning_events ADD COLUMN event_key TEXT");
  }
  if (columns.find((column) => column.name === "concept_id")?.notnull) {
    db.exec(`
      CREATE TABLE learning_events_v3 (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        concept_id TEXT REFERENCES concepts(id),
        event_type TEXT NOT NULL CHECK (event_type IN ('marked_done', 'recall_pass', 'recall_fail', 'studied', 'note')),
        detail TEXT,
        created_at INTEGER NOT NULL,
        event_key TEXT
      );
      INSERT INTO learning_events_v3 (id, concept_id, event_type, detail, created_at, event_key)
        SELECT id, concept_id, event_type, detail, created_at, event_key FROM learning_events;
      DROP TABLE learning_events;
      ALTER TABLE learning_events_v3 RENAME TO learning_events;
    `);
    db.exec("CREATE INDEX IF NOT EXISTS learning_events_concept_created ON learning_events(concept_id, created_at DESC)");
  }
  let databaseId = (db.prepare("SELECT value FROM meta WHERE key = 'database_id'").get() as { value: string } | undefined)?.value;
  if (!databaseId) {
    databaseId = randomUUID();
    db.prepare("INSERT INTO meta (key, value) VALUES ('database_id', ?)").run(databaseId);
  }
  db.prepare("UPDATE learning_events SET event_key = ? || ':' || id WHERE event_key IS NULL").run(databaseId);
  db.exec("CREATE UNIQUE INDEX IF NOT EXISTS learning_events_event_key ON learning_events(event_key)");

  db.transaction(() => db.exec(`
    CREATE TABLE IF NOT EXISTS artifacts (
      id TEXT PRIMARY KEY,
      type TEXT NOT NULL CHECK (type IN ('note', 'question', 'answer', 'conversation', 'reference')),
      content_md TEXT NOT NULL,
      source_ref TEXT,
      content_hash TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS artifacts_created ON artifacts(created_at DESC);
    CREATE TABLE IF NOT EXISTS question_bank (
      id TEXT NOT NULL,
      version INTEGER NOT NULL CHECK (version > 0),
      prompt_md TEXT NOT NULL,
      format TEXT NOT NULL CHECK (format IN ('free_recall', 'cued_short_answer', 'application', 'recognition', 'coding', 'system_design', 'debugging', 'behavioral_leadership', 'behavioral_scope')),
      difficulty INTEGER NOT NULL CHECK (difficulty BETWEEN 1 AND 5),
      estimated_seconds INTEGER NOT NULL CHECK (estimated_seconds BETWEEN 30 AND 3600),
      rubric_json TEXT NOT NULL CHECK (json_valid(rubric_json)),
      reference_answer_md TEXT NOT NULL,
      generator TEXT NOT NULL,
      qc_status TEXT NOT NULL CHECK (qc_status IN ('pending', 'approved', 'rejected')),
      created_at TEXT NOT NULL,
      PRIMARY KEY (id, version)
    );
    CREATE INDEX IF NOT EXISTS question_bank_qc ON question_bank(qc_status, created_at DESC);
    CREATE TABLE IF NOT EXISTS question_sources (
      id TEXT PRIMARY KEY,
      question_id TEXT NOT NULL,
      question_version INTEGER NOT NULL,
      artifact_id TEXT NOT NULL REFERENCES artifacts(id),
      concept_slug TEXT NOT NULL REFERENCES concepts(id),
      source_quote TEXT NOT NULL,
      relationship TEXT NOT NULL CHECK (relationship IN ('grounded', 'transfer', 'prerequisite')),
      FOREIGN KEY (question_id, question_version) REFERENCES question_bank(id, version)
    );
    CREATE INDEX IF NOT EXISTS question_sources_concept ON question_sources(concept_slug);
    CREATE TABLE IF NOT EXISTS exam_sessions (
      id TEXT PRIMARY KEY,
      target_date TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('planned', 'in_progress', 'submitted', 'graded', 'abandoned')),
      budget_seconds INTEGER NOT NULL CHECK (budget_seconds IN (900, 1800, 3600)),
      plan_json TEXT NOT NULL CHECK (json_valid(plan_json)),
      started_at TEXT,
      submitted_at TEXT,
      graded_at TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS exam_sessions_target ON exam_sessions(target_date DESC, created_at DESC);
    CREATE TABLE IF NOT EXISTS exam_items (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL REFERENCES exam_sessions(id) ON DELETE CASCADE,
      question_id TEXT NOT NULL,
      question_version INTEGER NOT NULL,
      position INTEGER NOT NULL,
      allocated_seconds INTEGER NOT NULL,
      selection_reason TEXT NOT NULL,
      UNIQUE(session_id, position),
      FOREIGN KEY (question_id, question_version) REFERENCES question_bank(id, version)
    );
    CREATE INDEX IF NOT EXISTS exam_items_session ON exam_items(session_id, position);
    CREATE TABLE IF NOT EXISTS exam_item_concepts (
      item_id TEXT NOT NULL REFERENCES exam_items(id) ON DELETE CASCADE,
      concept_slug TEXT NOT NULL REFERENCES concepts(id),
      role TEXT NOT NULL,
      expected_skill TEXT NOT NULL,
      PRIMARY KEY (item_id, concept_slug)
    );
    CREATE TABLE IF NOT EXISTS attempts (
      id TEXT PRIMARY KEY,
      item_id TEXT NOT NULL REFERENCES exam_items(id) ON DELETE CASCADE,
      attempt_no INTEGER NOT NULL,
      started_at TEXT NOT NULL,
      submitted_at TEXT,
      duration_seconds INTEGER,
      hints_used INTEGER NOT NULL DEFAULT 0 CHECK (hints_used >= 0),
      self_confidence INTEGER CHECK (self_confidence IN (25, 50, 75, 95)),
      self_label TEXT CHECK (self_label IN ('knows', 'shaky', 'forgot', 'doesnt_understand')),
      cue_level INTEGER NOT NULL DEFAULT 0 CHECK (cue_level BETWEEN 0 AND 4),
      UNIQUE(item_id, attempt_no)
    );
    CREATE TABLE IF NOT EXISTS exam_timing_events (
      event_id TEXT PRIMARY KEY,
      event_hash TEXT NOT NULL,
      session_id TEXT NOT NULL REFERENCES exam_sessions(id) ON DELETE CASCADE,
      item_id TEXT REFERENCES exam_items(id) ON DELETE CASCADE,
      event_type TEXT NOT NULL CHECK (event_type IN (
        'item_shown', 'first_input', 'approach_stated', 'hint_used', 'confidence_selected', 'submitted',
        'section_started', 'section_completed', 'coding_milestone', 'system_design_phase', 'verdict_recorded'
      )),
      event_at TEXT NOT NULL,
      format TEXT,
      difficulty INTEGER CHECK (difficulty BETWEEN 1 AND 5),
      verdict TEXT CHECK (verdict IN ('knows', 'doesnt_know', 'forgot', 'doesnt_understand')),
      metadata_json TEXT NOT NULL CHECK (json_valid(metadata_json))
    );
    CREATE INDEX IF NOT EXISTS exam_timing_session_event ON exam_timing_events(session_id, event_at, event_type);
    CREATE INDEX IF NOT EXISTS exam_timing_item_event ON exam_timing_events(item_id, event_at, event_type);
    CREATE TABLE IF NOT EXISTS answers (
      id TEXT PRIMARY KEY,
      attempt_id TEXT NOT NULL REFERENCES attempts(id) ON DELETE CASCADE,
      content_md TEXT NOT NULL,
      answer_type TEXT NOT NULL CHECK (answer_type IN ('text', 'blank', 'code', 'offline')),
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS concept_judgments (
      id TEXT PRIMARY KEY,
      attempt_id TEXT NOT NULL REFERENCES attempts(id),
      concept_slug TEXT NOT NULL REFERENCES concepts(id),
      bucket TEXT NOT NULL CHECK (bucket IN ('knows', 'doesnt_know', 'forgot', 'doesnt_understand')),
      score INTEGER NOT NULL CHECK (score BETWEEN 0 AND 4),
      confidence INTEGER CHECK (confidence IN (25, 50, 75, 95) OR confidence IS NULL),
      grader_confidence REAL CHECK (grader_confidence BETWEEN 0 AND 1),
      rationale TEXT NOT NULL,
      grader TEXT NOT NULL,
      rubric_version INTEGER NOT NULL,
      supersedes_id TEXT REFERENCES concept_judgments(id),
      independent INTEGER NOT NULL CHECK (independent IN (0, 1)),
      variant_pass INTEGER NOT NULL DEFAULT 0 CHECK (variant_pass IN (0, 1)),
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS judgments_concept ON concept_judgments(concept_slug, created_at DESC);
    CREATE TABLE IF NOT EXISTS judgment_evidence (
      id TEXT PRIMARY KEY,
      judgment_id TEXT NOT NULL REFERENCES concept_judgments(id) ON DELETE CASCADE,
      answer_id TEXT REFERENCES answers(id),
      finding TEXT NOT NULL CHECK (finding IN ('correct', 'subtle', 'missed', 'not_understood')),
      evidence_quote TEXT,
      expected_detail TEXT NOT NULL,
      explanation TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS concept_profile (
      concept_slug TEXT PRIMARY KEY REFERENCES concepts(id),
      review_step INTEGER NOT NULL DEFAULT 0 CHECK (review_step BETWEEN 0 AND 6),
      next_review_at TEXT,
      last_passed_at TEXT,
      last_tested_at TEXT,
      independent_passes INTEGER NOT NULL DEFAULT 0 CHECK (independent_passes >= 0),
      lapse_count INTEGER NOT NULL DEFAULT 0 CHECK (lapse_count >= 0),
      variant_pass INTEGER NOT NULL DEFAULT 0 CHECK (variant_pass IN (0, 1)),
      version INTEGER NOT NULL DEFAULT 1
    );
    CREATE TABLE IF NOT EXISTS schedule_decisions (
      id TEXT PRIMARY KEY,
      concept_slug TEXT NOT NULL REFERENCES concepts(id),
      judgment_id TEXT NOT NULL REFERENCES concept_judgments(id),
      previous_state_json TEXT NOT NULL CHECK (json_valid(previous_state_json)),
      proposed_change_json TEXT NOT NULL CHECK (json_valid(proposed_change_json)),
      applied_change_json TEXT NOT NULL CHECK (json_valid(applied_change_json)),
      reason TEXT NOT NULL,
      policy_version INTEGER NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS agent_runs (
      id TEXT PRIMARY KEY,
      agent TEXT NOT NULL,
      model TEXT,
      task TEXT NOT NULL,
      input_refs_json TEXT NOT NULL CHECK (json_valid(input_refs_json)),
      prompt_version TEXT,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS idempotency_keys (
      key TEXT PRIMARY KEY,
      request_hash TEXT NOT NULL,
      response_json TEXT NOT NULL CHECK (json_valid(response_json)),
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS concept_candidates (
      id TEXT PRIMARY KEY,
      artifact_id TEXT NOT NULL REFERENCES artifacts(id),
      proposed_slug TEXT NOT NULL,
      proposed_title TEXT NOT NULL,
      evidence_quote TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'merged', 'rejected')),
      concept_slug TEXT REFERENCES concepts(id),
      merged_into TEXT REFERENCES concepts(id),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS concept_candidates_status ON concept_candidates(status, created_at DESC);
    CREATE TABLE IF NOT EXISTS reteach_queue (
      id TEXT PRIMARY KEY,
      concept_slug TEXT NOT NULL REFERENCES concepts(id),
      judgment_id TEXT NOT NULL REFERENCES concept_judgments(id),
      action TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('open', 'completed', 'deferred')),
      created_at TEXT NOT NULL,
      completed_at TEXT
    );
    CREATE INDEX IF NOT EXISTS reteach_open ON reteach_queue(status, created_at DESC);
    CREATE TABLE IF NOT EXISTS audit_log (
      id TEXT PRIMARY KEY,
      agent TEXT NOT NULL,
      action TEXT NOT NULL,
      resource_type TEXT NOT NULL,
      resource_id TEXT,
      result TEXT NOT NULL,
      detail_json TEXT NOT NULL CHECK (json_valid(detail_json)),
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS audit_created ON audit_log(created_at DESC);
  `))();

  const current = db.prepare("SELECT value FROM meta WHERE key = 'schema_version'").get() as
    | { value: string }
    | undefined;
  const version = Number(current?.value ?? 0);
  if (version > SCHEMA_VERSION) throw new Error(`Database schema ${version} is newer than this application`);
  if (version < 5) {
    db.pragma("foreign_keys = OFF");
    try {
      db.transaction(() => db.exec(`
        CREATE TABLE question_bank_v5 (
          id TEXT NOT NULL,
          version INTEGER NOT NULL CHECK (version > 0),
          prompt_md TEXT NOT NULL,
          format TEXT NOT NULL CHECK (format IN ('free_recall', 'cued_short_answer', 'application', 'recognition', 'coding', 'system_design', 'debugging', 'behavioral_leadership', 'behavioral_scope')),
          difficulty INTEGER NOT NULL CHECK (difficulty BETWEEN 1 AND 5),
          estimated_seconds INTEGER NOT NULL CHECK (estimated_seconds BETWEEN 30 AND 3600),
          rubric_json TEXT NOT NULL CHECK (json_valid(rubric_json)),
          reference_answer_md TEXT NOT NULL,
          generator TEXT NOT NULL,
          qc_status TEXT NOT NULL CHECK (qc_status IN ('pending', 'approved', 'rejected')),
          created_at TEXT NOT NULL,
          PRIMARY KEY (id, version)
        );
        INSERT INTO question_bank_v5 SELECT * FROM question_bank;
        DROP TABLE question_bank;
        ALTER TABLE question_bank_v5 RENAME TO question_bank;
        CREATE INDEX question_bank_qc ON question_bank(qc_status, created_at DESC);
      `))();
    } finally {
      db.pragma("foreign_keys = ON");
    }
  }
  db.prepare("INSERT INTO meta (key, value) VALUES ('schema_version', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(String(SCHEMA_VERSION));
}

export function getDatabase(): CivDatabase {
  const path = databasePath();
  if (database && openedPath === path) return database;
  closeDatabase();
  mkdirSync(dirname(path), { recursive: true });
  database = new Database(path);
  database.pragma("journal_mode = WAL");
  database.pragma("foreign_keys = ON");
  migrate(database);
  openedPath = path;
  return database;
}

export function closeDatabase() {
  database?.close();
  database = undefined;
  openedPath = undefined;
}
