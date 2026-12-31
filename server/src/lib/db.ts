import Database from "better-sqlite3";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { randomUUID } from "node:crypto";

export const SCHEMA_VERSION = 3;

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

  const current = db.prepare("SELECT value FROM meta WHERE key = 'schema_version'").get() as
    | { value: string }
    | undefined;
  const version = Number(current?.value ?? 0);
  if (version > SCHEMA_VERSION) throw new Error(`Database schema ${version} is newer than this application`);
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
