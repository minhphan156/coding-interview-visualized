import { saveProgressValue } from "./progress-store";

/** How the home problem list is ordered. A view preference, not a filter. */
export type ProblemSortMode = "number" | "learned-newest" | "learned-oldest";

export const PROBLEM_SORT_MODES: readonly ProblemSortMode[] = [
  "number",
  "learned-newest",
  "learned-oldest",
];

/** LeetCode number, ascending. Matches the library's default order. */
export const DEFAULT_PROBLEM_SORT: ProblemSortMode = "number";

export const PROBLEM_SORT_STORAGE_KEY = "coding-interview-visualized:problem-sort";

export type SortableProblem = {
  slug: string;
  number?: number;
};

export function parseProblemSort(raw: string | null): ProblemSortMode {
  if (raw === "learned-newest" || raw === "learned-oldest" || raw === "number") return raw;
  return DEFAULT_PROBLEM_SORT;
}

function numberRank(number: number | undefined): number {
  return typeof number === "number" && Number.isFinite(number) ? number : Number.POSITIVE_INFINITY;
}

/** Ascending LeetCode number. Missing or non-finite numbers sort last. Equal ranks tie (stable). */
export function compareProblemNumber(a: SortableProblem, b: SortableProblem): number {
  const an = numberRank(a.number);
  const bn = numberRank(b.number);
  if (an === bn) return 0;
  return an < bn ? -1 : 1;
}

function learnedTimestamp(learnedAt: Readonly<Record<string, number>>, slug: string): number | undefined {
  if (!Object.prototype.hasOwnProperty.call(learnedAt, slug)) return undefined;
  const at = learnedAt[slug];
  return typeof at === "number" && Number.isFinite(at) ? at : undefined;
}

/**
 * Copy of `items` ordered by `mode`.
 * Last-learned modes use done timestamps only. Problems with no finite timestamp
 * ("not learned yet") sort last in both directions. Ties break by LeetCode number
 * ascending, then original order. Does not mutate `items`.
 */
export function sortProblems<T extends SortableProblem>(
  items: readonly T[],
  mode: ProblemSortMode,
  learnedAt: Readonly<Record<string, number>>,
): T[] {
  const next = items.slice();
  if (mode !== "learned-newest" && mode !== "learned-oldest") {
    next.sort(compareProblemNumber);
    return next;
  }
  const newest = mode === "learned-newest";
  next.sort((a, b) => {
    const aAt = learnedTimestamp(learnedAt, a.slug);
    const bAt = learnedTimestamp(learnedAt, b.slug);
    if (aAt === undefined || bAt === undefined) {
      if (aAt === bAt) return compareProblemNumber(a, b);
      return aAt === undefined ? 1 : -1;
    }
    if (aAt !== bAt) return newest ? bAt - aAt : aAt - bAt;
    return compareProblemNumber(a, b);
  });
  return next;
}

// Preference lives in localStorage. First render stays on the default so SSR
// and hydration match; the stored value applies on the following snapshot.
let mode: ProblemSortMode = DEFAULT_PROBLEM_SORT;
let loaded = false;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((listener) => listener());
}

export function getProblemSort(): ProblemSortMode {
  return mode;
}

export function getServerProblemSort(): ProblemSortMode {
  return DEFAULT_PROBLEM_SORT;
}

export function setProblemSort(next: ProblemSortMode) {
  mode = next;
  saveProgressValue(PROBLEM_SORT_STORAGE_KEY, next);
  emit();
}

function loadProblemSort() {
  mode = parseProblemSort(window.localStorage.getItem(PROBLEM_SORT_STORAGE_KEY));
  emit();
}

export function subscribeProblemSort(onChange: () => void) {
  listeners.add(onChange);
  if (!loaded) {
    loaded = true;
    loadProblemSort();
  }
  const onStorage = (event: StorageEvent) => {
    if (event.key !== PROBLEM_SORT_STORAGE_KEY) return;
    mode = parseProblemSort(event.newValue);
    onChange();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onStorage);
  };
}
