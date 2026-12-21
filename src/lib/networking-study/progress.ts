// Pure progress / spaced-retrieval logic for the system-design study path,
// extracted verbatim from src/components/networking-study.tsx (no behavior
// change) so it can be unit-tested with node --test. The component owns all
// rendering and localStorage access; everything here is a pure function of
// its inputs (dates are passed in as day keys, randomness is injectable).

import {
  lessons as networkingLessons,
  confusableScenarios,
  scenarioQuestions,
  recallCards,
  type ConfusableStep,
  type Lesson,
  type MatchStep,
  type ScenarioStep,
  type StudyStep,
} from "./lessons";
import { flashLessons } from "../flash-cards/as-lessons";

// S7: one consolidated session — networking lessons first, then flash-card
// rounds converted to the same lesson/question format.
export const allLessons: Lesson[] = [...networkingLessons, ...flashLessons];

export type Progress = {
  completed: Record<string, { xp: number; accuracy: number }>;
  xp: number;
  bestStreak: number;
  // Spaced-retrieval state (Task 6). All fields are optional so old saved
  // progress (pre-Task-6) still loads; missing memory/quest fields fall back.
  memory?: Record<string, MemoryEntry>;
  studyDays?: string[];
  quest?: { date: string; reviews: number; lessons: number };
  // Teach-back (§9 stretch): optional "explain it in your own words" text
  // per lesson id, stored locally, skippable, never blocks.
  teachBack?: Record<string, string>;
};

// Per-concept memory (Task 6). Leitner boxes with intervals 1d, 3d, 7d, 16d.
// box 0 = due next day after a miss or first learn; a correct answer only
// advances the box when it happens on a later day than lastSeen
// (successive relearning — same-session repeats never graduate an item).
export type MemoryEntry = {
  box: number;
  lastSeen: string;
  nextDue: string;
  correctStreak: number;
};

export const LEITNER_INTERVALS = [1, 3, 7, 16];

// Module-level timestamp helper: keeps Date.now() out of render scope so
// react-hooks/purity never flags it, even inside event handlers.
export function nowMs(): number {
  return Date.now();
}

// Local calendar day (device timezone), NOT UTC: quest/streak/due dates must
// roll over at the user's midnight, not ~4 PM PT. Saves written before this
// fix hold UTC day strings; they stay valid keys (comparisons are plain
// string ordering) and at worst sit one day off until new entries replace
// them — progress is never wiped.
export function dayKey(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + days);
  return dayKey(d);
}

export function emptyMemory(): Record<string, MemoryEntry> {
  return {};
}

// A corrupt save must never yield a box outside the interval table:
// LEITNER_INTERVALS[box] would be undefined and addDays would produce an
// invalid date. Non-finite boxes reset to 0; fractional boxes floor.
export function clampBox(box: number): number {
  if (!Number.isFinite(box)) return 0;
  return Math.min(Math.max(Math.floor(box), 0), LEITNER_INTERVALS.length - 1);
}

function safeCount(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

export function parseMemory(raw: unknown): Record<string, MemoryEntry> {
  if (!raw || typeof raw !== "object") return emptyMemory();
  const out: Record<string, MemoryEntry> = {};
  for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!value || typeof value !== "object") continue;
    const m = value as Partial<MemoryEntry>;
    if (typeof m.box !== "number" || typeof m.lastSeen !== "string" || typeof m.nextDue !== "string") continue;
    out[id] = {
      box: clampBox(m.box),
      lastSeen: m.lastSeen,
      nextDue: m.nextDue,
      correctStreak: safeCount(m.correctStreak),
    };
  }
  return out;
}

// Record the result of one retrieval attempt for a question id.
export function recordAnswer(memory: Record<string, MemoryEntry>, id: string, correct: boolean, today: string): Record<string, MemoryEntry> {
  const prev = memory[id];
  if (!prev) {
    // First learn: box 0, due tomorrow.
    return { ...memory, [id]: { box: 0, lastSeen: today, nextDue: addDays(today, 1), correctStreak: correct ? 1 : 0 } };
  }
  if (correct) {
    // Graduation only across days: if lastSeen is today this is a same-session
    // repeat, so the box stays put. Clamp first: a corrupt box in memory
    // (bypassing parseMemory) must not index outside the interval table.
    const prevBox = clampBox(prev.box);
    if (prev.lastSeen === today) {
      return { ...memory, [id]: { ...prev, box: prevBox, correctStreak: safeCount(prev.correctStreak) + 1 } };
    }
    const box = Math.min(prevBox + 1, LEITNER_INTERVALS.length - 1);
    return {
      ...memory,
      [id]: {
        box,
        lastSeen: today,
        nextDue: addDays(today, LEITNER_INTERVALS[box]),
        correctStreak: safeCount(prev.correctStreak) + 1,
      },
    };
  }
  // Miss: back to box 0, due tomorrow.
  return { ...memory, [id]: { box: 0, lastSeen: today, nextDue: addDays(today, 1), correctStreak: 0 } };
}

// Items whose nextDue has arrived (nextDue <= today) are due for review.
export function isDue(entry: MemoryEntry, today: string): boolean {
  return entry.nextDue <= today;
}

// Current-week study days as Mon–Sun keys, for the week dots.
export const WEEKDAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function weekDots(studyDays: string[], today: string): boolean[] {
  const monday = new Date(`${today}T12:00:00`);
  const dow = monday.getDay(); // 0 = Sunday
  const delta = dow === 0 ? -6 : 1 - dow;
  monday.setDate(monday.getDate() + delta);
  const keys: string[] = [];
  for (let i = 0; i < 7; i += 1) {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    keys.push(dayKey(d));
  }
  void today;
  return keys.map((k) => studyDays.includes(k));
}

// Consecutive-day streak ending today — or yesterday, so the streak stays
// alive through today until the user studies (Duolingo-style). A gap of a
// full day or more resets it to 0. (Total study days ever is simply
// studyDays.length; the app shell labels that honestly as "study days".)
export function currentStreak(studyDays: string[], today: string): number {
  const days = new Set(studyDays);
  let cursor = days.has(today) ? today : addDays(today, -1);
  let streak = 0;
  while (days.has(cursor)) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

export const emptyProgress: Progress = { completed: {}, xp: 0, bestStreak: 0 };

export function parseProgress(raw: string | null): Progress {
  if (!raw) return emptyProgress;
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object") return emptyProgress;
    const p = value as Partial<Progress>;
    return {
      completed: p.completed && typeof p.completed === "object" ? p.completed : {},
      xp: safeCount(p.xp),
      bestStreak: safeCount(p.bestStreak),
      memory: p.memory ? parseMemory(p.memory) : undefined,
      studyDays: Array.isArray(p.studyDays) ? p.studyDays.filter((d): d is string => typeof d === "string") : [],
      // Rebuild quest field by field: a corrupt save could carry non-number
      // reviews/lessons that would poison quest math downstream.
      quest:
        p.quest && typeof p.quest === "object" && typeof p.quest.date === "string"
          ? { date: p.quest.date, reviews: safeCount(p.quest.reviews), lessons: safeCount(p.quest.lessons) }
          : undefined,
      teachBack: p.teachBack && typeof p.teachBack === "object" ? (p.teachBack as Record<string, string>) : undefined,
    };
  } catch {
    return emptyProgress;
  }
}

export type Session = {
  lesson: Lesson;
  queue: StudyStep[];
  index: number;
  selected: number | null;
  checked: boolean;
  wasCorrect: boolean;
  hearts: number;
  streak: number;
  bestStreak: number;
  xpEarned: number;
  answered: number;
  firstTryCorrect: number;
  missedIds: string[];
  retriedIds: string[];
  finished: boolean;
  // Elapsed lesson time in seconds, captured at finish for the TIME stat card.
  secondsElapsed: number;
  // Matching round state (Task 4). Attempts record every wrong pair tap during
  // a matching round so a round with any wrong attempt counts as missed for
  // retry/spaced scheduling later.
  match: MatchRoundState | null;
  matchAttempts: Record<string, number>;
};

export type MatchRoundState = {
  stepId: string;
  // Shuffled cell ids: half are pair ids (terms), half are `def:<id>` (definitions).
  cells: string[];
  selected: string[];
  matched: string[];
  wrong: string[];
  done: boolean;
};

// Spaced-retrieval review session (Task 6): one item per due question,
// interleaved across lessons. Matching steps are included when feasible;
// questions always are.
export type ReviewSession = {
  steps: StudyStep[];
  index: number;
  selected: number | null;
  checked: boolean;
  wasCorrect: boolean;
  hearts: number;
  streak: number;
  bestStreak: number;
  xpEarned: number;
  answered: number;
  firstTryCorrect: number;
  match: MatchRoundState | null;
  matchAttempts: Record<string, number>;
  finished: boolean;
};

// Mixed confusables review (Task 7): a standalone interleaved round of
// scenario→protocol questions plus scenario-transfer and free-recall cards.
// Reachable from the path as "Mixed review" and folded into the review queue.
export type MixedSession = {
  steps: StudyStep[];
  index: number;
  selected: number | null;
  checked: boolean;
  wasCorrect: boolean;
  hearts: number;
  streak: number;
  bestStreak: number;
  xpEarned: number;
  answered: number;
  firstTryCorrect: number;
  finished: boolean;
  // Free-recall state: typed answer, self-grade, and whether revealed.
  recallText: string;
  recallGraded: "got" | "missed" | null;
  revealed: boolean;
  // "Why?" elaboration prompt after answering (optional, stored locally).
  whyPrompt: boolean;
  whyText: string;
};

export function shuffle<T>(items: T[], rng: () => number = Math.random): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function startMatchRound(step: MatchStep, rng: () => number = Math.random): MatchRoundState {
  // Terms always left column, definitions always right column (grid is
  // row-wise 2-col, so interleave). A pair can never land same-side (F26).
  const left = shuffle(step.pairs.map((p) => p.id), rng);
  const right = shuffle(step.pairs.map((p) => `def:${p.id}`), rng);
  const cells = left.flatMap((cell, i) => [cell, right[i]]);
  return { stepId: step.id, cells, selected: [], matched: [], wrong: [], done: false };
}

export function startSession(lesson: Lesson, rng: () => number = Math.random): Session {
  const first = lesson.steps[0];
  return {
    lesson,
    queue: [...lesson.steps],
    index: 0,
    selected: null,
    checked: false,
    wasCorrect: false,
    hearts: 5,
    streak: 0,
    bestStreak: 0,
    xpEarned: 0,
    answered: 0,
    firstTryCorrect: 0,
    missedIds: [],
    retriedIds: [],
    finished: false,
    secondsElapsed: 0,
    // A lesson can start on a match step; initialize its round immediately.
    match: first && first.kind === "match" ? startMatchRound(first, rng) : null,
    matchAttempts: {},
  };
}

// Step pools a review session draws from. Injectable for tests; defaults are
// the real curriculum.
export type ReviewPools = {
  lessons: Lesson[];
  confusableScenarios: ConfusableStep[];
  scenarioQuestions: ScenarioStep[];
};

const defaultReviewPools: ReviewPools = {
  lessons: allLessons,
  confusableScenarios,
  scenarioQuestions,
};

// One review session never exceeds this many items; anything beyond stays
// due for the next session (most-overdue items are picked first).
export const REVIEW_SESSION_CAP = 20;

// Build a review session from due memory entries: every due question id maps
// back to its question step; due matching-round ids map to their match step.
// Questions always qualify; matching rounds join when feasible. When more
// than REVIEW_SESSION_CAP items are due, the most overdue ones are selected
// and the rest remain due; the selected steps are shuffled so lessons stay
// interleaved.
export function buildReviewSession(
  memory: Record<string, MemoryEntry>,
  today: string,
  pools: ReviewPools = defaultReviewPools,
  rng: () => number = Math.random,
): ReviewSession | null {
  const dueIds = new Set(Object.keys(memory).filter((id) => isDue(memory[id], today)));
  if (dueIds.size === 0) return null;
  const steps: StudyStep[] = [];
  for (const lesson of pools.lessons) {
    for (const step of lesson.steps) {
      if (step.kind !== "teach" && dueIds.has(step.id)) steps.push(step);
    }
  }
  // Mixed-review items (confusable/scenario) also record memory entries;
  // map them into question steps so a due count from mixed review never
  // leaves Start review with nothing to show (dead-button bug).
  for (const step of [...pools.confusableScenarios, ...pools.scenarioQuestions]) {
    if (!dueIds.has(step.id)) continue;
    steps.push({
      kind: "question",
      id: step.id,
      tag: step.tag,
      prompt: step.kind === "confusable" ? step.scenario : step.prompt,
      choices: step.choices,
      correct: step.correct,
      explain: step.explain,
    });
  }
  if (steps.length === 0) return null;
  // Most overdue first (nextDue ascending; ties keep pool order), then cap.
  // Unselected items keep their past nextDue, so they are still due — and
  // now the most overdue — for the next session.
  const selected = [...steps]
    .sort((a, b) => (memory[a.id].nextDue < memory[b.id].nextDue ? -1 : memory[a.id].nextDue > memory[b.id].nextDue ? 1 : 0))
    .slice(0, REVIEW_SESSION_CAP);
  const shuffled = shuffle(selected, rng);
  const first = shuffled[0];
  return {
    steps: shuffled,
    index: 0,
    selected: null,
    checked: false,
    wasCorrect: false,
    hearts: 5,
    streak: 0,
    bestStreak: 0,
    xpEarned: 0,
    answered: 0,
    firstTryCorrect: 0,
    match: first && first.kind === "match" ? startMatchRound(first, rng) : null,
    matchAttempts: {},
    finished: false,
  };
}

// Build a mixed confusables review session (Task 7): interleaved
// scenario→protocol confusables, scenario-transfer questions, and a couple of
// free-recall cards. Shuffled so the four protocols stay mixed.
export function buildMixedSession(rng: () => number = Math.random): MixedSession {
  const steps: StudyStep[] = [
    ...shuffle(confusableScenarios, rng),
    ...shuffle(scenarioQuestions, rng),
    ...shuffle(recallCards, rng).slice(0, 2),
  ];
  return {
    steps,
    index: 0,
    selected: null,
    checked: false,
    wasCorrect: false,
    hearts: 5,
    streak: 0,
    bestStreak: 0,
    xpEarned: 0,
    answered: 0,
    firstTryCorrect: 0,
    finished: false,
    recallText: "",
    recallGraded: null,
    revealed: false,
    whyPrompt: false,
    whyText: "",
  };
}
