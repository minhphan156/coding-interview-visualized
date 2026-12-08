"use client";

import { useSyncExternalStore } from "react";

/** Problem slug → when it was marked done, in ms since the epoch. */
export type DoneMap = Record<string, number>;

// User data lives only in this browser's localStorage. The site is a
// static export (GitHub Pages), so there is no server or repo file to
// save to — progress stays on the user's own machine.
const STORAGE_KEY = "coding-interview-visualized:done";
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

function setState(next: DoneMap) {
  state = next;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  listeners.forEach((l) => l());
}

function load() {
  state = parse(window.localStorage.getItem(STORAGE_KEY));
  listeners.forEach((l) => l());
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
    onChange();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onStorage);
  };
}

/** Problems marked done. Empty during server rendering and until the first load. */
export function useDoneProblems(): DoneMap {
  return useSyncExternalStore(subscribe, () => state, () => EMPTY);
}

export function toggleDone(slug: string) {
  const next = { ...state };
  if (slug in next) delete next[slug];
  else next[slug] = Date.now();
  setState(next);
}
