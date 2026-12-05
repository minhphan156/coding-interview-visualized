"use client";

import { useSyncExternalStore } from "react";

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
let savePending = false;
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

function saveToFile(entries: PlanningEntry[]) {
  fetch("/api/planning", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(entries),
  }).catch((e) => console.error("Saving planning failed:", e));
}

async function load() {
  state = parse(window.localStorage.getItem(STORAGE_KEY));
  listeners.forEach((l) => l());
  try {
    const res = await fetch("/api/planning");
    if (!res.ok) throw new Error(`Loading planning failed with status ${res.status}`);
    const fromFile = ((await res.json()) as { entries: PlanningEntry[] }).entries;
    if (fromFile.length > 0) {
      setState(fromFile);
    } else if (state.length === 0) {
      // Create default entry for today
      const today = new Date().toISOString().split("T")[0];
      const defaultEntry: PlanningEntry = {
        date: today,
        leetcode: {
          problems: [],
          minutes: 30,
          completed: false,
        },
        systemDesign: {
          topic: "System Design Basics",
          notes: [],
          completed: false,
        },
        backendProject: {
          project: "MUSE Project",
          tasks: [],
          completed: false,
        },
        review: {
          completed: false,
          notes: "",
        },
      };
      setState([defaultEntry]);
      saveToFile([defaultEntry]);
    }
  } catch (e) {
    console.error(e);
    // Ensure we have at least today's entry
    if (state.length === 0) {
      const today = new Date().toISOString().split("T")[0];
      const defaultEntry: PlanningEntry = {
        date: today,
        leetcode: {
          problems: [],
          minutes: 30,
          completed: false,
        },
        systemDesign: {
          topic: "System Design Basics",
          notes: [],
          completed: false,
        },
        backendProject: {
          project: "MUSE Project",
          tasks: [],
          completed: false,
        },
        review: {
          completed: false,
          notes: "",
        },
      };
      setState([defaultEntry]);
    }
  }
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  if (!loaded) {
    loaded = true;
    void load();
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
  // Debounce save to avoid too many writes
  if (!savePending) {
    savePending = true;
    setTimeout(() => {
      savePending = false;
      saveToFile(entries);
    }, 500);
  }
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
