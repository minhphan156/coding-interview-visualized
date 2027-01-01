"use client";

import { mergeDailyNotes, DAILY_NOTES_CHANGED_EVENT, LAST_VISIT_STORAGE_KEY, readDailyNotes, validateDailyNote, writeDailyNotes, type DailyNote } from "./daily-notes";
import { mergeProgressSnapshots, type ProgressSnapshot } from "./progress-merge";

export const LOCAL_BACKEND_URL = process.env.NEXT_PUBLIC_CIV_API_BASE ?? "http://127.0.0.1:4780";
export const PROGRESS_SYNC_META_KEY = "coding-interview-visualized:sync-meta:v1";
export const STRIDE_DATABASE_NAME = "coding-interview-visualized:stride";
/**
 * Dispatched on window after a remote sync writes new data into localStorage
 * via writeLocalSnapshot. Same-tab localStorage writes do not fire the
 * 'storage' event, so subscribers (e.g. useDoneProblems) must listen here
 * to pick up a backend pull-down without a manual page reload.
 */
export const PROGRESS_SNAPSHOT_UPDATED_EVENT = "civ:progress-snapshot-updated";

type ProgressEntry = { value: unknown; updatedAt: number };
type ProgressPublisher = (key: string, entry: ProgressEntry) => Promise<void>;

const FIXED_PROGRESS_KEYS = new Set([
  "coding-interview-visualized:done",
  "coding-interview-visualized:done-tombstones:v1",
  "coding-interview-visualized:networking-study:v1",
  "coding-interview-visualized:networking-study:v1:why",
  "coding-interview-visualized:flash-cards:v1",
  "coding-interview-visualized:problem-sort",
  "coding-interview-visualized:sidebar-collapsed:v1",
  "coding-interview-visualized:nav-groups:v1",
  "coding-interview-visualized:stride:v1",
]);
const NOTE_KEY = /^coding-interview-visualized:notes:[a-z0-9]+(?:-[a-z0-9]+)*$/;

type SyncStatus = "checking" | "connected" | "browser-only";
type SyncMeta = Record<string, number>;
let status: SyncStatus = "checking";
let lastError: string | null = null;
let lastSyncAt: number | null = null;
let started = false;
let connecting: Promise<void> | null = null;
let registry: { slug: string; title: string; kind: "problem" }[] = [];
const listeners = new Set<() => void>();
const writeTimers = new Map<string, ReturnType<typeof setTimeout>>();

function notify() {
  listeners.forEach((listener) => listener());
}

function isProgressKey(key: string): boolean {
  return FIXED_PROGRESS_KEYS.has(key) || (key.length <= 160 && NOTE_KEY.test(key));
}

function readMeta(): SyncMeta {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(PROGRESS_SYNC_META_KEY) ?? "{}");
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return Object.fromEntries(Object.entries(parsed).filter(([, value]) => typeof value === "number"));
  } catch {
    return {};
  }
}

function writeMeta(meta: SyncMeta) {
  try {
    window.localStorage.setItem(PROGRESS_SYNC_META_KEY, JSON.stringify(meta));
  } catch {
    // The actual progress remains available in the browser store.
  }
}

function readLocalSnapshot(): ProgressSnapshot {
  const meta = readMeta();
  const snapshot: ProgressSnapshot = {};
  for (let index = 0; index < window.localStorage.length; index += 1) {
    const key = window.localStorage.key(index);
    if (!key || !isProgressKey(key)) continue;
    const raw = window.localStorage.getItem(key);
    if (raw === null) continue;
    if (NOTE_KEY.test(key)) {
      snapshot[key] = { value: raw, updatedAt: meta[key] ?? 0 };
      continue;
    }
    try {
      snapshot[key] = { value: JSON.parse(raw) as unknown, updatedAt: meta[key] ?? 0 };
    } catch {
      snapshot[key] = { value: raw, updatedAt: meta[key] ?? 0 };
    }
  }
  return snapshot;
}

function writeLocalSnapshot(snapshot: ProgressSnapshot) {
  const meta = readMeta();
  for (const [key, entry] of Object.entries(snapshot)) {
    if (!isProgressKey(key)) continue;
    window.localStorage.setItem(key, typeof entry.value === "string" && NOTE_KEY.test(key)
      ? entry.value
      : JSON.stringify(entry.value));
    meta[key] = entry.updatedAt;
  }
  writeMeta(meta);
  window.dispatchEvent(new CustomEvent(PROGRESS_SNAPSHOT_UPDATED_EVENT));
}

export { writeLocalSnapshot };

async function requestJson(path: string, init?: RequestInit): Promise<unknown> {
  const response = await fetch(`${LOCAL_BACKEND_URL}${path}`, {
    ...init,
    cache: "no-store",
    mode: "cors",
    credentials: "omit",
  });
  if (!response.ok) throw new Error(`Local backend returned ${response.status}`);
  return response.json() as Promise<unknown>;
}

async function putEntry(key: string, entry: { value: unknown; updatedAt: number }) {
  await requestJson(`/api/progress/${encodeURIComponent(key)}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", "X-CIV-Client": "1" },
    body: JSON.stringify(entry),
  });
}

async function seedRegistry(done: Record<string, number>) {
  if (registry.length === 0) return;
  await requestJson("/api/learning/seed", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-CIV-Client": "1" },
    body: JSON.stringify({ concepts: registry, done }),
  });
}

export async function synchronizeProgressSnapshot(
  remote: ProgressSnapshot,
  readLocal: () => ProgressSnapshot,
  publish: ProgressPublisher,
): Promise<{ snapshot: ProgressSnapshot; published: ProgressSnapshot }> {
  const merged = mergeProgressSnapshots(readLocal(), remote);
  const published: ProgressSnapshot = {};
  for (const key of Object.keys(merged)) {
    const localEntry = readLocal()[key];
    const candidate = merged[key];
    const freshest = localEntry
      ? mergeProgressSnapshots({ [key]: localEntry }, { [key]: candidate })[key]
      : candidate;
    merged[key] = freshest;
    await publish(key, freshest);
    published[key] = freshest;
  }
  return { snapshot: mergeProgressSnapshots(readLocal(), merged), published };
}

function entriesMatch(a: ProgressSnapshot[string] | undefined, b: ProgressSnapshot[string] | undefined): boolean {
  return !!a && !!b && a.updatedAt === b.updatedAt && JSON.stringify(a.value) === JSON.stringify(b.value);
}

async function syncOnce() {
  try {
    await requestJson("/api/health");
    const backendValue = await requestJson("/api/progress");
    const backend = backendValue && typeof backendValue === "object" ? backendValue as Record<string, { value: unknown; updatedAt: number }> : {};
    const remoteSnapshot: ProgressSnapshot = {};
    for (const [key, entry] of Object.entries(backend)) {
      if (isProgressKey(key) && entry && typeof entry.updatedAt === "number") remoteSnapshot[key] = entry;
    }
    const synchronized = await synchronizeProgressSnapshot(remoteSnapshot, readLocalSnapshot, putEntry);
    writeLocalSnapshot(synchronized.snapshot);
    const done = synchronized.snapshot["coding-interview-visualized:done"]?.value;
    await seedRegistry(done && typeof done === "object" && !Array.isArray(done) ? done as Record<string, number> : {});
    const finalSnapshot = mergeProgressSnapshots(readLocalSnapshot(), synchronized.snapshot);
    writeLocalSnapshot(finalSnapshot);
    lastError = null;
    lastSyncAt = Date.now();
    status = "connected";
    for (const [key, entry] of Object.entries(finalSnapshot)) {
      if (!entriesMatch(entry, synchronized.published[key])) queueProgressWrite(key, entry);
    }
    notify();
  } catch (error) {
    status = "browser-only";
    lastError = error instanceof Error ? error.message : "Local backend unavailable";
    notify();
  }
}

export function startProgressSync(concepts: { slug: string; title: string; kind?: "problem" }[] = []) {
  if (typeof window === "undefined") return;
  if (concepts.length) registry = concepts.map(({ slug, title }) => ({ slug, title, kind: "problem" }));
  if (!started) {
    started = true;
    status = "checking";
    connecting = syncOnce();
    setInterval(() => {
      if (status !== "connected") {
        void syncOnce();
        return;
      }
      void requestJson("/api/health").catch(() => {
        status = "browser-only";
        lastError = "Local backend is not responding.";
        notify();
      });
    }, 20_000);
    window.addEventListener("online", syncOnce);
    window.addEventListener("storage", (event) => {
      if (!event.key || !isProgressKey(event.key) || event.newValue === null) return;
      if (NOTE_KEY.test(event.key)) {
        saveProgressValue(event.key, event.newValue);
        return;
      }
      try {
        const value: unknown = JSON.parse(event.newValue);
        saveProgressValue(event.key, value);
      } catch {
        saveProgressValue(event.key, event.newValue);
      }
    });
  }
  return connecting;
}

export function subscribeProgressSync(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getProgressSyncStatus() {
  return status;
}

export function getProgressSyncServerSnapshot(): SyncStatus {
  return "checking";
}

export function getProgressSyncDetails() {
  return { status, lastError, lastSyncAt };
}

export async function refreshProgressSync() {
  if (typeof window === "undefined") return;
  await syncOnce();
}

function queueProgressWrite(key: string, entry: { value: unknown; updatedAt: number }) {
  const prior = writeTimers.get(key);
  if (prior) clearTimeout(prior);
  const timer = setTimeout(() => {
    writeTimers.delete(key);
    if (status !== "connected") return;
    void putEntry(key, entry).then(() => {
      lastSyncAt = Date.now();
      notify();
    }).catch(() => {
      status = "browser-only";
      lastError = "A progress write could not reach the local backend.";
      notify();
    });
  }, 150);
  writeTimers.set(key, timer);
}

export function saveProgressValue(key: string, value: unknown, updatedAt = Date.now()) {
  if (typeof window === "undefined" || !isProgressKey(key)) return;
  const meta = readMeta();
  try {
    window.localStorage.setItem(key, typeof value === "string" && NOTE_KEY.test(key) ? value : JSON.stringify(value));
    meta[key] = updatedAt;
    writeMeta(meta);
  } catch {
    return;
  }
  if (status !== "connected") return;
  queueProgressWrite(key, { value, updatedAt });
}

export function removeProgressValue(key: string) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(key);
    const meta = readMeta();
    delete meta[key];
    writeMeta(meta);
  } catch {
    return;
  }
}

export async function recordProblemDone(slug: string, createdAt: number) {
  if (status !== "connected") return;
  try {
    await requestJson("/api/learning/events", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-CIV-Client": "1" },
      body: JSON.stringify({ conceptId: slug, eventType: "marked_done", createdAt }),
    });
  } catch {
    // Progress sync remains valid even if ledger event recording is temporarily unavailable.
  }
}

export type LearningBackupData = {
  concepts: {
    id: string;
    title: string;
    kind: "problem" | "system-design" | "concept";
    state: "not_learned" | "seen" | "shaky" | "solid";
    lastLearnedAt: number | null;
    nextReviewAt: number | null;
    updatedAt: number;
  }[];
  events: {
    eventKey: string;
    conceptId: string | null;
    eventType: "marked_done" | "recall_pass" | "recall_fail" | "studied" | "note";
    detail: string | null;
    createdAt: number;
  }[];
};

export type BackupPayload = {
  format: "coding-interview-visualized-backup";
  version: 1;
  exportedAt: number;
  entries: Record<string, { value: unknown; updatedAt: number }>;
  stride: { stride: 1; data: unknown } | null;
  learning: LearningBackupData | null;
  notes: DailyNote[];
  lastVisitAt: string | null;
};

function readStrideFromIndexedDb(): Promise<{ stride: 1; data: unknown } | null> {
  if (!("indexedDB" in window)) return Promise.resolve(null);
  return new Promise((resolve) => {
    const request = window.indexedDB.open(STRIDE_DATABASE_NAME, 1);
    request.onerror = () => resolve(null);
    request.onupgradeneeded = () => {
      request.transaction?.abort();
      resolve(null);
    };
    request.onsuccess = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("study")) {
        db.close();
        resolve(null);
        return;
      }
      const read = db.transaction("study", "readonly").objectStore("study").get("plan");
      read.onerror = () => { db.close(); resolve(null); };
      read.onsuccess = () => {
        const result = read.result as { data?: unknown } | undefined;
        db.close();
        resolve(result?.data ? { stride: 1, data: result.data } : null);
      };
    };
  });
}

function readLocalLastVisitAt(): string | null {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(LAST_VISIT_STORAGE_KEY) ?? "null");
    if (!parsed || typeof parsed !== "object") return null;
    const value = (parsed as { last_visit_at?: unknown }).last_visit_at;
    return typeof value === "string" && Number.isFinite(Date.parse(value)) ? value : null;
  } catch {
    return null;
  }
}

export async function createBackup(): Promise<BackupPayload> {
  const entries = readLocalSnapshot();
  const stride = await readStrideFromIndexedDb();
  let notes = readDailyNotes(window.localStorage);
  let lastVisitAt = readLocalLastVisitAt();
  if (status === "connected") {
    try {
      const remote = await requestJson("/api/export") as {
        entries?: Record<string, { value: unknown; updatedAt: number }>;
        learning?: { concepts: LearningBackupData["concepts"]; events: LearningBackupData["events"] };
        notes?: unknown;
        lastVisitAt?: unknown;
      };
      if (remote.entries) {
        const remoteSnapshot: ProgressSnapshot = remote.entries;
        const merged = mergeProgressSnapshots(entries, remoteSnapshot);
        writeLocalSnapshot(merged);
        const learning = remote.learning
          ? { concepts: remote.learning.concepts, events: remote.learning.events }
          : null;
        const remoteNotes = Array.isArray(remote.notes) ? remote.notes.filter(validateDailyNote) : [];
        notes = mergeDailyNotes(notes, remoteNotes);
        writeDailyNotes(window.localStorage, notes);
        if (typeof remote.lastVisitAt === "string" && Number.isFinite(Date.parse(remote.lastVisitAt))) {
          lastVisitAt = !lastVisitAt || remote.lastVisitAt > lastVisitAt ? remote.lastVisitAt : lastVisitAt;
        }
        return { format: "coding-interview-visualized-backup", version: 1, exportedAt: Date.now(), entries: merged, stride, learning, notes, lastVisitAt };
      }
    } catch {
      // Local snapshot is still a valid backup when the backend is asleep.
    }
  }
  return { format: "coding-interview-visualized-backup", version: 1, exportedAt: Date.now(), entries, stride, learning: null, notes, lastVisitAt };
}

function validDate(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d\d-\d\d$/.test(value) && Number.isFinite(Date.parse(`${value}T12:00:00Z`));
}

export function validateStrideBackup(value: unknown): value is { stride: 1; data: Record<string, unknown> } {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const backup = value as { stride?: unknown; data?: unknown };
  const data = backup.data;
  if (backup.stride !== 1 || !data || typeof data !== "object" || Array.isArray(data)) return false;
  const plan = data as Record<string, unknown>;
  if (!validDate(plan.first) || !plan.days || typeof plan.days !== "object" || Array.isArray(plan.days) || !Array.isArray(plan.cards)) return false;
  for (const [date, day] of Object.entries(plan.days as Record<string, unknown>)) {
    if (!validDate(date) || !day || typeof day !== "object" || Array.isArray(day)) return false;
    const item = day as Record<string, unknown>;
    if (item.reviewed !== undefined && !Number.isSafeInteger(item.reviewed)) return false;
    if (item.names !== undefined && (!Array.isArray(item.names) || item.names.length !== 5 || !item.names.every((entry) => typeof entry === "string"))) return false;
    if (item.logs !== undefined && (!item.logs || typeof item.logs !== "object" || Array.isArray(item.logs) || Object.entries(item.logs).some(([key, text]) => !/^[0-4]$/.test(key) || typeof text !== "string"))) return false;
  }
  return plan.cards.every((card) => {
    if (!card || typeof card !== "object" || Array.isArray(card)) return false;
    const item = card as Record<string, unknown>;
    return typeof item.q === "string" && typeof item.a === "string" && validDate(item.next) && Number.isInteger(item.level) && Number(item.level) >= 0 && Number(item.level) <= 4;
  });
}

function mergeStrideData(local: Record<string, unknown> | null, incoming: Record<string, unknown>): Record<string, unknown> {
  if (!local) return { ...incoming, timer: null };
  const localDays = local.days && typeof local.days === "object" ? local.days as Record<string, Record<string, unknown>> : {};
  const incomingDays = incoming.days && typeof incoming.days === "object" ? incoming.days as Record<string, Record<string, unknown>> : {};
  const days: Record<string, unknown> = { ...localDays };
  for (const [date, nextDay] of Object.entries(incomingDays)) {
    const prior = localDays[date];
    if (!prior) {
      days[date] = nextDay;
      continue;
    }
    const priorLogs = prior.logs && typeof prior.logs === "object" ? prior.logs as Record<string, string> : {};
    const nextLogs = nextDay.logs && typeof nextDay.logs === "object" ? nextDay.logs as Record<string, string> : {};
    days[date] = {
      ...prior,
      ...nextDay,
      reviewed: Math.max(Number(prior.reviewed ?? 0), Number(nextDay.reviewed ?? 0)),
      names: Array.isArray(prior.names) ? prior.names : nextDay.names,
      logs: { ...nextLogs, ...priorLogs },
    };
  }

  const localCards = Array.isArray(local.cards) ? local.cards as Record<string, unknown>[] : [];
  const incomingCards = Array.isArray(incoming.cards) ? incoming.cards as Record<string, unknown>[] : [];
  const cards = new Map<string, Record<string, unknown>>();
  for (const card of [...incomingCards, ...localCards]) {
    const key = typeof card.q === "string" ? card.q : JSON.stringify(card);
    const prior = cards.get(key);
    if (!prior || Number(card.level ?? 0) >= Number(prior.level ?? 0)) cards.set(key, card);
  }
  const localFirst = typeof local.first === "string" ? local.first : "9999-12-31";
  const incomingFirst = typeof incoming.first === "string" ? incoming.first : "9999-12-31";
  return {
    ...incoming,
    ...local,
    first: localFirst <= incomingFirst ? localFirst : incomingFirst,
    days,
    cards: [...cards.values()],
    timer: null,
  };
}

export function validateLearningBackup(value: unknown): value is LearningBackupData {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const backup = value as { concepts?: unknown; events?: unknown };
  if (!Array.isArray(backup.concepts) || backup.concepts.length > 2000 || !Array.isArray(backup.events) || backup.events.length > 10000) return false;
  const concepts = backup.concepts as Record<string, unknown>[];
  const ids = new Set<string>();
  for (const concept of concepts) {
    if (!concept || typeof concept !== "object" || Array.isArray(concept)) return false;
    if (typeof concept.id !== "string" || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(concept.id) || concept.id.length > 120) return false;
    if (typeof concept.title !== "string" || !concept.title.trim() || concept.title.length > 240) return false;
    if (!(concept.kind === "problem" || concept.kind === "system-design" || concept.kind === "concept")) return false;
    if (!(concept.state === "not_learned" || concept.state === "seen" || concept.state === "shaky" || concept.state === "solid")) return false;
    if (concept.lastLearnedAt !== null && (!Number.isSafeInteger(concept.lastLearnedAt) || Number(concept.lastLearnedAt) < 0)) return false;
    if (concept.nextReviewAt !== null && (!Number.isSafeInteger(concept.nextReviewAt) || Number(concept.nextReviewAt) < 0)) return false;
    if (!Number.isSafeInteger(concept.updatedAt) || Number(concept.updatedAt) < 0) return false;
    ids.add(concept.id);
  }
  const eventTypes = new Set(["marked_done", "recall_pass", "recall_fail", "studied", "note"]);
  return (backup.events as Record<string, unknown>[]).every((event) => {
    if (!event || typeof event !== "object" || Array.isArray(event)) return false;
    const validConcept = typeof event.conceptId === "string" && ids.has(event.conceptId);
    const standaloneNote = event.conceptId === null && event.eventType === "note";
    return typeof event.eventKey === "string" && event.eventKey.length > 0 && event.eventKey.length <= 240 &&
      (validConcept || standaloneNote) &&
      typeof event.eventType === "string" && eventTypes.has(event.eventType) &&
      (event.detail === null || (typeof event.detail === "string" && event.detail.length <= 4000)) &&
      Number.isSafeInteger(event.createdAt) && Number(event.createdAt) >= 0;
  });
}

function writeStrideToIndexedDb(backup: { stride: 1; data: Record<string, unknown> }): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = window.indexedDB.open(STRIDE_DATABASE_NAME, 1);
    request.onerror = () => reject(request.error ?? new Error("Could not open Stride database"));
    request.onupgradeneeded = () => request.result.createObjectStore("study");
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction("study", "readwrite");
      tx.objectStore("study").put({ revision: Date.now(), data: { ...backup.data, timer: null } }, "plan");
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => { db.close(); reject(tx.error ?? new Error("Could not restore Stride")); };
      tx.onabort = () => { db.close(); reject(tx.error ?? new Error("Could not restore Stride")); };
    };
  });
}

export async function restoreBackup(input: unknown) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Backup must be a JSON object.");
  const payload = input as Partial<BackupPayload>;
  if (payload.format !== "coding-interview-visualized-backup" || payload.version !== 1 || !Number.isFinite(payload.exportedAt) || !("stride" in payload) || !payload.entries || typeof payload.entries !== "object" || Array.isArray(payload.entries)) {
    throw new Error("This is not a supported Coding Interview Visualized backup.");
  }
  if (payload.stride !== null && payload.stride !== undefined && !validateStrideBackup(payload.stride)) {
    throw new Error("Stride backup data failed validation.");
  }
  if (payload.learning !== null && payload.learning !== undefined && !validateLearningBackup(payload.learning)) {
    throw new Error("Learning ledger backup data failed validation.");
  }
  if (payload.notes !== undefined && (!Array.isArray(payload.notes) || payload.notes.length > 10000 || !payload.notes.every(validateDailyNote))) {
    throw new Error("Daily notes backup data failed validation.");
  }
  if (payload.lastVisitAt !== undefined && payload.lastVisitAt !== null && (typeof payload.lastVisitAt !== "string" || !Number.isFinite(Date.parse(payload.lastVisitAt)))) {
    throw new Error("Last-visit backup data failed validation.");
  }
  const incoming: ProgressSnapshot = {};
  for (const [key, entry] of Object.entries(payload.entries)) {
    if (!isProgressKey(key) || !entry || typeof entry !== "object" || !Number.isSafeInteger(entry.updatedAt) || entry.updatedAt < 0 || !("value" in entry)) {
      throw new Error(`Invalid progress entry: ${key}`);
    }
    incoming[key] = entry;
  }
  const merged = mergeProgressSnapshots(readLocalSnapshot(), incoming);
  writeLocalSnapshot(merged);
  if (payload.notes !== undefined) {
    const notes = mergeDailyNotes(readDailyNotes(window.localStorage), payload.notes);
    writeDailyNotes(window.localStorage, notes);
    window.dispatchEvent(new CustomEvent(DAILY_NOTES_CHANGED_EVENT));
  }
  if (payload.lastVisitAt) {
    const local = readLocalLastVisitAt();
    const lastVisitAt = !local || payload.lastVisitAt > local ? payload.lastVisitAt : local;
    window.localStorage.setItem(LAST_VISIT_STORAGE_KEY, JSON.stringify({ last_visit_at: lastVisitAt }));
  }
  if (payload.stride !== null && payload.stride !== undefined) {
    const localStride = await readStrideFromIndexedDb();
    const localData = localStride?.data && typeof localStride.data === "object" && !Array.isArray(localStride.data)
      ? localStride.data as Record<string, unknown>
      : null;
    const data = mergeStrideData(localData, payload.stride.data);
    await writeStrideToIndexedDb({ stride: 1, data });
  }
  if (status !== "connected" && payload.learning) {
    throw new Error("Start the local backend before restoring a backup that includes the learning ledger.");
  }
  if (status === "connected" && (payload.notes !== undefined || payload.lastVisitAt !== undefined)) {
    await requestJson("/api/notes/restore", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-CIV-Client": "1" },
      body: JSON.stringify({ notes: payload.notes ?? [], last_visit_at: payload.lastVisitAt ?? null }),
    });
  }
  if (payload.learning) {
    await requestJson("/api/learning/restore", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-CIV-Client": "1" },
      body: JSON.stringify(payload.learning),
    });
  }
  await refreshProgressSync();
}
