import { randomUUID } from "node:crypto";
import { SCHEMA_VERSION, type CivDatabase } from "./db";
import type { LearningBackup, LearningEventInput, NoteRestore, NoteWrite, ProgressWrite, SeedInput } from "./schemas";
import { exportExams } from "./exam-service";

export type ProgressRow = { key: string; value: unknown; updatedAt: number };
export type ConceptState = "not_learned" | "seen" | "shaky" | "solid";
export type ConceptRow = {
  id: string;
  title: string;
  kind: "problem" | "system-design" | "concept";
  state: ConceptState;
  lastLearnedAt: number | null;
  nextReviewAt: number | null;
  updatedAt: number;
};

export function listProgress(db: CivDatabase): Record<string, { value: unknown; updatedAt: number }> {
  const rows = db.prepare("SELECT key, value_json, updated_at FROM progress_entries ORDER BY key").all() as
    { key: string; value_json: string; updated_at: number }[];
  return Object.fromEntries(rows.map((row) => [row.key, {
    value: JSON.parse(row.value_json) as unknown,
    updatedAt: row.updated_at,
  }]));
}

export function saveProgress(db: CivDatabase, key: string, input: ProgressWrite, now = Date.now()) {
  const updatedAt = input.updatedAt ?? now;
  const valueJson = JSON.stringify(input.value);
  db.prepare(`
    INSERT INTO progress_entries (key, value_json, updated_at)
    VALUES (?, ?, ?)
    ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at
    WHERE excluded.updated_at >= progress_entries.updated_at
  `).run(key, valueJson, updatedAt);
  const saved = db.prepare("SELECT value_json, updated_at FROM progress_entries WHERE key = ?").get(key) as
    { value_json: string; updated_at: number };
  return { key, value: JSON.parse(saved.value_json) as unknown, updatedAt: saved.updated_at };
}

export function seedConcepts(db: CivDatabase, input: SeedInput, now = Date.now()) {
  const insertConcept = db.prepare(`
    INSERT INTO concepts (id, title, kind, state, last_learned_at, next_review_at, updated_at)
    VALUES (?, ?, ?, 'not_learned', NULL, NULL, ?)
    ON CONFLICT(id) DO NOTHING
  `);
  const importDone = db.prepare(`
    UPDATE concepts
    SET state = CASE WHEN state IN ('solid', 'shaky') THEN state ELSE 'seen' END,
        last_learned_at = CASE WHEN state IN ('solid', 'shaky') THEN last_learned_at ELSE ? END,
        next_review_at = CASE WHEN state IN ('solid', 'shaky') THEN next_review_at ELSE ? END,
        updated_at = MAX(updated_at, ?)
    WHERE id = ? AND (last_learned_at IS NULL OR last_learned_at < ?)
  `);
  const databaseId = (db.prepare("SELECT value FROM meta WHERE key = 'database_id'").get() as { value: string }).value;
  const recordDone = db.prepare(`
    INSERT INTO learning_events (concept_id, event_type, detail, created_at, event_key)
    SELECT ?, 'marked_done', 'Imported from the browser done map', ?, ? || ':' || lower(hex(randomblob(16)))
    WHERE changes() = 1 AND NOT EXISTS (
      SELECT 1 FROM learning_events WHERE concept_id = ? AND event_type = 'marked_done' AND created_at = ?
    )
  `);
  const transaction = db.transaction(() => {
    for (const concept of input.concepts) {
      insertConcept.run(concept.slug, concept.title, concept.kind, now);
    }
    for (const [slug, doneAt] of Object.entries(input.done)) {
      if (!input.concepts.some((concept) => concept.slug === slug)) continue;
      const dueAt = doneAt + 24 * 60 * 60 * 1000;
      importDone.run(doneAt, dueAt, now, slug, doneAt);
      recordDone.run(slug, doneAt, databaseId, slug, doneAt);
    }
  });
  transaction();
}

function conceptFromRow(row: Record<string, unknown>): ConceptRow {
  return {
    id: String(row.id),
    title: String(row.title),
    kind: row.kind as ConceptRow["kind"],
    state: row.state as ConceptState,
    lastLearnedAt: row.last_learned_at === null ? null : Number(row.last_learned_at),
    nextReviewAt: row.next_review_at === null ? null : Number(row.next_review_at),
    updatedAt: Number(row.updated_at),
  };
}

export function listLearning(db: CivDatabase, now = Date.now()) {
  const rows = db.prepare(`
    SELECT id, title, kind, state, last_learned_at, next_review_at, updated_at
    FROM concepts ORDER BY title COLLATE NOCASE, id
  `).all() as Record<string, unknown>[];
  const concepts = rows.map(conceptFromRow);
  const counts: Record<ConceptState, number> = {
    not_learned: 0,
    seen: 0,
    shaky: 0,
    solid: 0,
  };
  for (const concept of concepts) counts[concept.state] += 1;
  const due = concepts
    .filter((concept) => concept.nextReviewAt !== null && concept.nextReviewAt <= now)
    .sort((a, b) => (a.nextReviewAt ?? 0) - (b.nextReviewAt ?? 0) || a.id.localeCompare(b.id));
  const recentlyLearned = concepts
    .filter((concept) => concept.lastLearnedAt !== null)
    .sort((a, b) => (b.lastLearnedAt ?? 0) - (a.lastLearnedAt ?? 0) || a.id.localeCompare(b.id))
    .slice(0, 20);
  return { concepts, counts, due, recentlyLearned };
}

export function recordLearningEvent(db: CivDatabase, input: LearningEventInput, now = Date.now()) {
  const concept = db.prepare("SELECT state, last_learned_at, next_review_at, updated_at FROM concepts WHERE id = ?").get(input.conceptId) as
    | { state: ConceptState; last_learned_at: number | null; next_review_at: number | null; updated_at: number }
    | undefined;
  if (!concept) return null;

  const createdAt = input.createdAt ?? now;
  const priorPasses = (db.prepare(`
    SELECT COUNT(*) AS count FROM learning_events
    WHERE concept_id = ? AND event_type = 'recall_pass'
      AND id > COALESCE((
        SELECT MAX(id) FROM learning_events WHERE concept_id = ? AND event_type = 'recall_fail'
      ), 0)
  `).get(input.conceptId, input.conceptId) as { count: number }).count;
  let state = concept.state;
  let nextReviewAt: number | null = concept.next_review_at;
  let lastLearnedAt = concept.last_learned_at;

  if (input.eventType === "recall_pass") {
    const intervalsDays = [1, 3, 7, 16];
    const days = intervalsDays[Math.min(priorPasses, intervalsDays.length - 1)];
    state = "solid";
    lastLearnedAt = createdAt;
    nextReviewAt = createdAt + days * 24 * 60 * 60 * 1000;
  } else if (input.eventType === "recall_fail") {
    state = "shaky";
    lastLearnedAt = createdAt;
    nextReviewAt = createdAt + 24 * 60 * 60 * 1000;
  } else if (input.eventType === "studied") {
    if (state === "not_learned") state = "seen";
    lastLearnedAt = createdAt;
    nextReviewAt = createdAt + 24 * 60 * 60 * 1000;
  } else if (input.eventType === "marked_done") {
    if (state === "not_learned") state = "seen";
    if (state !== "solid" && state !== "shaky") {
      lastLearnedAt = Math.max(lastLearnedAt ?? 0, createdAt);
      nextReviewAt = createdAt + 24 * 60 * 60 * 1000;
    }
  }
  const updatedAt = input.eventType === "marked_done"
    ? Math.max(concept.updated_at, now, createdAt)
    : createdAt;

  const transaction = db.transaction(() => {
    const databaseId = (db.prepare("SELECT value FROM meta WHERE key = 'database_id'").get() as { value: string }).value;
    db.prepare("INSERT INTO learning_events (concept_id, event_type, detail, created_at, event_key) VALUES (?, ?, ?, ?, ?)")
      .run(input.conceptId, input.eventType, input.detail ?? null, createdAt, `${databaseId}:${randomUUID()}`);
    db.prepare(`
      UPDATE concepts SET state = ?, last_learned_at = ?, next_review_at = ?, updated_at = ? WHERE id = ?
    `).run(state, lastLearnedAt, nextReviewAt, updatedAt, input.conceptId);
  });
  transaction();
  return { conceptId: input.conceptId, eventType: input.eventType, state, lastLearnedAt, nextReviewAt, createdAt };
}

export function restoreLearning(db: CivDatabase, input: LearningBackup) {
  const insertConcept = db.prepare(`
    INSERT INTO concepts (id, title, kind, state, last_learned_at, next_review_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      state = CASE WHEN excluded.updated_at > concepts.updated_at THEN excluded.state ELSE concepts.state END,
      last_learned_at = CASE
        WHEN concepts.last_learned_at IS NULL THEN excluded.last_learned_at
        WHEN excluded.last_learned_at IS NULL THEN concepts.last_learned_at
        ELSE MAX(concepts.last_learned_at, excluded.last_learned_at)
      END,
      next_review_at = CASE WHEN excluded.updated_at > concepts.updated_at THEN excluded.next_review_at ELSE concepts.next_review_at END,
      updated_at = MAX(concepts.updated_at, excluded.updated_at)
  `);
  const insertEvent = db.prepare(`
    INSERT OR IGNORE INTO learning_events (event_key, concept_id, event_type, detail, created_at)
    VALUES (?, ?, ?, ?, ?)
  `);
  let importedEvents = 0;
  const transaction = db.transaction(() => {
    for (const concept of input.concepts) {
      insertConcept.run(
        concept.id,
        concept.title,
        concept.kind,
        concept.state,
        concept.lastLearnedAt,
        concept.nextReviewAt,
        concept.updatedAt,
      );
    }
    for (const event of input.events) {
      if (event.conceptId !== null && !db.prepare("SELECT 1 FROM concepts WHERE id = ?").get(event.conceptId)) {
        throw new Error(`Event refers to an unknown concept: ${event.conceptId}`);
      }
      importedEvents += insertEvent.run(
        event.eventKey,
        event.conceptId,
        event.eventType,
        event.detail,
        event.createdAt,
      ).changes;
    }
  });
  transaction();
  return { importedConcepts: input.concepts.length, importedEvents };
}

export type NoteRow = {
  id: string;
  body_md: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

function normalizeIso(value: string | undefined, fallback: number): string {
  return value ? new Date(value).toISOString() : new Date(fallback).toISOString();
}

export function listNotes(db: CivDatabase): NoteRow[] {
  return db.prepare(`
    SELECT id, body_md, created_at, updated_at, deleted_at
    FROM notes ORDER BY updated_at DESC, id
  `).all() as NoteRow[];
}

/** Merge one note. Newer edits win; at an equal timestamp, deletion wins. */
export function saveNote(db: CivDatabase, input: NoteWrite, now = Date.now()): NoteRow {
  const incomingUpdatedAt = normalizeIso(input.updated_at, now);
  const incomingCreatedAt = normalizeIso(input.created_at, Date.parse(incomingUpdatedAt));
  const incomingDeletedAt = input.deleted_at ? normalizeIso(input.deleted_at, now) : null;
  const current = db.prepare(`
    SELECT id, body_md, created_at, updated_at, deleted_at FROM notes WHERE id = ?
  `).get(input.id) as NoteRow | undefined;
  const sameTimeTieBreak = current
    ? (incomingDeletedAt !== null ? 1 : 0) - (current.deleted_at !== null ? 1 : 0) ||
      input.body_md.localeCompare(current.body_md) || (incomingDeletedAt ?? "").localeCompare(current.deleted_at ?? "")
    : 1;
  const incomingWins = !current || incomingUpdatedAt > current.updated_at || (
    incomingUpdatedAt === current.updated_at && sameTimeTieBreak > 0
  );
  const createdAt = current && current.created_at < incomingCreatedAt ? current.created_at : incomingCreatedAt;

  if (!current) {
    db.prepare(`INSERT INTO notes (id, body_md, created_at, updated_at, deleted_at) VALUES (?, ?, ?, ?, ?)`)
      .run(input.id, input.body_md, createdAt, incomingUpdatedAt, incomingDeletedAt);
  } else if (incomingWins) {
    db.prepare(`
      UPDATE notes SET body_md = ?, created_at = ?, updated_at = ?, deleted_at = ? WHERE id = ?
    `).run(input.body_md, createdAt, incomingUpdatedAt, incomingDeletedAt, input.id);
  } else if (createdAt !== current.created_at) {
    db.prepare("UPDATE notes SET created_at = ? WHERE id = ?").run(createdAt, input.id);
  }

  const saved = db.prepare(`
    SELECT id, body_md, created_at, updated_at, deleted_at FROM notes WHERE id = ?
  `).get(input.id) as NoteRow;
  if ((!current || incomingWins) && saved.deleted_at === null) {
    const databaseId = (db.prepare("SELECT value FROM meta WHERE key = 'database_id'").get() as { value: string }).value;
    db.prepare(`
      INSERT OR IGNORE INTO learning_events (concept_id, event_type, detail, created_at, event_key)
      VALUES (NULL, 'note', ?, ?, ?)
    `).run(saved.body_md.slice(0, 4000), Date.parse(saved.updated_at), `${databaseId}:note:${saved.id}:${saved.updated_at}`);
  }
  return saved;
}

export function deleteNote(db: CivDatabase, id: string, updatedAt = Date.now()): NoteRow | null {
  const current = db.prepare(`
    SELECT id, body_md, created_at, updated_at, deleted_at FROM notes WHERE id = ?
  `).get(id) as NoteRow | undefined;
  if (!current || current.deleted_at !== null) return current ?? null;
  const timestamp = new Date(Math.max(updatedAt, Date.parse(current.updated_at) + 1)).toISOString();
  db.prepare("UPDATE notes SET updated_at = ?, deleted_at = ? WHERE id = ?").run(timestamp, timestamp, id);
  return db.prepare(`SELECT id, body_md, created_at, updated_at, deleted_at FROM notes WHERE id = ?`).get(id) as NoteRow;
}

export function getLastVisitAt(db: CivDatabase): string | null {
  return (db.prepare("SELECT value FROM meta WHERE key = 'last_visit_at'").get() as { value: string } | undefined)?.value ?? null;
}

export function recordVisit(db: CivDatabase, fallbackLastVisitAt?: string | null, now = Date.now()) {
  const previousAt = getLastVisitAt(db) ?? fallbackLastVisitAt ?? null;
  const currentAt = new Date(now).toISOString();
  db.prepare(`
    INSERT INTO meta (key, value) VALUES ('last_visit_at', ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value
  `).run(currentAt);
  return { previous_at: previousAt, current_at: currentAt };
}

export function restoreNotes(db: CivDatabase, input: NoteRestore) {
  for (const note of input.notes) saveNote(db, note);
  const current = getLastVisitAt(db);
  const lastVisitAt = [current, input.last_visit_at].filter((value): value is string => value !== null).sort().at(-1) ?? null;
  if (lastVisitAt) {
    db.prepare(`
      INSERT INTO meta (key, value) VALUES ('last_visit_at', ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value
    `).run(lastVisitAt);
  }
  return { notes: listNotes(db).length, last_visit_at: lastVisitAt };
}

export function exportDatabase(db: CivDatabase) {
  const learning = listLearning(db);
  const events = db.prepare(`
    SELECT event_key AS eventKey, concept_id AS conceptId, event_type AS eventType, detail, created_at AS createdAt
    FROM learning_events ORDER BY id
  `).all();
  return {
    exportedAt: Date.now(),
    schemaVersion: SCHEMA_VERSION,
    entries: listProgress(db),
    learning: { ...learning, events },
    notes: listNotes(db),
    lastVisitAt: getLastVisitAt(db),
  };
}

export function exportFullDatabase(db: CivDatabase) {
  return { ...exportDatabase(db), exam: exportExams(db) };
}
