"use client";

import { useSyncExternalStore } from "react";
import { PROGRESS_SNAPSHOT_UPDATED_EVENT, recordProblemDone, saveProgressValue } from "@/lib/progress-store";

/** Problem slug → when it was marked done, in ms since the epoch. */
export type DoneMap = Record<string, number>;

// localStorage is the instant browser cache and offline fallback. The shared
// adapter syncs this done map to the optional loopback backend when available.
const STORAGE_KEY = "coding-interview-visualized:done";
const TOMBSTONES_KEY = "coding-interview-visualized:done-tombstones:v1";
const EMPTY: DoneMap = {};

let state: DoneMap = EMPTY;
let loaded = false;
const listeners = new Set<() => void>();

function parse(raw: string | null): DoneMap {
  try {
    const value: unknown = JSON.parse(raw ?? "{}");
    if (!value || typeof value !== "object" || Array.isArray(value)) return {};
    return Object.fromEntries(Object.entries(value).filter(([, at]) => typeof at === "number"));
  } catch {
    return {};
  }
}

function notifyAll() {
  listeners.forEach((l) => l());
}

function setState(next: DoneMap) {
  state = next;
  saveProgressValue(STORAGE_KEY, next);
  notifyAll();
}

function load() {
  state = parse(window.localStorage.getItem(STORAGE_KEY));
  notifyAll();
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  if (!loaded) {
    loaded = true;
    load();
  }
  const onStorage = (e: StorageEvent) => {
    if (e.key !== STORAGE_KEY) return;
    state = parse(e.newValue);
    notifyAll();
  };
  // Same-tab localStorage writes (e.g. from a backend sync pull-down) do not
  // fire 'storage' events. Listen for the custom event dispatched by
  // progress-store after writeLocalSnapshot so useDoneProblems updates
  // immediately without a page reload.
  const onSnapshotUpdated = () => {
    const next = parse(window.localStorage.getItem(STORAGE_KEY));
    if (JSON.stringify(next) !== JSON.stringify(state)) {
      state = next;
      notifyAll();
    }
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(PROGRESS_SNAPSHOT_UPDATED_EVENT, onSnapshotUpdated);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(PROGRESS_SNAPSHOT_UPDATED_EVENT, onSnapshotUpdated);
  };
}

/** Problems marked done. Empty during server rendering and until the first load. */
export function useDoneProblems(): DoneMap {
  return useSyncExternalStore(subscribe, () => state, () => EMPTY);
}

export function toggleDone(slug: string) {
  const next = { ...state };
  const tombstones = parse(window.localStorage.getItem(TOMBSTONES_KEY));
  let markedAt: number | null = null;
  if (slug in next) {
    const deletedAt = Math.max(Date.now(), next[slug] + 1);
    delete next[slug];
    tombstones[slug] = deletedAt;
    saveProgressValue(TOMBSTONES_KEY, tombstones, deletedAt);
  } else {
    markedAt = Math.max(Date.now(), (tombstones[slug] ?? 0) + 1);
    next[slug] = markedAt;
  }
  setState(next);
  if (markedAt !== null) void recordProblemDone(slug, markedAt);
}
