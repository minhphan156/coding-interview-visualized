"use client";

import { useSyncExternalStore } from "react";
import { dayKey } from "./day-key";

export interface PlanningEntry {
  date: string; // ISO date string (YYYY-MM-DD)
  leetcode: {
    problems: string[]; // problem slugs
    minutes: number;
    completed: boolean;
  };
  systemDesign: {
    topic: string; // system design topic
    notes: string[]; // note references
    completed: boolean;
  };
  backendProject: {
    project: string; // project name (AWS/APIs/SQL)
    tasks: string[];
    completed: boolean;
  };
  review: {
    completed: boolean;
    notes: string;
  };
}

const STORAGE_KEY = "coding-interview-visualized:planning";
const EMPTY: PlanningEntry[] = [];

let state: PlanningEntry[] = EMPTY;
let loaded = false;
const listeners = new Set<() => void>();

function parse(raw: string | null): PlanningEntry[] {
  try {
    const value: unknown = JSON.parse(raw ?? "[]");
    if (!value || typeof value !== "object" || !Array.isArray(value)) return [];
    return value.filter((item) => 
      typeof item === "object" && 
      item !== null && 
      typeof (item as PlanningEntry).date === "string"
    ) as PlanningEntry[];
  } catch {
    return [];
  }
}

function setState(next: PlanningEntry[]) {
  state = next;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  listeners.forEach((l) => l());
}

export function createDefaultEntry(now: Date = new Date()): PlanningEntry {
  return {
    // Local calendar day, consistent with progress dayKey — planning
    // "today" rolls over at the user's midnight, not ~4 PM PT (UTC).
    date: dayKey(now),
    leetcode: { problems: [], minutes: 30, completed: false },
    systemDesign: { topic: "System Design Basics", notes: [], completed: false },
    backendProject: { project: "MUSE Project", tasks: [], completed: false },
    review: { completed: false, notes: "" },
  };
}

/**
 * Guarantee an entry for the local today without touching history.
 * Entries written before the local-day fix may be keyed by a UTC date
 * (e.g. tomorrow, during a PT evening); they are preserved as-is —
 * at worst one day off, never wiped — and a fresh local-today entry
 * is appended so today's edits have somewhere to land.
 */
export function ensureTodayEntry(
  entries: PlanningEntry[],
  now: Date = new Date(),
): PlanningEntry[] {
  const today = dayKey(now);
  if (entries.some((e) => e.date === today)) return entries;
  return [...entries, createDefaultEntry(now)];
}

function load() {
  // User data lives only in this browser's localStorage. The site is a
  // static export (GitHub Pages), so there is no server or repo file to
  // save to — planning stays on the user's own machine.
  const parsed = parse(window.localStorage.getItem(STORAGE_KEY));
  const ensured = ensureTodayEntry(parsed);
  if (ensured !== parsed) setState(ensured);
  else {
    state = parsed;
    listeners.forEach((l) => l());
  }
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

/** Planning entries. Empty during server rendering and until the first load. */
export function usePlanningEntries(): PlanningEntry[] {
  return useSyncExternalStore(subscribe, () => state, () => EMPTY);
}

export function updatePlanningEntries(entries: PlanningEntry[]) {
  setState(entries);
}

/** Get problems that aren't in the user's done list (not yet completed) */
export function getUncompletedProblems(
  availableProblems: { slug: string }[],
  done: Record<string, number>,
  entries: PlanningEntry[]
): string[] {
  // Get all completed problems from done list and completed planning entries
  const completedSlugs = new Set<string>();
  
  // Add completed problems from done list
  for (const slug in done) {
    completedSlugs.add(slug);
  }
  
  // Add completed problems from planning entries
  for (const entry of entries) {
    if (entry.leetcode.completed) {
      for (const slug of entry.leetcode.problems) {
        completedSlugs.add(slug);
      }
    }
  }
  
  return availableProblems
    .filter(p => !completedSlugs.has(p.slug))
    .map(p => p.slug);
}
