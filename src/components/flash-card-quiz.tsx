"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { saveProgressValue } from "@/lib/progress-store"
import { flashRounds } from "@/lib/flash-cards/deck";
import { advance, answer, cardKey, choices, current, emptyState, hint, parseSaved, startRound, storageKey, type QuizState } from "@/lib/flash-cards/quiz";

const button = "rounded-lg border border-zinc-700 px-4 py-3 text-left text-sm transition hover:border-violet-400 hover:bg-zinc-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-300 disabled:cursor-not-allowed disabled:opacity-50";

function readSnapshot(raw: string | null): QuizState {
  if (raw) {
    try {
      const value: unknown = JSON.parse(raw);
      if (value && typeof value === "object" && "revision" in value && "state" in value && typeof value.revision === "string") {
        return parseSaved(JSON.stringify(value.state));
      }
    } catch { return parseSaved(raw); }
  }
  return parseSaved(raw);
}

export function FlashCardQuiz() {
  const [state, setState] = useState<QuizState | null>(null);
  const [picker, setPicker] = useState(false);
  const [storageUnavailable, setStorageUnavailable] = useState(false);
  const [changedElsewhere, setChangedElsewhere] = useState(false);
  const stored = useRef<string | null>(null);
  const snapshots = useRef(new WeakMap<QuizState, string | null>());
  const storageAvailable = useRef(false);
  const focusPending = useRef(false);
  const focusIfLost = useRef<HTMLElement | null>(null);
  const focusAdvance = useRef(false);
  const section = useRef<HTMLElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const advanceButton = useRef<HTMLButtonElement>(null);

  const adopt = useCallback((raw: string | null) => {
    const active = document.activeElement;
    if (active instanceof HTMLElement && section.current?.contains(active)) focusIfLost.current = active;
    stored.current = raw;
    const next = readSnapshot(raw);
    snapshots.current.set(next, raw);
    setState(next);
    setChangedElsewhere(true);
  }, []);

  useEffect(() => {
    let active = true;
    function onStorage(event: StorageEvent) {
      if (!active || (event.key !== storageKey && event.key !== null) || !storageAvailable.current) return;
      try {
        const raw = window.localStorage.getItem(storageKey);
        if (raw !== stored.current) adopt(raw);
      } catch {
        storageAvailable.current = false;
        setStorageUnavailable(true);
      }
    }
    window.addEventListener("storage", onStorage);
    queueMicrotask(() => {
      if (!active) return;
      try {
        stored.current = window.localStorage.getItem(storageKey);
        storageAvailable.current = true;
        const next = readSnapshot(stored.current);
        snapshots.current.set(next, stored.current);
        setState(next);
      } catch {
        setStorageUnavailable(true);
        setState(emptyState());
      }
    });
    return () => { active = false; window.removeEventListener("storage", onStorage); };
  }, [adopt]);

  useEffect(() => {
    if (!state) return;
    const lost = focusIfLost.current;
    if (focusAdvance.current) advanceButton.current?.focus();
    else if (focusPending.current || (lost && (!lost.isConnected || (lost instanceof HTMLButtonElement && lost.disabled)))) heading.current?.focus();
    focusAdvance.current = false;
    focusPending.current = false;
    focusIfLost.current = null;
  }, [state, picker]);

  function save(next: QuizState, navigate = false, reset = false) {
    const expected = state ? snapshots.current.get(state) : undefined;
    const apply = (value: QuizState, raw: string | null) => {
      snapshots.current.set(value, raw);
      if (navigate) { focusPending.current = true; setPicker(false); }
      else if (state && !current(state)?.attempt.settled && current(value)?.attempt.settled) focusAdvance.current = true;
      setState(value);
    };
    if (!storageAvailable.current) { apply(next, stored.current); return; }
    const write = () => {
      try {
        const actual = window.localStorage.getItem(storageKey);
        if (!reset && actual !== expected) { adopt(actual); return; }
        // A fresh revision makes even repeated resets distinguishable to stale tabs.
        const revision = window.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}-${Math.random()}`;
        const raw = JSON.stringify({ revision, state: next });
        saveProgressValue(storageKey, JSON.parse(raw) as unknown);
        stored.current = raw;
        setChangedElsewhere(false);
        apply(next, raw);
      } catch {
        storageAvailable.current = false;
        setStorageUnavailable(true);
        apply(next, stored.current);
      }
    };
    if (navigator.locks) {
      void navigator.locks.request(storageKey, write).catch(() => write());
    } else {
      write();
    }
  }

  function showPicker() {
    focusPending.current = true;
    setPicker(true);
  }

  function resume() {
    focusPending.current = true;
    setPicker(false);
  }

  if (!state) return <p className="text-zinc-400">Loading flash cards…</p>;
  const session = state.session;
  const entry = current(state);
  const finished = session && session.index === session.ids.length;
  const saved = session && state.results[String(session.round)];
  const firstTry = session?.attempts.filter((a) => a.settled && a.misses === 0 && a.hints === 0).length ?? 0;

  return <div className="space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <Link href="/" className="text-sm text-violet-300 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4">← Problem library</Link>
      <button type="button" className={button} onClick={() => save(emptyState(), true, true)}>Reset flash-card progress</button>
    </div>
    <div>
      <p className="font-mono text-xs tracking-widest text-violet-300 uppercase">System design</p>
      <h1 className="mt-2 text-3xl font-semibold sm:text-4xl">Flash cards</h1>
      <p className="mt-3 max-w-2xl text-zinc-400">Practice one round at a time. Progress stays in this browser.</p>
    </div>
    {storageUnavailable && <p role="status" className="rounded-lg border border-amber-500/50 p-3 text-sm text-amber-200">Browser storage is unavailable. Changes last only while this page is open; previously saved data may remain.</p>}
    {changedElsewhere && <p role="status" className="rounded-lg border border-violet-500/50 p-3 text-sm text-violet-200">Progress changed since this view was loaded. The latest saved progress is shown.</p>}
    {(!session || picker) ? <section ref={section} aria-labelledby="rounds-heading" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3"><h2 ref={heading} tabIndex={-1} id="rounds-heading" className="text-xl font-semibold focus-visible:outline-2 focus-visible:outline-offset-4">Choose a round</h2>{session && <button className={button} onClick={resume}>Resume round {session.round}</button>}</div>
      <p className="text-sm text-zinc-400">Each round has ten cards. Rounds 11 and 12 review earlier topics.</p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{flashRounds.map((round) => {
        const result = state.results[String(round.round)];
        const score = result?.filter((a) => a.misses === 0 && a.hints === 0).length;
        const resumes = !!session && !finished && round.round === session.round;
        const replaces = !!session && !finished && round.round !== session.round;
        return <button key={round.round} className={button} onClick={() => { if (resumes) resume(); else save(startRound(state, round.round), true); }}><span className="block font-semibold">Round {round.round}{round.reviewOnly ? " · Review" : ""}</span><span className="mt-1 block text-zinc-400">{resumes ? "Resume saved round" : replaces ? "Start · replaces saved round" : result ? `${score} / 10 first try` : "10 cards"}</span></button>;
      })}</div>
    </section> : finished ? <section ref={section} aria-labelledby="result-heading" className="space-y-4 rounded-xl border border-zinc-800 bg-zinc-900/60 p-5 sm:p-7">
      <h2 ref={heading} tabIndex={-1} id="result-heading" className="text-2xl font-semibold focus-visible:outline-2 focus-visible:outline-offset-4">Round {session.round} complete</h2>
      <p>{session.practice ? "Practice complete." : `${firstTry} / ${session.ids.length} correct on the first try without a hint.`}</p>
      {session.practice && saved && <p className="text-sm text-zinc-400">Your original first-try score remains {saved.filter((a) => a.misses === 0 && a.hints === 0).length} / 10.</p>}
      <div className="flex flex-wrap gap-3">
        {saved?.some((a) => a.misses > 0) && <button className={button} onClick={() => save(startRound(state, session.round, true), true)}>Practice missed cards</button>}
        {session.round < 12 && <button className={button} onClick={() => save(startRound(state, session.round + 1), true)}>Start round {session.round + 1}</button>}
        <button className={button} onClick={showPicker}>Choose a round</button>
      </div>
    </section> : entry && <section ref={section} aria-labelledby="question-heading" className="space-y-5 rounded-xl border border-zinc-800 bg-zinc-900/60 p-5 sm:p-7" key={cardKey(session.round, entry.card.id)}>
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-zinc-400"><span>Round {session.round}{session.practice ? " · Missed-card practice" : ""} · Question {session.index + 1} of {session.ids.length}</span><button className={button} onClick={showPicker}>Stop and save</button></div>
      <h2 ref={heading} tabIndex={-1} id="question-heading" className="text-xl font-semibold leading-relaxed focus-visible:outline-2 focus-visible:outline-offset-4">{entry.card.prompt}</h2>
      <div className="grid gap-3 sm:grid-cols-2">{choices(entry.card, session.index).map((choice) => <button key={choice} type="button" className={button} disabled={entry.attempt.settled} onClick={() => save(answer(state, choice))}>{choice}</button>)}</div>
      <div role="status" aria-live="polite" className="min-h-6 space-y-2 text-sm leading-relaxed text-violet-200">
        <p>{entry.attempt.settled ? entry.attempt.misses >= 2 ? `${entry.card.worked} Answer: ${entry.card.correct}.` : "Correct." : entry.attempt.misses > 0 ? "Not quite. Try again or show a hint." : ""}</p>
        {entry.attempt.hints > 0 && <p className="text-zinc-300">Hint {entry.attempt.hints}: {entry.card.hints[entry.attempt.hints - 1]}</p>}
      </div>
      <div className="flex flex-wrap gap-3">{!entry.attempt.settled ? <button className={`${button} aria-disabled:cursor-not-allowed aria-disabled:opacity-50`} aria-disabled={entry.attempt.hints >= entry.card.hints.length} onClick={() => { if (entry.attempt.hints < entry.card.hints.length) save(hint(state)); }}>Show hint {Math.min(entry.attempt.hints + 1, entry.card.hints.length)} of {entry.card.hints.length}</button> : <button ref={advanceButton} className={button} onClick={() => save(advance(state), true)}>{session.index + 1 === session.ids.length ? "See results" : "Next question"}</button>}</div>
    </section>}
  </div>;
}
