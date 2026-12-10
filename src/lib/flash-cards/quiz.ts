import { flashRounds, type FlashCard } from "./deck";

export const storageKey = "coding-interview-visualized:flash-cards:v1";

type Attempt = { id: string; misses: number; hints: number; settled: boolean };
type Session = { round: number; practice: boolean; ids: string[]; index: number; attempts: Attempt[] };
export type QuizState = { version: 1; session: Session | null; results: Record<string, Attempt[]> };

export function emptyState(): QuizState {
  return { version: 1, session: null, results: {} };
}

export function cardKey(round: number, id: string): string {
  return `${round}:${id}`;
}

function cards(round: number): FlashCard[] {
  return flashRounds.find((r) => r.round === round)?.items ?? [];
}

export function startRound(state: QuizState, round: number, practice = false): QuizState {
  const items = cards(round);
  if (!items.length) return state;
  const prior = state.results[String(round)];
  if (practice && !prior) return state;
  const missed = new Set(prior?.filter((a) => a.misses > 0).map((a) => a.id));
  const ids = items.filter((item) => !practice || missed.has(item.id)).map((item) => item.id);
  if (!ids.length) return state;
  return { ...state, session: { round, practice, ids, index: 0, attempts: [] } };
}

export function current(state: QuizState): { card: FlashCard; attempt: Attempt } | null {
  const s = state.session;
  if (!s || s.index >= s.ids.length) return null;
  const id = s.ids[s.index];
  const card = cards(s.round).find((item) => item.id === id);
  if (!card) return null;
  return { card, attempt: s.attempts[s.index] ?? { id, misses: 0, hints: 0, settled: false } };
}

function update(state: QuizState, attempt: Attempt): QuizState {
  const s = state.session;
  if (!s) return state;
  const attempts = s.attempts.slice();
  attempts[s.index] = attempt;
  return { ...state, session: { ...s, attempts } };
}

export function hint(state: QuizState): QuizState {
  const entry = current(state);
  if (!entry || entry.attempt.settled || entry.attempt.hints >= entry.card.hints.length) return state;
  return update(state, { ...entry.attempt, hints: entry.attempt.hints + 1 });
}

export function answer(state: QuizState, choice: string): QuizState {
  const entry = current(state);
  if (!entry || entry.attempt.settled || ![entry.card.correct, ...entry.card.distractors].includes(choice)) return state;
  const misses = entry.attempt.misses + (choice === entry.card.correct ? 0 : 1);
  return update(state, { ...entry.attempt, misses, settled: choice === entry.card.correct || misses >= 2 });
}

export function advance(state: QuizState): QuizState {
  const s = state.session;
  const entry = current(state);
  if (!s || !entry?.attempt.settled) return state;
  const index = s.index + 1;
  const results = index === s.ids.length && !s.practice ? { ...state.results, [String(s.round)]: s.attempts } : state.results;
  return { ...state, results, session: { ...s, index } };
}

export function choices(card: FlashCard, index: number): string[] {
  const result = [...card.distractors];
  result.splice(((40 - index + 2) % 4), 0, card.correct);
  return result;
}

function isAttempt(value: unknown, id: string, maxHints: number): value is Attempt {
  if (!value || typeof value !== "object") return false;
  const x = value as Record<string, unknown>;
  return Object.keys(x).sort().join(",") === "hints,id,misses,settled" && x.id === id && Number.isInteger(x.misses) && Number(x.misses) >= 0 && Number(x.misses) <= 2 && Number.isInteger(x.hints) && Number(x.hints) >= 0 && Number(x.hints) <= maxHints && typeof x.settled === "boolean" && (x.misses !== 2 || x.settled);
}

export function parseSaved(raw: string | null): QuizState {
  if (!raw) return emptyState();
  try {
    const x: unknown = JSON.parse(raw);
    if (!x || typeof x !== "object") return emptyState();
    const state = x as QuizState;
    if (Object.keys(state).sort().join(",") !== "results,session,version" || state.version !== 1 || !state.results || typeof state.results !== "object" || Array.isArray(state.results)) return emptyState();
    for (const [key, attempts] of Object.entries(state.results)) {
      const round = flashRounds.find((r) => String(r.round) === key);
      if (!round || !Array.isArray(attempts) || attempts.length !== round.items.length || !attempts.every((a, i) => isAttempt(a, round.items[i].id, round.items[i].hints.length) && a.settled)) return emptyState();
    }
    if (state.session !== null) {
      const s = state.session;
      if (!s || typeof s !== "object" || Object.keys(s).sort().join(",") !== "attempts,ids,index,practice,round" || typeof s.practice !== "boolean" || !Array.isArray(s.ids) || !Array.isArray(s.attempts) || !Number.isInteger(s.index) || s.index < 0 || s.index > s.ids.length) return emptyState();
      const round = flashRounds.find((r) => r.round === s.round);
      if (!round) return emptyState();
      const prior = state.results[String(s.round)];
      if (s.practice && !prior) return emptyState();
      const missed = new Set(prior?.filter((a) => a.misses > 0).map((a) => a.id));
      const expected = round.items.filter((a) => !s.practice || missed.has(a.id)).map((a) => a.id);
      if (!expected.length || expected.length !== s.ids.length || expected.some((id, i) => id !== s.ids[i]) || s.attempts.length < s.index || s.attempts.length > Math.min(s.index + 1, s.ids.length)) return emptyState();
      if (!s.attempts.every((a, i) => { const card = round.items.find((item) => item.id === s.ids[i]); return !!card && isAttempt(a, s.ids[i], card.hints.length) && (i >= s.index || a.settled); })) return emptyState();
      if (!s.practice && s.index === s.ids.length && (!prior || prior.some((a, i) => a.id !== s.attempts[i].id || a.misses !== s.attempts[i].misses || a.hints !== s.attempts[i].hints || a.settled !== s.attempts[i].settled))) return emptyState();
    }
    return state;
  } catch {
    return emptyState();
  }
}
