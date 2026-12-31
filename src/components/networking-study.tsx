"use client";

// Duolingo-inspired study path for the networking conversation saved in
// system-design/networking-sse-websocket/conversation-2026-12-14.md.
// Original design only — no Duolingo assets or branding. Progress is kept in
// browser localStorage cache, with changes synced to the optional local backend.
//
// Design tokens + shell per REQUIREMENTS.md Tasks 1–2: white game canvas
// inside the dark site, chunky 3D buttons, top bar with progress/hearts,
// teach screens with an original robot character and dual-coding diagrams.

import { useEffect, useMemo, useState } from "react";
import { saveProgressValue } from "@/lib/progress-store"
import { setObjectEntry } from "@/lib/progress-merge";
import {
  storageKey,
  confusableScenarios,
  scenarioQuestions,
  type MatchStep,
  type QuestionStep,
  type StudyStep,
} from "@/lib/networking-study/lessons";
import { flashCardCount } from "@/lib/flash-cards/as-lessons";
import {
  allLessons as lessons,
  buildMixedSession,
  buildReviewSession,
  currentStreak,
  dayKey,
  emptyProgress,
  isDue,
  nowMs,
  parseProgress,
  recordAnswer,
  REVIEW_SESSION_CAP,
  startMatchRound,
  startSession,
  weekDots,
  WEEKDAY_LABELS,
  type MatchRoundState,
  type MixedSession,
  type Progress,
  type ReviewSession,
  type Session,
} from "@/lib/networking-study/progress";
import { QUIZ_PROGRESS_EVENT, useRegisterImmersive } from "@/components/app-shell";

// Praline-style praise rotation for the correct feedback tray.
const PRAISE = ["Great job!", "Nice job!", "Excellent!", "Way to go!"];

export function NetworkingStudy() {
  const [progress, setProgress] = useState<Progress | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [review, setReview] = useState<ReviewSession | null>(null);
  const [mixed, setMixed] = useState<MixedSession | null>(null);
  const [sessionStartedAt, setSessionStartedAt] = useState(0);
  const [lockedTap, setLockedTap] = useState<{ id: string; nonce: number } | null>(null);
  // In-session (lesson/review/mixed, incl. complete screens) the shell
  // goes immersive: no prev/next footer, no page padding peek.
  useRegisterImmersive(!!(session || review || mixed));

  useEffect(() => {
    let loaded = emptyProgress;
    try {
      loaded = parseProgress(window.localStorage.getItem(storageKey));
    } catch {
      loaded = emptyProgress;
    }
    queueMicrotask(() => setProgress(loaded));
  }, []);

  function save(next: Progress) {
    setProgress(next);
    try {
      saveProgressValue(storageKey, next);
    } catch {
      // Storage unavailable: progress lasts for this page view only.
    } finally {
      // Let the app shell's top bar refresh XP/study-days without a
      // navigation — even when the write failed (quota), so it never
      // sits stale against this page's in-memory progress.
      window.dispatchEvent(new Event(QUIZ_PROGRESS_EVENT));
    }
  }

  const totalQuestions = useMemo(
    () => lessons.reduce((sum, lesson) => sum + lesson.steps.filter((s) => s.kind === "question").length, 0),
    [],
  );

  if (!progress) return <p className="text-zinc-400">Loading your study path…</p>;

  const today = dayKey(new Date());
  const memory = progress.memory ?? {};
  const studyDays = progress.studyDays ?? [];
  const reviewableIds = new Set([
    ...lessons.flatMap((l) => l.steps.filter((st) => st.kind !== "teach").map((st) => st.id)),
    ...confusableScenarios.map((st) => st.id),
    ...scenarioQuestions.map((st) => st.id),
  ]);
  const dueCount = Object.entries(memory).filter(([id, entry]) => reviewableIds.has(id) && isDue(entry, today)).length;

  // Daily Quest: due-review completion first; fallback = complete 2 lessons.
  const quest = progress.quest && progress.quest.date === today ? progress.quest : { date: today, reviews: 0, lessons: 0 };
  const questGoalDue = dueCount > 0;
  const questGoal = questGoalDue
    ? `Clear today's review queue (${dueCount} item${dueCount === 1 ? "" : "s"} due${dueCount > REVIEW_SESSION_CAP ? `, ${REVIEW_SESSION_CAP} at a time` : ""})`
    : "Complete 2 lessons";
  const questProgress = questGoalDue ? Math.min(quest.reviews, dueCount) : Math.min(quest.lessons, 2);
  const weekDone = weekDots(studyDays, today);
  const streakDays = currentStreak(studyDays, today);

  function finishLesson(done: Session, nowMs: number) {
    const accuracy = done.answered === 0 ? 100 : Math.round((done.firstTryCorrect / done.answered) * 100);
    const prior = progress!.completed[done.lesson.id];
    // `nowMs` is passed from the click event handler so Date.now() is never
    // called during render (react-hooks/purity).
    const seconds = Math.max(1, Math.round((nowMs - sessionStartedAt) / 1000));
    save({
      completed: {
        ...progress!.completed,
        [done.lesson.id]: {
          xp: Math.max(prior?.xp ?? 0, done.xpEarned),
          accuracy: Math.max(prior?.accuracy ?? 0, accuracy),
        },
      },
      xp: progress!.xp + (prior ? 0 : done.xpEarned),
      bestStreak: Math.max(progress!.bestStreak, done.bestStreak),
      memory: progress!.memory,
      studyDays: studyDays.includes(today) ? studyDays : [...studyDays, today],
      quest: { date: today, reviews: quest.reviews, lessons: quest.lessons + 1 },
    });
    setSession({ ...done, finished: true, secondsElapsed: seconds });
  }

  function check() {
    if (!session) return;
    const step = session.queue[session.index];
    if (step.kind !== "question" || session.selected === null || session.checked) return;
    const correct = session.selected === step.correct;
    const isRetry = session.retriedIds.includes(step.id);
    setSession({
      ...session,
      checked: true,
      wasCorrect: correct,
      hearts: correct ? session.hearts : Math.max(0, session.hearts - 1),
      streak: correct ? session.streak + 1 : 0,
      bestStreak: Math.max(session.bestStreak, correct ? session.streak + 1 : session.streak),
      xpEarned: session.xpEarned + (correct ? (isRetry ? 5 : 10) : 0),
      answered: session.answered + (isRetry ? 0 : 1),
      firstTryCorrect: session.firstTryCorrect + (correct && !isRetry ? 1 : 0),
      missedIds: correct || isRetry ? session.missedIds : [...session.missedIds, step.id],
    });
    // Spaced retrieval: record the retrieval attempt for this question id.
    save({ ...progress!, memory: recordAnswer(memory, step.id, correct, today), studyDays: studyDays.includes(today) ? studyDays : [...studyDays, today] });
  }

  function reviewCheck() {
    if (!review) return;
    const step = review.steps[review.index];
    if (step.kind !== "question" || review.selected === null || review.checked) return;
    const correct = review.selected === step.correct;
    setReview({
      ...review,
      checked: true,
      wasCorrect: correct,
      hearts: correct ? review.hearts : Math.max(0, review.hearts - 1),
      streak: correct ? review.streak + 1 : 0,
      bestStreak: Math.max(review.bestStreak, correct ? review.streak + 1 : review.streak),
      xpEarned: review.xpEarned + (correct ? 10 : 0),
      answered: review.answered + 1,
      firstTryCorrect: review.firstTryCorrect + (correct ? 1 : 0),
    });
    save({ ...progress!, memory: recordAnswer(memory, step.id, correct, today), studyDays: studyDays.includes(today) ? studyDays : [...studyDays, today] });
  }

  function reviewAdvance() {
    if (!review) return;
    const step = review.steps[review.index];
    const steps = review.steps;
    if (step.kind === "match" && review.match?.done && (review.matchAttempts[step.id] ?? 0) > 0) {
      // Wrong attempts in a review round count as a miss for that round.
      save({ ...progress!, memory: recordAnswer(memory, step.id, false, today) });
    }
    const nextIndex = review.index + 1;
    const nextStep = nextIndex < steps.length ? steps[nextIndex] : null;
    const next: ReviewSession = {
      ...review,
      steps,
      index: nextIndex,
      selected: null,
      checked: false,
      wasCorrect: false,
      match: nextStep && nextStep.kind === "match" ? startMatchRound(nextStep) : null,
    };
    if (nextIndex >= steps.length) {
      // Clearing the review queue counts toward the Daily Quest.
      save({
        ...progress!,
        quest: { date: today, reviews: quest.reviews + steps.length, lessons: quest.lessons },
      });
      setReview({ ...next, finished: true });
    } else {
      setReview(next);
    }
  }

  // ── Task 7: mixed confusables session handlers ──

  // Check a confusable/scenario answer (same shape as a question).
  function mixedCheck() {
    if (!mixed) return;
    const step = mixed.steps[mixed.index];
    if ((step.kind !== "confusable" && step.kind !== "scenario") || mixed.selected === null || mixed.checked) return;
    const correct = mixed.selected === step.correct;
    setMixed({
      ...mixed,
      checked: true,
      wasCorrect: correct,
      hearts: correct ? mixed.hearts : Math.max(0, mixed.hearts - 1),
      streak: correct ? mixed.streak + 1 : 0,
      bestStreak: Math.max(mixed.bestStreak, correct ? mixed.streak + 1 : mixed.streak),
      xpEarned: mixed.xpEarned + (correct ? 10 : 0),
      answered: mixed.answered + 1,
      firstTryCorrect: mixed.firstTryCorrect + (correct ? 1 : 0),
      // Occasional "why?" elaboration prompt after answering (optional).
      whyPrompt: correct && (mixed.index + 1) % 3 === 0,
    });
    save({ ...progress!, memory: recordAnswer(memory, step.id, correct, today), studyDays: studyDays.includes(today) ? studyDays : [...studyDays, today] });
  }

  // Free-recall self-grade: "I got it" / "I missed it", then reveal.
  function mixedRecallGrade(grade: "got" | "missed") {
    if (!mixed) return;
    const step = mixed.steps[mixed.index];
    if (step.kind !== "recall") return;
    setMixed({ ...mixed, recallGraded: grade, revealed: true });
    // Wire into spaced scheduling like questions: a self-graded miss counts
    // as a retrieval miss for this card id.
    save({ ...progress!, memory: recordAnswer(memory, step.id, grade === "got", today), studyDays: studyDays.includes(today) ? studyDays : [...studyDays, today] });
  }

  // Reveal a recall card without self-grading (skippable).
  function mixedRecallReveal() {
    if (!mixed) return;
    setMixed({ ...mixed, revealed: true });
  }

  // "Why?" elaboration: optional text input, stored locally, skippable.
  function mixedWhy(text: string) {
    if (!mixed) return;
    setMixed({ ...mixed, whyText: text });
    try {
      const key = `${storageKey}:why`;
      let current: unknown = {};
      try {
        current = JSON.parse(window.localStorage.getItem(key) ?? "{}");
      } catch {
        // Replace malformed data with a valid one-answer map.
      }
      saveProgressValue(key, setObjectEntry(current, mixed.steps[mixed.index].id, text));
    } catch {
      // Storage unavailable: skip silently.
    }
  }

  function mixedAdvance() {
    if (!mixed) return;
    const nextIndex = mixed.index + 1;
    const next: MixedSession = {
      ...mixed,
      index: nextIndex,
      selected: null,
      checked: false,
      wasCorrect: false,
      recallText: "",
      recallGraded: null,
      revealed: false,
      whyPrompt: false,
      whyText: "",
    };
    if (nextIndex >= mixed.steps.length) {
      save({ ...progress!, quest: { date: today, reviews: quest.reviews + mixed.steps.length, lessons: quest.lessons } });
      setMixed({ ...next, finished: true });
    } else {
      setMixed(next);
    }
  }

  function matchPairId(cell: string): string {
    return cell.startsWith("def:") ? cell.slice(4) : cell;
  }

  function tapMatchCell(cell: string) {
    if (!session || session.match === null || session.match.done) return;
    const m = session.match;
    if (m.matched.includes(cell) || m.wrong.includes(cell)) return;
    // F26: tapping selected tile deselects; tapping another same-side tile
    // moves selection. Only opposite-column taps can form a pair.
    if (m.selected.includes(cell)) {
      setSession({ ...session, match: { ...m, selected: [] } });
      return;
    }
    if (m.selected.length === 1 && m.selected[0].startsWith("def:") === cell.startsWith("def:")) {
      setSession({ ...session, match: { ...m, selected: [cell] } });
      return;
    }
    const selected = [...m.selected, cell];
    if (selected.length < 2) {
      setSession({ ...session, match: { ...m, selected } });
      return;
    }
    const [a, b] = selected;
    if (matchPairId(a) === matchPairId(b)) {
      // Correct pair: both fade to dimmed/disabled, combo +1, +2 XP.
      setSession({
        ...session,
        match: { ...m, selected: [], matched: [...m.matched, a, b] },
        xpEarned: session.xpEarned + 2,
        streak: session.streak + 1,
        bestStreak: Math.max(session.bestStreak, session.streak + 1),
      });
      return;
    }
    // Wrong pair: both flash red + shake, then reset; streak resets and the
    // attempt is recorded so this round counts as missed later.
    setSession({
      ...session,
      match: { ...m, selected: [], wrong: [a, b] },
      matchAttempts: { ...session.matchAttempts, [m.stepId]: (session.matchAttempts[m.stepId] ?? 0) + 1 },
      streak: 0,
    });
  }

  function tapReviewMatchCell(cell: string) {
    if (!review || review.match === null || review.match.done) return;
    const m = review.match;
    if (m.matched.includes(cell) || m.wrong.includes(cell)) return;
    // F26: tapping selected tile deselects; tapping another same-side tile
    // moves selection. Only opposite-column taps can form a pair.
    if (m.selected.includes(cell)) {
      setReview({ ...review, match: { ...m, selected: [] } });
      return;
    }
    if (m.selected.length === 1 && m.selected[0].startsWith("def:") === cell.startsWith("def:")) {
      setReview({ ...review, match: { ...m, selected: [cell] } });
      return;
    }
    const selected = [...m.selected, cell];
    if (selected.length < 2) {
      setReview({ ...review, match: { ...m, selected } });
      return;
    }
    const [a, b] = selected;
    if (matchPairId(a) === matchPairId(b)) {
      setReview({
        ...review,
        match: { ...m, selected: [], matched: [...m.matched, a, b] },
        xpEarned: review.xpEarned + 2,
        streak: review.streak + 1,
        bestStreak: Math.max(review.bestStreak, review.streak + 1),
      });
      return;
    }
    setReview({
      ...review,
      match: { ...m, selected: [], wrong: [a, b] },
      matchAttempts: { ...review.matchAttempts, [m.stepId]: (review.matchAttempts[m.stepId] ?? 0) + 1 },
      streak: 0,
    });
  }

  function advance() {
    if (!session) return;
    const step = session.queue[session.index];
    let queue = session.queue;
    let retriedIds = session.retriedIds;
    let missedIds = session.missedIds;
    if (step.kind === "question") {
      // Missed questions come back once at the end of the lesson.
      if (session.checked && !session.wasCorrect && !session.retriedIds.includes(step.id)) {
        queue = [...queue, step];
        retriedIds = [...retriedIds, step.id];
      }
    } else if (step.kind === "match" && session.match?.done) {
      // A matching round with any wrong attempt counts as missed for retry /
      // spaced scheduling later (attempts are recorded in session state).
      if ((session.matchAttempts[step.id] ?? 0) > 0 && !missedIds.includes(step.id)) {
        missedIds = [...missedIds, step.id];
      }
    }
    const nextIndex = session.index + 1;
    const nextStep = nextIndex < queue.length ? queue[nextIndex] : null;
    const next: Session = {
      ...session,
      queue,
      retriedIds,
      missedIds,
      index: nextIndex,
      selected: null,
      checked: false,
      wasCorrect: false,
      // Initialize the next step's match round if it is a match step.
      match: nextStep && nextStep.kind === "match" ? startMatchRound(nextStep) : null,
    };
    if (nextIndex >= queue.length) finishLesson(next, nowMs());
    else setSession(next);
  }

  // Review complete screen. Must render before the in-session branch:
  // reviewAdvance sets index === steps.length when finished, so reading
  // steps[index] there is undefined and crashes the page (Dec 14 bug).
  if (review?.finished) {
    const accuracy = review.answered === 0 ? 100 : Math.round((review.firstTryCorrect / review.answered) * 100);
    return (
      <div className="net-canvas">
        <div className="net-complete-main">
          <h1 className="net-complete-headline">Review complete!</h1>
          <p className="net-complete-subtitle">Queue cleared — {review.steps.length} item{review.steps.length === 1 ? "" : "s"} reviewed</p>
          <div className="net-stat-row">
            <div className="net-stat-card xp">
              <div className="net-stat-band">Total XP</div>
              <div className="net-stat-value">⚡ {review.xpEarned}</div>
            </div>
            <div className="net-stat-card accuracy">
              <div className="net-stat-band">Accuracy</div>
              <div className="net-stat-value">◎ {accuracy}%</div>
            </div>
            <div className="net-stat-card time">
              <div className="net-stat-band">Best streak</div>
              <div className="net-stat-value">🔥 {review.bestStreak}</div>
            </div>
          </div>
          <div className="net-quest-card">
            <span className="net-quest-ribbon">Daily Quest</span>
            <p className="net-quest-goal">{questGoal}</p>
            <div className="net-quest-bar" role="progressbar" aria-valuenow={questProgress} aria-valuemin={0} aria-valuemax={questGoalDue ? dueCount : 2} aria-label="Daily quest progress">
              <div className="net-quest-fill" style={{ width: `${(questProgress / (questGoalDue ? dueCount : 2)) * 100}%` }} />
              <span className="net-quest-fraction">{questProgress}/{questGoalDue ? dueCount : 2}</span>
            </div>
            <div className="net-quest-streak">
              <span>🔥 {streakDays} day streak</span>
              <span className="net-week-dots" aria-label="This week's study days">
                {weekDone.map((done, i) => (
                  <span key={i} className={`net-week-dot ${done ? "done" : ""}`} aria-label={`${WEEKDAY_LABELS[i]}${done ? ": studied" : ""}`} />
                ))}
              </span>
            </div>
          </div>
        </div>
        <div className="net-bottom">
          <button type="button" className="net-btn blue" onClick={() => { save({ ...progress!, xp: progress!.xp + review.xpEarned, bestStreak: Math.max(progress!.bestStreak, review.bestStreak) }); setReview(null); }}>
            Claim XP
          </button>
        </div>
      </div>
    );
  }

  if (review) {
    const step = review.steps[review.index];
    const isMatch = step.kind === "match";
    const pct = Math.round((review.index / review.steps.length) * 100);
    const isQuestion = step.kind === "question";
    const showCombo = isQuestion && review.checked && review.wasCorrect && review.streak >= 3;
    return (
      <div className="net-canvas">
        <div className="net-topbar">
          <button type="button" className="net-close" aria-label="Exit review" onClick={() => setReview(null)}>
            ✕
          </button>
          <div
            className="net-progress-track"
            role="progressbar"
            aria-valuenow={pct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Review progress"
          >
            <div className={`net-progress-fill ${isMatch ? "yellow" : ""}`} style={{ width: `${pct}%` }}>
              <span className={`net-progress-stripe ${isMatch ? "yellow" : ""}`} aria-hidden="true" />
            </div>
          </div>
          <span className="net-hearts" aria-label={`${review.hearts} hearts left`}>
            ♥ {review.hearts}
          </span>
        </div>

        <div className="net-review-main">
          {step.kind === "question" ? (
            <>
              <p className="net-review-lesson">Review · {step.tag}</p>
              <h1 className="net-review-headline">{step.prompt}</h1>
              <div className="net-answer-cards">
                {step.choices.map((choice, i) => {
                  const isSelected = review.selected === i;
                  const isCorrect = i === step.correct;
                  const stateClass = review.checked
                    ? isCorrect
                      ? "correct"
                      : isSelected
                        ? "wrong"
                        : "dimmed"
                    : isSelected
                      ? "selected"
                      : "";
                  return (
                    <button
                      key={choice}
                      type="button"
                      disabled={review.checked}
                      aria-pressed={isSelected}
                      className={`net-answer-card ${stateClass}`}
                      onClick={() => setReview({ ...review, selected: i })}
                    >
                      {choice}
                    </button>
                  );
                })}
              </div>
            </>
          ) : step.kind === "match" ? (
            <MatchCard
              step={step}
              match={review.match}
              onTap={tapReviewMatchCell}
              onWrongReset={() =>
                setReview((s) => (s && s.match ? { ...s, match: { ...s.match, wrong: [] } } : s))
              }
            />
          ) : null}

          {showCombo && (
            <div className="net-combo-slot" aria-live="polite">
              <span className="net-combo">COMBO x{review.streak}</span>
            </div>
          )}
        </div>

        {step.kind === "question" ? (
          review.checked ? (
            <div
              className={`net-tray ${review.wasCorrect ? "correct" : "wrong"}`}
              role="status"
              aria-live="polite"
            >
              <p className={`net-tray-line1 ${review.wasCorrect ? "correct" : "wrong"}`}>
                {review.wasCorrect
                  ? `✓ ${PRAISE[review.index % PRAISE.length]}`
                  : "✕ Not quite"}
              </p>
              <p className={`net-tray-line2 ${review.wasCorrect ? "correct" : "wrong"}`}>
                {step.explain}
              </p>
              <button type="button" className="net-btn green" onClick={reviewAdvance}>
                Continue
              </button>
            </div>
          ) : (
            <div className="net-bottom">
              <button type="button" className="net-btn green" disabled={review.selected === null} onClick={reviewCheck}>
                Check
              </button>
            </div>
          )
        ) : review.match && review.match.done ? (
          <div className="net-tray correct" role="status" aria-live="polite">
            <p className="net-tray-line1 correct">✓ All pairs matched!</p>
            <p className="net-tray-line2 correct">
              +{review.match.matched.length / 2 * 2} XP from the pairs.
            </p>
            <button type="button" className="net-btn green" onClick={reviewAdvance}>
              Continue
            </button>
          </div>
        ) : (
          <div className="net-bottom">
            <button
              type="button"
              className="net-btn green"
              disabled={!review.match || review.match.matched.length < review.match.cells.length / 2}
              onClick={() =>
                setReview((s) => (s && s.match ? { ...s, match: { ...s.match, done: true } } : s))
              }
            >
              Match all 5 pairs
            </button>
          </div>
        )}
      </div>
    );
  }

  // Mixed complete screen — same finished-before-index rule as review:
  // mixedAdvance sets index === steps.length when finished.
  if (mixed?.finished) {
    const accuracy = mixed.answered === 0 ? 100 : Math.round((mixed.firstTryCorrect / mixed.answered) * 100);
    return (
      <div className="net-canvas">
        <div className="net-complete-main">
          <h1 className="net-complete-headline">Mixed review complete!</h1>
          <p className="net-complete-subtitle">Confusables cleared — {mixed.steps.length} items</p>
          <div className="net-stat-row">
            <div className="net-stat-card xp">
              <div className="net-stat-band">Total XP</div>
              <div className="net-stat-value">⚡ {mixed.xpEarned}</div>
            </div>
            <div className="net-stat-card accuracy">
              <div className="net-stat-band">Accuracy</div>
              <div className="net-stat-value">◎ {accuracy}%</div>
            </div>
            <div className="net-stat-card time">
              <div className="net-stat-band">Best streak</div>
              <div className="net-stat-value">🔥 {mixed.bestStreak}</div>
            </div>
          </div>
        </div>
        <div className="net-bottom">
          <button type="button" className="net-btn blue" onClick={() => { save({ ...progress!, xp: progress!.xp + mixed.xpEarned, bestStreak: Math.max(progress!.bestStreak, mixed.bestStreak) }); setMixed(null); }}>
            Claim XP
          </button>
        </div>
      </div>
    );
  }

  // ── Task 7: mixed confusables session render ──
  if (mixed) {
    const step = mixed.steps[mixed.index];
    const pct = Math.round((mixed.index / mixed.steps.length) * 100);
    const isConfusable = step.kind === "confusable";
    const isScenario = step.kind === "scenario";
    const isRecall = step.kind === "recall";
    const showCombo = (isConfusable || isScenario) && mixed.checked && mixed.wasCorrect && mixed.streak >= 3;
    return (
      <div className="net-canvas">
        <div className="net-topbar">
          <button type="button" className="net-close" aria-label="Exit mixed review" onClick={() => setMixed(null)}>
            ✕
          </button>
          <div
            className="net-progress-track"
            role="progressbar"
            aria-valuenow={pct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Mixed review progress"
          >
            <div className="net-progress-fill" style={{ width: `${pct}%` }}>
              <span className="net-progress-stripe" aria-hidden="true" />
            </div>
          </div>
          <span className="net-hearts" aria-label={`${mixed.hearts} hearts left`}>
            ♥ {mixed.hearts}
          </span>
        </div>

        <div className="net-main">
          <p className="net-review-lesson">Mixed review · {isConfusable || isScenario || isRecall ? step.tag : ""}</p>
          {isConfusable ? (
            <h1 className="net-review-headline">{step.scenario}</h1>
          ) : isScenario ? (
            <h1 className="net-review-headline">{step.prompt}</h1>
          ) : isRecall ? (
            <h1 className="net-review-headline">{step.prompt}</h1>
          ) : null}

          {(isConfusable || isScenario) ? (
            <div className="net-answer-cards">
              {step.choices.map((choice, i) => {
                const isSelected = mixed.selected === i;
                const isCorrect = i === step.correct;
                const stateClass = mixed.checked
                  ? isCorrect
                    ? "correct"
                    : isSelected
                      ? "wrong"
                      : "dimmed"
                  : isSelected
                    ? "selected"
                    : "";
                return (
                  <button
                    key={choice}
                    type="button"
                    disabled={mixed.checked}
                    aria-pressed={isSelected}
                    className={`net-answer-card ${stateClass}`}
                    onClick={() => setMixed({ ...mixed, selected: i })}
                  >
                    {choice}
                  </button>
                );
              })}
            </div>
          ) : isRecall ? (
            <div className="net-recall">
              {!mixed.revealed ? (
                <>
                  <textarea
                    className="net-recall-input"
                    value={mixed.recallText}
                    onChange={(e) => setMixed({ ...mixed, recallText: e.target.value })}
                    placeholder="Type what you remember (or say it out loud)…"
                    aria-label="Your recalled answer"
                  />
                  <div className="net-recall-grade">
                    <button type="button" className="net-btn green" onClick={() => mixedRecallGrade("got")}>
                      I got it
                    </button>
                    <button type="button" className="net-btn blue" onClick={() => mixedRecallGrade("missed")}>
                      I missed it
                    </button>
                    <button type="button" className="net-recall-skip" onClick={mixedRecallReveal}>
                      Skip
                    </button>
                  </div>
                </>
              ) : (
                <div className="net-recall-reveal">
                  <p className="net-recall-answer">{step.answer}</p>
                  <p className="net-recall-explain">{step.explain}</p>
                </div>
              )}
            </div>
          ) : null}

          {showCombo && (
            <div className="net-combo-slot" aria-live="polite">
              <span className="net-combo">COMBO x{mixed.streak}</span>
            </div>
          )}
        </div>

        {(isConfusable || isScenario) ? (
          mixed.checked ? (
            <div className={`net-tray ${mixed.wasCorrect ? "correct" : "wrong"}`} role="status" aria-live="polite">
              <p className={`net-tray-line1 ${mixed.wasCorrect ? "correct" : "wrong"}`}>
                {mixed.wasCorrect ? `✓ ${PRAISE[mixed.index % PRAISE.length]}` : "✕ Not quite"}
              </p>
              <p className={`net-tray-line2 ${mixed.wasCorrect ? "correct" : "wrong"}`}>{step.explain}</p>
              {mixed.whyPrompt && (
                <div className="net-why">
                  <label htmlFor="net-why-input">Why do you think so? (optional)</label>
                  <input
                    id="net-why-input"
                    className="net-why-input"
                    value={mixed.whyText}
                    onChange={(e) => mixedWhy(e.target.value)}
                    placeholder="Elaborate…"
                  />
                </div>
              )}
              <button type="button" className="net-btn green" onClick={mixedAdvance}>
                Continue
              </button>
            </div>
          ) : (
            <div className="net-bottom">
              <button type="button" className="net-btn green" disabled={mixed.selected === null} onClick={mixedCheck}>
                Check
              </button>
            </div>
          )
        ) : isRecall && mixed.revealed ? (
          <div className="net-bottom">
            <button type="button" className="net-btn green" onClick={mixedAdvance}>
              Continue
            </button>
          </div>
        ) : null}
      </div>
    );
  }

  // Teach-back (§9 stretch): optional end-of-lesson "explain it in your own
  // words" prompt appended to the complete screen. Stored in localStorage per
  // lesson, skippable, never blocks — Claim XP works with or without text.
  if (session?.finished) {
    const { lesson } = session;
    const accuracy = session.answered === 0 ? 100 : Math.round((session.firstTryCorrect / session.answered) * 100);
    const seconds = session.secondsElapsed;
    const timeLabel = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
    const savedTeachBack = progress?.teachBack?.[lesson.id] ?? "";
    return (
      <div className="net-canvas">
        <div className="net-complete-main">
          <h1 className="net-complete-headline">You&apos;re a learner!</h1>
          <p className="net-complete-subtitle">Lesson complete — {lesson.title}</p>
          <div className="net-stat-row">
            <div className="net-stat-card xp">
              <div className="net-stat-band">Total XP</div>
              <div className="net-stat-value">⚡ {session.xpEarned}</div>
            </div>
            <div className="net-stat-card accuracy">
              <div className="net-stat-band">Accuracy</div>
              <div className="net-stat-value">◎ {accuracy}%</div>
            </div>
            <div className="net-stat-card time">
              <div className="net-stat-band">Time</div>
              <div className="net-stat-value">◷ {timeLabel}</div>
            </div>
          </div>
          <div className="net-quest-card">
            <span className="net-quest-ribbon">Daily Quest</span>
            <p className="net-quest-goal">{questGoal}</p>
            <div className="net-quest-bar" role="progressbar" aria-valuenow={questProgress} aria-valuemin={0} aria-valuemax={questGoalDue ? dueCount : 2} aria-label="Daily quest progress">
              <div className="net-quest-fill" style={{ width: `${(questProgress / (questGoalDue ? dueCount : 2)) * 100}%` }} />
              <span className="net-quest-fraction">{questProgress}/{questGoalDue ? dueCount : 2}</span>
            </div>
            <div className="net-quest-streak">
              <span>🔥 {streakDays} day streak</span>
              <span className="net-week-dots" aria-label="This week's study days">
                {weekDone.map((done, i) => (
                  <span key={i} className={`net-week-dot ${done ? "done" : ""}`} aria-label={`${WEEKDAY_LABELS[i]}${done ? ": studied" : ""}`} />
                ))}
              </span>
            </div>
          </div>
          <label className="net-teachback-label" htmlFor="net-teachback">
            Explain it in your own words (optional)
          </label>
          <textarea
            id="net-teachback"
            className="net-teachback-input"
            value={savedTeachBack}
            placeholder="SSE pushes from the server; WebSocket talks back…"
            onChange={(e) =>
              save({ ...progress!, teachBack: { ...(progress?.teachBack ?? {}), [lesson.id]: e.target.value } })
            }
          />
          <p className="net-teachback-hint">Saved locally. Skippable — it never blocks your XP.</p>
        </div>
        <div className="net-bottom">
          <button type="button" className="net-btn blue" onClick={() => setSession(null)}>
            Claim XP
          </button>
        </div>
      </div>
    );
  }

  if (session) {
    const step = session.queue[session.index];
    const isMatch = step.kind === "match";
    const pct = Math.round((session.index / session.queue.length) * 100);
    const isQuestion = step.kind === "question";
    const showCombo = isQuestion && session.checked && session.wasCorrect && session.streak >= 3;
    return (
      <div className="net-canvas">
        {/* Top bar: ✕ close · progress bar · hearts (hearts are cosmetic) */}
        <div className="net-topbar">
          <button type="button" className="net-close" aria-label="Exit lesson" onClick={() => setSession(null)}>
            ✕
          </button>
          <div
            className="net-progress-track"
            role="progressbar"
            aria-valuenow={pct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Lesson progress"
          >
            <div className={`net-progress-fill ${isMatch ? "yellow" : ""}`} style={{ width: `${pct}%` }}>
              <span className={`net-progress-stripe ${isMatch ? "yellow" : ""}`} aria-hidden="true" />
            </div>
          </div>
          <span className="net-hearts" aria-label={`${session.hearts} hearts left`}>
            ♥ {session.hearts}
          </span>
        </div>

        <div className="net-main">
          <p
            style={{
              fontSize: 12,
              fontWeight: 700,
              letterSpacing: 1,
              textTransform: "uppercase",
              color: "#afafaf",
              margin: "12px 0 0",
            }}
          >
            {session.lesson.unit} · {session.lesson.title}
            {isQuestion && session.retriedIds.includes(step.id) ? " · Retry" : ""}
          </p>

          {step.kind === "teach" ? (
            <TeachCard step={step} />
          ) : step.kind === "match" ? (
            <MatchCard
              step={step}
              match={session.match}
              onTap={tapMatchCell}
              onWrongReset={() =>
                setSession((s) => (s && s.match ? { ...s, match: { ...s.match, wrong: [] } } : s))
              }
            />
          ) : step.kind === "question" ? (
            <QuestionCard
              step={step}
              selected={session.selected}
              checked={session.checked}
              onSelect={(i) => setSession({ ...session, selected: i })}
            />
          ) : null}

          {showCombo && (
            <div className="net-combo-slot" aria-live="polite">
              <span className="net-combo">COMBO x{session.streak}</span>
            </div>
          )}
        </div>

        {/* Pinned bottom action area */}
        {step.kind === "teach" ? (
          <div className="net-bottom">
            <button type="button" className="net-btn green" onClick={advance}>
              Got it — continue
            </button>
          </div>
        ) : isMatch ? (
          session.match && session.match.done ? (
            <div className="net-tray correct" role="status" aria-live="polite">
              <p className="net-tray-line1 correct">✓ All pairs matched!</p>
              <p className="net-tray-line2 correct">
                +{session.match.matched.length / 2 * 2} XP from the pairs — plus every correct pair kept your combo going.
              </p>
              <button type="button" className="net-btn green" onClick={advance}>
                Continue
              </button>
            </div>
          ) : (
            <div className="net-bottom">
              <button
                type="button"
                className="net-btn green"
                disabled={!session.match || session.match.matched.length < session.match.cells.length / 2}
                onClick={() =>
                  setSession((s) => (s && s.match ? { ...s, match: { ...s.match, done: true } } : s))
                }
              >
                Match all 5 pairs
              </button>
            </div>
          )
        ) : !session.checked ? (
          <div className="net-bottom">
            <button type="button" className="net-btn green" disabled={session.selected === null} onClick={check}>
              Check
            </button>
          </div>
        ) : (
          <div
            className={`net-tray ${session.wasCorrect ? "correct" : "wrong"}`}
            role="status"
            aria-live="polite"
          >
            <p className={`net-tray-line1 ${session.wasCorrect ? "correct" : "wrong"}`}>
              {session.wasCorrect
                ? `✓ ${PRAISE[session.index % PRAISE.length]}`
                : "✕ Not quite"}
            </p>
            <p className={`net-tray-line2 ${session.wasCorrect ? "correct" : "wrong"}`}>
              {step.explain}
            </p>
            <button type="button" className="net-btn green" onClick={advance}>
              Continue
            </button>
          </div>
        )}
      </div>
    );
  }

  // ── Path view: Daily Quest card, Review-due card, chunky lesson cards.
  const recommendedId = lessons.find((l) => !progress.completed[l.id])?.id ?? null;
  return (
    <div className="net-path">
      <div className="net-path-heading">
        <h1>System Design</h1>
        <p>One path: networking lessons + {flashCardCount} flash cards. {totalQuestions} questions total, missed ones come back.</p>
      </div>

      {dueCount > 0 && (
        <div className="net-review-card">
          <p>📚 {dueCount} review{dueCount === 1 ? "" : "s"} due{dueCount > REVIEW_SESSION_CAP ? ` — ${REVIEW_SESSION_CAP} at a time, most overdue first` : ""}</p>
          <button
            type="button"
            className="net-btn blue"
            onClick={() => {
              const s = buildReviewSession(memory, today);
              if (s) {
                setSessionStartedAt(nowMs());
                setReview(s);
              }
            }}
          >
            Start review
          </button>
        </div>
      )}

      {/* Task 7: mixed confusables review, always reachable from the path. */}
      <div className="net-review-card">
        <p>🧩 Mixed review — SSE vs WebSocket vs REST vs GraphQL</p>
        <button type="button" className="net-btn blue" onClick={() => setMixed(buildMixedSession())}>
          Mixed review
        </button>
      </div>

      <div className="net-quest-card">
        <span className="net-quest-ribbon">Daily Quest</span>
        <p className="net-quest-goal">{questGoal}</p>
        <div className="net-quest-bar" role="progressbar" aria-valuenow={questProgress} aria-valuemin={0} aria-valuemax={questGoalDue ? dueCount : 2} aria-label="Daily quest progress">
          <div className="net-quest-fill" style={{ width: `${(questProgress / (questGoalDue ? dueCount : 2)) * 100}%` }} />
          <span className="net-quest-fraction">{questProgress}/{questGoalDue ? dueCount : 2}</span>
        </div>
        <div className="net-quest-streak">
          <span>🔥 {streakDays} day streak</span>
          <span className="net-week-dots" aria-label="This week's study days">
            {weekDone.map((done, i) => (
              <span key={i} className={`net-week-dot ${done ? "done" : ""}`} aria-label={`${WEEKDAY_LABELS[i]}${done ? ": studied" : ""}`} />
            ))}
          </span>
        </div>
      </div>

      <ol className="space-y-4" style={{ listStyle: "none", padding: 0 }}>
        {lessons.map((lesson, i) => {
          const done = progress.completed[lesson.id];
          const unlocked = i === 0 || !!progress.completed[lessons[i - 1].id] || !!done;
          const isRecommended = lesson.id === recommendedId && unlocked;
          return (
            <li key={lesson.id}>
              <button
                type="button"
                aria-disabled={!unlocked || undefined}
                aria-label={unlocked ? undefined : `${lesson.title} (locked — finish "${lessons[i - 1].title}" to unlock)`}
                onClick={() => {
                  if (!unlocked) {
                    setLockedTap({ id: lesson.id, nonce: Date.now() });
                    return;
                  }
                  setLockedTap(null);
                  setSessionStartedAt(nowMs());
                  setSession(startSession(lesson));
                }}
                className={`net-lesson-card${!unlocked && lockedTap?.id === lesson.id ? " locked-shake" : ""}`}
                key={!unlocked && lockedTap?.id === lesson.id ? lockedTap.nonce : lesson.id}
                style={unlocked ? undefined : { opacity: 0.55, cursor: "not-allowed" }}
              >
                {isRecommended && <span className="net-ribbon">Recommended</span>}
                <span className="net-lesson-title">
                  {done ? <span className="net-lesson-check">✓ </span> : !unlocked ? <span aria-hidden="true">🔒 </span> : null}
                  {lesson.title}
                </span>
                <span className="net-lesson-subtitle">{lesson.subtitle}</span>
                <span className="net-lesson-meta">
                  {done
                    ? `Completed · best accuracy ${done.accuracy}% · tap to practice again`
                    : unlocked
                      ? `${lesson.steps.filter((s) => s.kind === "question").length} questions · tap to start`
                      : `Finish "${lessons[i - 1].title}" to unlock`}
                </span>
                {!unlocked && lockedTap?.id === lesson.id && (
                  <span role="status" aria-live="polite" className="net-lesson-meta" style={{ color: "#b45309", fontWeight: 700 }}>
                    🔒 Locked — finish &ldquo;{lessons[i - 1].title}&rdquo; first, then this opens.
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ol>

      <p className="text-center text-sm" style={{ color: "#afafaf" }}>
        Built from the verbatim Dec 14, 2026 conversation saved in{" "}
        <code>system-design/networking-sse-websocket/conversation-2026-12-14.md</code>.
      </p>
    </div>
  );
}

// Original robot character (~38px) — inline SVG, no Duolingo assets, never an owl.
function RobotBot() {
  return (
    <svg className="net-robot" width="38" height="38" viewBox="0 0 38 38" aria-hidden="true">
      <rect x="9" y="14" width="20" height="16" rx="4" fill="#1cb0f6" />
      <rect x="13" y="18" width="12" height="5" rx="2" fill="#ddf4ff" />
      <circle cx="16" cy="20.5" r="1.2" fill="#1899d6" />
      <circle cx="22" cy="20.5" r="1.2" fill="#1899d6" />
      <rect x="17" y="9" width="4" height="5" rx="2" fill="#1cb0f6" />
      <circle cx="19" cy="8" r="2.4" fill="#58cc02" />
      <rect x="5" y="18" width="4" height="8" rx="2" fill="#1899d6" />
      <rect x="29" y="18" width="4" height="8" rx="2" fill="#1899d6" />
    </svg>
  );
}

// Dual-coding arrow diagrams: one-way SSE, two-way WebSocket, handshake,
// TCP handshake, layer stack. Rendered as styled arrow rows from the lesson's
// own diagram text.
function Diagram({ lines }: { lines: string[] }) {
  return (
    <div className="net-diagram" role="img" aria-label="Protocol diagram">
      {lines.map((line, i) => (
        <div key={i}>{line}</div>
      ))}
    </div>
  );
}

function TeachCard({ step }: { step: StudyStep & { kind: "teach" } }) {
  // First exposure of the concept gets the purple ✦ NEW CONCEPT label.
  const lines = step.diagram.split("\n");
  return (
    <section className="net-teach-section">
      <p className="net-new-concept">✦ New concept</p>
      <h1 className="net-teach-headline">{step.title}</h1>
      <div className="net-robot-bubble">
        <RobotBot />
        <div className="net-bubble-text">{step.body}</div>
      </div>
      <Diagram lines={lines} />
    </section>
  );
}

function QuestionCard({
  step,
  selected,
  checked,
  onSelect,
}: {
  step: QuestionStep;
  selected: number | null;
  checked: boolean;
  onSelect: (index: number) => void;
}) {
  return (
    <section className="net-question-section">
      <p className="net-question-tag">{step.tag}</p>
      <h1 className="net-question-headline">{step.prompt}</h1>
      <div className="net-answer-cards">
        {step.choices.map((choice, i) => {
          const isSelected = selected === i;
          const isCorrect = i === step.correct;
          const stateClass = checked
            ? isCorrect
              ? "correct"
              : isSelected
                ? "wrong"
                : "dimmed"
            : isSelected
              ? "selected"
              : "";
          return (
            <button
              key={choice}
              type="button"
              disabled={checked}
              aria-pressed={isSelected}
              className={`net-answer-card ${stateClass}`}
              onClick={() => onSelect(i)}
            >
              {choice}
            </button>
          );
        })}
      </div>
    </section>
  );
}

// Matching pairs round: tap a term and a definition (either order). Correct
// pairs fade to dimmed/disabled; wrong pairs flash red + shake, then reset.
function MatchCard({
  step,
  match,
  onTap,
  onWrongReset,
}: {
  step: MatchStep;
  match: MatchRoundState | null;
  onTap: (cell: string) => void;
  onWrongReset: () => void;
}) {
  const wrongKey = match ? match.wrong.join("|") : "";
  // Wrong pair: flash red + shake for 300ms, then reset both cells to default.
  useEffect(() => {
    if (!match || match.wrong.length === 0) return;
    const t = window.setTimeout(onWrongReset, 300);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wrongKey]);

  if (!match) return null;
  const pairOf = (cell: string) => (cell.startsWith("def:") ? cell.slice(4) : cell);
  const textOf = (cell: string) => {
    const pair = step.pairs.find((p) => p.id === pairOf(cell));
    return pair ? (cell.startsWith("def:") ? pair.definition : pair.term) : "";
  };
  return (
    <section className="net-match-section">
      <h1 className="net-question-headline">Tap the matching pairs</h1>
      <div className="net-match-grid">
        {match.cells.map((cell) => {
          const stateClass = match.matched.includes(cell)
            ? "matched"
            : match.wrong.includes(cell)
              ? "wrong"
              : match.selected.includes(cell)
                ? "selected"
                : "";
          return (
            <button
              key={cell}
              type="button"
              disabled={match.matched.includes(cell)}
              aria-pressed={match.selected.includes(cell)}
              className={`net-match-card ${stateClass}`}
              onClick={() => onTap(cell)}
            >
              {textOf(cell)}
            </button>
          );
        })}
      </div>
    </section>
  );
}