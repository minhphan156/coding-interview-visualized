"use client";

// Duolingo-inspired study path for the networking conversation saved in
// system-design/networking-sse-websocket/conversation-2026-12-14.md.
// Original design only — no Duolingo assets or branding. Progress is kept in
// browser localStorage (static export, no API routes).

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { lessons, storageKey, type Lesson, type QuestionStep, type StudyStep } from "@/lib/networking-study/lessons";

type Progress = {
  completed: Record<string, { xp: number; accuracy: number }>;
  xp: number;
  bestStreak: number;
};

const emptyProgress: Progress = { completed: {}, xp: 0, bestStreak: 0 };

function parseProgress(raw: string | null): Progress {
  if (!raw) return emptyProgress;
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object") return emptyProgress;
    const p = value as Partial<Progress>;
    return {
      completed: p.completed && typeof p.completed === "object" ? p.completed : {},
      xp: typeof p.xp === "number" ? p.xp : 0,
      bestStreak: typeof p.bestStreak === "number" ? p.bestStreak : 0,
    };
  } catch {
    return emptyProgress;
  }
}

type Session = {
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
};

function startSession(lesson: Lesson): Session {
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
  };
}

const chunky =
  "rounded-2xl border-2 border-b-4 px-4 py-3 text-left text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-300 disabled:cursor-not-allowed disabled:opacity-60";

export function NetworkingStudy() {
  const [progress, setProgress] = useState<Progress | null>(null);
  const [session, setSession] = useState<Session | null>(null);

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
      window.localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // Storage unavailable: progress lasts for this page view only.
    }
  }

  const totalQuestions = useMemo(
    () => lessons.reduce((sum, lesson) => sum + lesson.steps.filter((s) => s.kind === "question").length, 0),
    [],
  );

  if (!progress) return <p className="text-zinc-400">Loading your study path…</p>;

  const completedCount = lessons.filter((lesson) => progress.completed[lesson.id]).length;

  function finishLesson(done: Session) {
    const accuracy = done.answered === 0 ? 100 : Math.round((done.firstTryCorrect / done.answered) * 100);
    const prior = progress!.completed[done.lesson.id];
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
    });
    setSession({ ...done, finished: true });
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
  }

  function advance() {
    if (!session) return;
    const step = session.queue[session.index];
    let queue = session.queue;
    let retriedIds = session.retriedIds;
    // Missed questions come back once at the end of the lesson.
    if (step.kind === "question" && session.checked && !session.wasCorrect && !session.retriedIds.includes(step.id)) {
      queue = [...queue, step];
      retriedIds = [...retriedIds, step.id];
    }
    const nextIndex = session.index + 1;
    const next: Session = {
      ...session,
      queue,
      retriedIds,
      index: nextIndex,
      selected: null,
      checked: false,
      wasCorrect: false,
    };
    if (nextIndex >= queue.length) finishLesson(next);
    else setSession(next);
  }

  if (session?.finished) {
    const { lesson } = session;
    const accuracy = session.answered === 0 ? 100 : Math.round((session.firstTryCorrect / session.answered) * 100);
    const lessonIndex = lessons.findIndex((l) => l.id === lesson.id);
    const nextLesson = lessons[lessonIndex + 1];
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="rounded-3xl border-2 border-b-8 border-emerald-500/60 bg-zinc-900/70 p-6 text-center sm:p-10">
          <p className="text-5xl" aria-hidden="true">🏆</p>
          <h1 className="mt-4 text-3xl font-bold">Lesson complete!</h1>
          <p className="mt-2 text-zinc-400">{lesson.unit} · {lesson.title}</p>
          <div className="mt-6 grid grid-cols-3 gap-3 text-center">
            <div className="rounded-2xl border-2 border-amber-400/50 bg-zinc-900 p-3">
              <p className="text-xs font-bold tracking-widest text-amber-300 uppercase">XP earned</p>
              <p className="mt-1 text-2xl font-bold">⚡ {session.xpEarned}</p>
            </div>
            <div className="rounded-2xl border-2 border-emerald-400/50 bg-zinc-900 p-3">
              <p className="text-xs font-bold tracking-widest text-emerald-300 uppercase">Accuracy</p>
              <p className="mt-1 text-2xl font-bold">{accuracy}%</p>
            </div>
            <div className="rounded-2xl border-2 border-orange-400/50 bg-zinc-900 p-3">
              <p className="text-xs font-bold tracking-widest text-orange-300 uppercase">Best streak</p>
              <p className="mt-1 text-2xl font-bold">🔥 {session.bestStreak}</p>
            </div>
          </div>
          <div className="mt-6 rounded-2xl bg-zinc-800/70 p-4 text-left">
            <h2 className="font-semibold">Recap</h2>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-zinc-300">
              {lesson.recap.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {nextLesson && (
              <button
                type="button"
                className="rounded-2xl border-b-4 border-emerald-700 bg-emerald-500 px-6 py-3 font-bold text-emerald-950 transition hover:bg-emerald-400 focus-visible:outline-2 focus-visible:outline-offset-2"
                onClick={() => setSession(startSession(nextLesson))}
              >
                Next lesson →
              </button>
            )}
            <button
              type="button"
              className={`${chunky} border-zinc-700 bg-zinc-900 hover:border-violet-400`}
              onClick={() => setSession(startSession(lesson))}
            >
              Practice again
            </button>
            <button
              type="button"
              className={`${chunky} border-zinc-700 bg-zinc-900 hover:border-violet-400`}
              onClick={() => setSession(null)}
            >
              Back to path
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (session) {
    const step = session.queue[session.index];
    const pct = Math.round((session.index / session.queue.length) * 100);
    return (
      <div className="mx-auto max-w-2xl space-y-5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            aria-label="Quit lesson"
            className="rounded-full border-2 border-zinc-700 px-3 py-1 text-sm text-zinc-300 transition hover:border-violet-400 focus-visible:outline-2 focus-visible:outline-offset-2"
            onClick={() => setSession(null)}
          >
            ✕
          </button>
          <div
            className="h-4 flex-1 overflow-hidden rounded-full bg-zinc-800"
            role="progressbar"
            aria-valuenow={pct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Lesson progress"
          >
            <div className="h-full rounded-full bg-emerald-400 transition-all duration-300" style={{ width: `${pct}%` }} />
          </div>
          <span className="text-sm font-bold whitespace-nowrap" aria-label={`${session.hearts} hearts left`}>
            ❤️ {session.hearts}
          </span>
          <span className="text-sm font-bold whitespace-nowrap" aria-label={`Streak ${session.streak}`}>
            🔥 {session.streak}
          </span>
          <span className="text-sm font-bold whitespace-nowrap text-amber-300" aria-label={`${session.xpEarned} XP earned`}>
            ⚡ {session.xpEarned}
          </span>
        </div>

        <p className="text-xs font-bold tracking-widest text-violet-300 uppercase">
          {session.lesson.unit} · {session.lesson.title}
          {step.kind === "question" && session.retriedIds.includes(step.id) ? " · Retry" : ""}
        </p>

        {step.kind === "teach" ? (
          <section className="space-y-4 rounded-3xl border-2 border-b-8 border-violet-500/50 bg-zinc-900/70 p-6 sm:p-8">
            <p className="text-xs font-bold tracking-widest text-violet-300 uppercase">New concept</p>
            <h1 className="text-2xl font-bold sm:text-3xl">{step.title}</h1>
            <p className="leading-relaxed text-zinc-300">{step.body}</p>
            <pre className="overflow-x-auto rounded-2xl bg-zinc-950/80 p-4 font-mono text-sm leading-relaxed text-emerald-200">{step.diagram}</pre>
          </section>
        ) : (
          <QuestionCard
            step={step}
            selected={session.selected}
            checked={session.checked}
            wasCorrect={session.wasCorrect}
            onSelect={(i) => setSession({ ...session, selected: i })}
          />
        )}

        {step.kind === "teach" ? (
          <button
            type="button"
            className="w-full rounded-2xl border-b-4 border-emerald-700 bg-emerald-500 px-6 py-4 text-base font-bold tracking-wide text-emerald-950 uppercase transition hover:bg-emerald-400 focus-visible:outline-2 focus-visible:outline-offset-2"
            onClick={advance}
          >
            Got it — continue
          </button>
        ) : !session.checked ? (
          <button
            type="button"
            disabled={session.selected === null}
            className="w-full rounded-2xl border-b-4 border-emerald-700 bg-emerald-500 px-6 py-4 text-base font-bold tracking-wide text-emerald-950 uppercase transition hover:bg-emerald-400 focus-visible:outline-2 focus-visible:outline-offset-2 disabled:border-zinc-700 disabled:bg-zinc-800 disabled:text-zinc-500"
            onClick={check}
          >
            Check
          </button>
        ) : (
          <div
            role="status"
            aria-live="polite"
            className={`rounded-3xl border-2 border-b-8 p-5 ${
              session.wasCorrect
                ? "border-emerald-500/60 bg-emerald-950/60"
                : "border-rose-500/60 bg-rose-950/60"
            }`}
          >
            <p className={`text-lg font-bold ${session.wasCorrect ? "text-emerald-300" : "text-rose-300"}`}>
              {session.wasCorrect ? "✓ Correct! Nice work." : "✗ Not quite — this one will come back."}
            </p>
            <p className="mt-1 text-sm leading-relaxed text-zinc-200">{step.explain}</p>
            <button
              type="button"
              className={`mt-4 w-full rounded-2xl border-b-4 px-6 py-3 font-bold tracking-wide uppercase transition focus-visible:outline-2 focus-visible:outline-offset-2 ${
                session.wasCorrect
                  ? "border-emerald-700 bg-emerald-500 text-emerald-950 hover:bg-emerald-400"
                  : "border-rose-700 bg-rose-500 text-rose-950 hover:bg-rose-400"
              }`}
              onClick={advance}
            >
              Continue
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/" className="text-sm text-violet-300 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4">
          ← Problem library
        </Link>
        <div className="flex gap-4 text-sm font-bold">
          <span className="text-amber-300">⚡ {progress.xp} XP</span>
          <span className="text-orange-300">🔥 best streak {progress.bestStreak}</span>
          <span className="text-emerald-300">🏆 {completedCount}/{lessons.length} lessons</span>
        </div>
      </div>

      <div className="mx-auto max-w-2xl text-center">
        <p className="font-mono text-xs tracking-widest text-violet-300 uppercase">System design · Networking</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-balance sm:text-4xl">SSE vs WebSocket</h1>
        <p className="mt-3 text-zinc-400">
          Relearn the Dec 14 conversation in bite-size lessons: direction, trade-offs, the handshake,
          HTTPS/TLS/WSS, TCP underneath, and the layer map. {totalQuestions} questions, missed ones come
          back, progress stays in this browser.
        </p>
        <div className="mx-auto mt-5 h-4 max-w-md overflow-hidden rounded-full bg-zinc-800" role="progressbar" aria-valuenow={completedCount} aria-valuemin={0} aria-valuemax={lessons.length} aria-label="Lessons completed">
          <div
            className="h-full rounded-full bg-emerald-400 transition-all duration-300"
            style={{ width: `${(completedCount / lessons.length) * 100}%` }}
          />
        </div>
      </div>

      <ol className="mx-auto max-w-2xl space-y-4">
        {lessons.map((lesson, i) => {
          const done = progress.completed[lesson.id];
          const unlocked = i === 0 || !!progress.completed[lessons[i - 1].id] || !!done;
          const offset = ["sm:ml-0", "sm:ml-16", "sm:ml-32", "sm:ml-16"][i % 4];
          return (
            <li key={lesson.id} className={offset}>
              <button
                type="button"
                disabled={!unlocked}
                onClick={() => setSession(startSession(lesson))}
                className={`flex w-full items-center gap-4 rounded-3xl border-2 border-b-8 p-5 text-left transition focus-visible:outline-2 focus-visible:outline-offset-2 ${
                  done
                    ? "border-emerald-500/60 bg-zinc-900/70 hover:border-emerald-400"
                    : unlocked
                      ? "border-violet-500/60 bg-zinc-900/70 hover:border-violet-400"
                      : "border-zinc-800 bg-zinc-900/40 opacity-60"
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-full border-b-4 text-2xl font-bold ${
                    done
                      ? "border-emerald-700 bg-emerald-500 text-emerald-950"
                      : unlocked
                        ? "border-violet-700 bg-violet-500 text-violet-50"
                        : "border-zinc-700 bg-zinc-800 text-zinc-500"
                  }`}
                >
                  {done ? "✓" : unlocked ? i + 1 : "🔒"}
                </span>
                <span className="min-w-0">
                  <span className="block text-xs font-bold tracking-widest text-violet-300 uppercase">{lesson.unit}</span>
                  <span className="mt-0.5 block text-lg font-bold">{lesson.title}</span>
                  <span className="block text-sm text-zinc-400">{lesson.subtitle}</span>
                  <span className="mt-1 block text-xs text-zinc-500">
                    {done
                      ? `Completed · best accuracy ${done.accuracy}% · tap to practice again`
                      : unlocked
                        ? `${lesson.steps.filter((s) => s.kind === "question").length} questions · tap to start`
                        : "Finish the lesson above to unlock"}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>

      <p className="mx-auto max-w-2xl text-center text-sm text-zinc-500">
        Built from the verbatim Dec 14, 2026 conversation saved in{" "}
        <code className="text-zinc-400">system-design/networking-sse-websocket/conversation-2026-12-14.md</code>.
        Cards clarify simplifications from the spoken chat; the saved conversation is untouched.
      </p>
    </div>
  );
}

function QuestionCard({
  step,
  selected,
  checked,
  wasCorrect,
  onSelect,
}: {
  step: QuestionStep;
  selected: number | null;
  checked: boolean;
  wasCorrect: boolean;
  onSelect: (index: number) => void;
}) {
  return (
    <section className="space-y-5 rounded-3xl border-2 border-b-8 border-zinc-700 bg-zinc-900/70 p-6 sm:p-8">
      <p className="text-xs font-bold tracking-widest text-violet-300 uppercase">{step.tag}</p>
      <h1 className="text-xl leading-relaxed font-bold sm:text-2xl">{step.prompt}</h1>
      <div className="grid gap-3">
        {step.choices.map((choice, i) => {
          const isSelected = selected === i;
          const isCorrect = i === step.correct;
          const stateClass = checked
            ? isCorrect
              ? "border-emerald-400 bg-emerald-950/70 text-emerald-100"
              : isSelected
                ? "border-rose-400 bg-rose-950/70 text-rose-100"
                : "border-zinc-700 bg-zinc-900 text-zinc-400"
            : isSelected
              ? "border-violet-400 bg-violet-950/70 text-violet-100"
              : "border-zinc-700 bg-zinc-900 hover:border-violet-400 hover:bg-zinc-800";
          return (
            <button
              key={choice}
              type="button"
              disabled={checked}
              aria-pressed={isSelected}
              className={`${chunky} ${stateClass}`}
              onClick={() => onSelect(i)}
            >
              <span className="mr-3 inline-flex h-6 w-6 items-center justify-center rounded-md border-2 border-current text-xs font-bold">
                {checked && isCorrect ? "✓" : checked && isSelected && !wasCorrect ? "✗" : String.fromCharCode(65 + i)}
              </span>
              {choice}
            </button>
          );
        })}
      </div>
    </section>
  );
}
