/* eslint-disable @typescript-eslint/no-require-imports -- Repository tests use a temporary native SQLite database. */
const { test, beforeEach, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const ts = require("typescript");
const Database = require("better-sqlite3");
require.extensions[".ts"] = (module, filename) => {
  const source = fs.readFileSync(filename, "utf8");
  module._compile(ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
  }).outputText, filename);
};

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "civ-ledger-test-"));
process.env.CIV_DB_PATH = path.join(tempDir, "ledger.db");
const { getDatabase, closeDatabase } = require("./db.ts");
const { seedConcepts, listLearning, recordLearningEvent, restoreLearning, saveNote, listNotes, recordVisit, getLastVisitAt } = require("./repository.ts");

beforeEach(() => {
  closeDatabase();
  for (const suffix of ["", "-wal", "-shm"]) {
    try { fs.unlinkSync(`${process.env.CIV_DB_PATH}${suffix}`); } catch { /* no prior test DB */ }
  }
});
after(() => {
  closeDatabase();
  fs.rmSync(tempDir, { recursive: true, force: true });
});

const concepts = [
  { slug: "two-sum", title: "Two Sum", kind: "problem" },
  { slug: "valid-parentheses", title: "Valid Parentheses", kind: "problem" },
  { slug: "move-zeroes", title: "Move Zeroes", kind: "problem" },
];

test("schema version 1 migrates event keys once and preserves existing events", () => {
  const legacy = new Database(process.env.CIV_DB_PATH);
  legacy.exec(`
    CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE concepts (
      id TEXT PRIMARY KEY, title TEXT NOT NULL, kind TEXT NOT NULL, state TEXT NOT NULL,
      last_learned_at INTEGER, next_review_at INTEGER, updated_at INTEGER NOT NULL
    );
    CREATE TABLE learning_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT, concept_id TEXT NOT NULL, event_type TEXT NOT NULL,
      detail TEXT, created_at INTEGER NOT NULL
    );
    INSERT INTO meta (key, value) VALUES ('schema_version', '1');
    INSERT INTO concepts (id, title, kind, state, updated_at) VALUES ('two-sum', 'Two Sum', 'problem', 'seen', 10);
    INSERT INTO learning_events (concept_id, event_type, detail, created_at)
      VALUES ('two-sum', 'marked_done', NULL, 10);
  `);
  legacy.close();

  const db = getDatabase();
  const version = db.prepare("SELECT value FROM meta WHERE key = 'schema_version'").get().value;
  const original = db.prepare("SELECT event_key FROM learning_events WHERE id = 1").get().event_key;
  assert.equal(version, "5");
  assert.equal(db.prepare("PRAGMA table_info(learning_events)").all().find((column) => column.name === "concept_id").notnull, 0);
  assert.match(original, /:1$/);
  closeDatabase();
  const reopened = getDatabase();
  assert.equal(reopened.prepare("SELECT COUNT(*) AS count FROM learning_events").get().count, 1);
  assert.equal(reopened.prepare("SELECT event_key FROM learning_events WHERE id = 1").get().event_key, original);
});

test("seed is idempotent and imports done timestamps as seen, not solid", () => {
  const db = getDatabase();
  const doneAt = 1_700_000_000_000;
  const input = { concepts, done: { "two-sum": doneAt } };
  seedConcepts(db, input, 99);
  seedConcepts(db, input, 100);
  const learning = listLearning(db, doneAt + 1);
  const twoSum = learning.concepts.find((concept) => concept.id === "two-sum");
  assert.equal(twoSum.state, "seen");
  assert.equal(twoSum.lastLearnedAt, doneAt);
  assert.equal(twoSum.nextReviewAt, doneAt + 86_400_000);
  assert.deepEqual(learning.counts, { not_learned: 2, seen: 1, shaky: 0, solid: 0 });
  assert.equal(db.prepare("SELECT COUNT(*) AS count FROM learning_events WHERE concept_id = 'two-sum'").get().count, 1);
});

test("a newer done-map date advances seen data without resetting stronger mastery", () => {
  const db = getDatabase();
  seedConcepts(db, { concepts, done: { "two-sum": 100 } }, 1);
  recordLearningEvent(db, { conceptId: "two-sum", eventType: "recall_pass", createdAt: 200 });
  seedConcepts(db, { concepts, done: { "two-sum": 300 } }, 2);
  seedConcepts(db, { concepts, done: { "two-sum": 300 } }, 3);
  const concept = listLearning(db, 400).concepts.find((item) => item.id === "two-sum");
  assert.equal(concept.state, "solid");
  assert.equal(concept.lastLearnedAt, 200);
  assert.equal(concept.nextReviewAt, 200 + 86_400_000);
  assert.ok(concept.updatedAt >= 200);
  assert.equal(db.prepare("SELECT COUNT(*) AS count FROM learning_events WHERE concept_id = 'two-sum'").get().count, 3);
});

test("historical marked_done on reviewed concepts preserves the review schedule and never rewinds updated_at", () => {
  const db = getDatabase();
  seedConcepts(db, { concepts, done: {} }, 1);
  recordLearningEvent(db, { conceptId: "two-sum", eventType: "recall_pass", createdAt: 200 }, 210);
  const before = listLearning(db, 0).concepts.find((item) => item.id === "two-sum");

  recordLearningEvent(db, { conceptId: "two-sum", eventType: "marked_done", createdAt: 100 }, 220);
  const after = listLearning(db, 0).concepts.find((item) => item.id === "two-sum");
  assert.equal(after.state, "solid");
  assert.equal(after.lastLearnedAt, before.lastLearnedAt);
  assert.equal(after.nextReviewAt, before.nextReviewAt);
  assert.equal(after.updatedAt, 220);
});

test("recall pass makes a concept solid and schedules the first one-day interval", () => {
  const db = getDatabase();
  seedConcepts(db, { concepts, done: {} }, 1);
  const createdAt = 2_000_000;
  const event = recordLearningEvent(db, { conceptId: "two-sum", eventType: "recall_pass", createdAt });
  assert.equal(event.state, "solid");
  assert.equal(event.lastLearnedAt, createdAt);
  assert.equal(event.nextReviewAt, createdAt + 86_400_000);
  const second = recordLearningEvent(db, { conceptId: "two-sum", eventType: "recall_pass", createdAt: createdAt + 1 });
  assert.equal(second.nextReviewAt, createdAt + 1 + 3 * 86_400_000);
});

test("recall fail marks shaky and schedules review sooner", () => {
  const db = getDatabase();
  seedConcepts(db, { concepts, done: {} }, 1);
  const createdAt = 3_000_000;
  const result = recordLearningEvent(db, { conceptId: "valid-parentheses", eventType: "recall_fail", createdAt });
  assert.equal(result.state, "shaky");
  assert.equal(result.nextReviewAt, createdAt + 86_400_000);
  const recovered = recordLearningEvent(db, { conceptId: "valid-parentheses", eventType: "recall_pass", createdAt: createdAt + 10 });
  assert.equal(recovered.nextReviewAt, createdAt + 10 + 86_400_000);
});

test("due list is ordered earliest first and state counts reflect events", () => {
  const db = getDatabase();
  seedConcepts(db, { concepts, done: { "two-sum": 100, "valid-parentheses": 200 } }, 1);
  const now = 90_000_000;
  recordLearningEvent(db, { conceptId: "two-sum", eventType: "recall_pass", createdAt: 300 });
  recordLearningEvent(db, { conceptId: "move-zeroes", eventType: "recall_fail", createdAt: 400 });
  const learning = listLearning(db, now);
  assert.deepEqual(learning.counts, { not_learned: 0, seen: 1, shaky: 1, solid: 1 });
  assert.deepEqual(learning.due.map((concept) => concept.id), ["valid-parentheses", "two-sum", "move-zeroes"]);
});

test("a note event records history without erasing the current review date", () => {
  const db = getDatabase();
  seedConcepts(db, { concepts, done: { "two-sum": 10 } }, 1);
  const before = listLearning(db, 20).concepts.find((concept) => concept.id === "two-sum");
  recordLearningEvent(db, { conceptId: "two-sum", eventType: "note", detail: "Remember the hash map", createdAt: 11 });
  const after = listLearning(db, 20).concepts.find((concept) => concept.id === "two-sum");
  assert.equal(after.state, before.state);
  assert.equal(after.nextReviewAt, before.nextReviewAt);
  assert.equal(db.prepare("SELECT COUNT(*) AS count FROM learning_events WHERE event_type = 'note'").get().count, 1);
});

test("daily notes merge by updated timestamp, preserve tombstones, and write standalone learning events", () => {
  const db = getDatabase();
  const id = "55555555-5555-4555-8555-555555555555";
  const createdAt = "2025-01-01T00:00:00.000Z";
  const updatedAt = "2025-01-02T00:00:00.000Z";
  saveNote(db, { id, body_md: "Newest evidence", created_at: createdAt, updated_at: updatedAt, deleted_at: null });
  saveNote(db, { id, body_md: "Stale copy", created_at: createdAt, updated_at: createdAt, deleted_at: null });
  assert.equal(listNotes(db)[0].body_md, "Newest evidence");
  saveNote(db, { id, body_md: "Newest evidence", created_at: createdAt, updated_at: updatedAt, deleted_at: updatedAt });
  assert.equal(listNotes(db)[0].deleted_at, updatedAt);
  const event = db.prepare("SELECT concept_id, event_type, detail, created_at FROM learning_events WHERE event_type = 'note'").get();
  assert.equal(event.concept_id, null);
  assert.equal(event.detail, "Newest evidence");
  assert.equal(event.created_at, Date.parse(updatedAt));
  assert.equal(db.prepare("SELECT COUNT(*) AS count FROM learning_events WHERE event_type = 'note'").get().count, 1);
});

test("last visit stores current timestamp and returns the previous value", () => {
  const db = getDatabase();
  const first = recordVisit(db, "2024-12-31T23:59:00.000Z", Date.parse("2025-01-01T00:00:00.000Z"));
  assert.deepEqual(first, { previous_at: "2024-12-31T23:59:00.000Z", current_at: "2025-01-01T00:00:00.000Z" });
  const second = recordVisit(db, null, Date.parse("2025-01-02T00:00:00.000Z"));
  assert.equal(second.previous_at, first.current_at);
  assert.equal(getLastVisitAt(db), second.current_at);
});

test("learning backup restore merges newer state and deduplicates events", () => {
  const db = getDatabase();
  seedConcepts(db, { concepts, done: {} }, 1);
  const backup = {
    concepts: [{ id: "two-sum", title: "Two Sum", kind: "problem", state: "solid", lastLearnedAt: 20, nextReviewAt: 30, updatedAt: 40 }],
    events: [{ eventKey: "backup-db:event-1", conceptId: "two-sum", eventType: "recall_pass", detail: null, createdAt: 20 }],
  };
  assert.deepEqual(restoreLearning(db, backup), { importedConcepts: 1, importedEvents: 1 });
  assert.deepEqual(restoreLearning(db, backup), { importedConcepts: 1, importedEvents: 0 });
  recordLearningEvent(db, { conceptId: "two-sum", eventType: "recall_fail", createdAt: 50 });
  restoreLearning(db, backup);
  const concept = listLearning(db, 100).concepts.find((item) => item.id === "two-sum");
  assert.equal(concept.state, "shaky");
  assert.equal(concept.updatedAt, 50);
  assert.equal(db.prepare("SELECT COUNT(*) AS count FROM learning_events WHERE concept_id = 'two-sum'").get().count, 2);
});
