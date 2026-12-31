export const DAILY_NOTES_STORAGE_KEY = "coding-interview-visualized:daily-notes:v1";
export const LAST_VISIT_STORAGE_KEY = "coding-interview-visualized:last-visit:v1";
export const DAILY_NOTES_CHANGED_EVENT = "civ:daily-notes-restored";
export const MAX_DAILY_NOTE_CHARS = 200_000;

export type DailyNote = {
  id: string;
  body_md: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

type DailyNotepadSnapshot = { notes: DailyNote[]; lastVisitAt: string | null; ready: boolean; now: number };
const serverSnapshot: DailyNotepadSnapshot = { notes: [], lastVisitAt: null, ready: false, now: 0 };
let snapshot = serverSnapshot;
const listeners = new Set<() => void>();

function notifySnapshot() {
  listeners.forEach((listener) => listener());
}

function readLastVisit(storage: Pick<Storage, "getItem">): string | null {
  try {
    const parsed: unknown = JSON.parse(storage.getItem(LAST_VISIT_STORAGE_KEY) ?? "null");
    const value = parsed && typeof parsed === "object" ? (parsed as { last_visit_at?: unknown }).last_visit_at : null;
    return typeof value === "string" && Number.isFinite(Date.parse(value)) ? value : null;
  } catch {
    return null;
  }
}

export function refreshDailyNotepadSnapshot() {
  let notes = snapshot.notes;
  let lastVisitAt = snapshot.lastVisitAt;
  try {
    if (typeof window !== "undefined") {
      notes = readDailyNotes(window.localStorage);
      lastVisitAt = readLastVisit(window.localStorage);
    }
  } catch {
    // Browser storage can be unavailable; the editor still works for this view.
  }
  snapshot = { notes, lastVisitAt, ready: true, now: Date.now() };
  notifySnapshot();
}

export function publishDailyNotes(notes: DailyNote[]) {
  snapshot = { ...snapshot, notes, ready: true, now: Date.now() };
  notifySnapshot();
}

export function publishLastVisitAt(lastVisitAt: string | null) {
  snapshot = { ...snapshot, lastVisitAt, ready: true, now: Date.now() };
  notifySnapshot();
}

export function getDailyNotepadSnapshot() {
  return snapshot;
}

export function getDailyNotepadServerSnapshot() {
  return serverSnapshot;
}

export function subscribeDailyNotepad(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === DAILY_NOTES_STORAGE_KEY || event.key === LAST_VISIT_STORAGE_KEY || event.key === null) refreshDailyNotepadSnapshot();
  };
  refreshDailyNotepadSnapshot();
  window.addEventListener("storage", onStorage);
  window.addEventListener(DAILY_NOTES_CHANGED_EVENT, refreshDailyNotepadSnapshot);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(DAILY_NOTES_CHANGED_EVENT, refreshDailyNotepadSnapshot);
  };
}

function validIso(value: unknown): value is string {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}

export function validateDailyNote(value: unknown): value is DailyNote {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const note = value as Record<string, unknown>;
  return typeof note.id === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(note.id) &&
    typeof note.body_md === "string" && note.body_md.trim().length > 0 && note.body_md.length <= MAX_DAILY_NOTE_CHARS &&
    validIso(note.created_at) && validIso(note.updated_at) &&
    (note.deleted_at === null || validIso(note.deleted_at));
}

function compareNotes(a: DailyNote, b: DailyNote): number {
  const updated = a.updated_at.localeCompare(b.updated_at);
  if (updated !== 0) return updated;
  if ((a.deleted_at !== null) !== (b.deleted_at !== null)) return a.deleted_at === null ? -1 : 1;
  const body = a.body_md.localeCompare(b.body_md);
  if (body !== 0) return body;
  return (a.deleted_at ?? "").localeCompare(b.deleted_at ?? "");
}

/** Union by id; newest edit wins, with a tombstone winning equal-time conflicts. */
export function mergeDailyNotes(...collections: DailyNote[][]): DailyNote[] {
  const notes = new Map<string, DailyNote>();
  for (const collection of collections) {
    for (const note of collection) {
      const current = notes.get(note.id);
      const winner = !current || compareNotes(note, current) > 0 ? note : current;
      notes.set(note.id, {
        ...winner,
        created_at: current && current.created_at < note.created_at ? current.created_at : note.created_at,
      });
    }
  }
  return [...notes.values()].sort((a, b) => b.updated_at.localeCompare(a.updated_at) || a.id.localeCompare(b.id));
}

export async function syncDailyNotes(
  remoteNotes: DailyNote[],
  readFresh: () => DailyNote[],
  postNote: (note: DailyNote) => Promise<unknown>,
): Promise<DailyNote[]> {
  const merged = mergeDailyNotes(readFresh(), remoteNotes);
  const canonical: DailyNote[] = [];
  for (const note of merged) {
    const fresh = readFresh().find((item) => item.id === note.id);
    const toPost = fresh && compareNotes(fresh, note) > 0 ? fresh : note;
    const saved = await postNote(toPost);
    if (validateDailyNote(saved)) canonical.push(saved);
  }
  return mergeDailyNotes(readFresh(), canonical);
}

export function readDailyNotes(storage: Pick<Storage, "getItem">): DailyNote[] {
  try {
    const parsed: unknown = JSON.parse(storage.getItem(DAILY_NOTES_STORAGE_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter(validateDailyNote) : [];
  } catch {
    return [];
  }
}

export function writeDailyNotes(storage: Pick<Storage, "setItem">, notes: DailyNote[]) {
  storage.setItem(DAILY_NOTES_STORAGE_KEY, JSON.stringify(notes));
}
