"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { flashRounds } from "@/lib/flash-cards/deck";
import { advance, answer, cardKey, choices, current, emptyState, hint, parseSaved, startRound, storageKey, type QuizState } from "@/lib/flash-cards/quiz";

const button = "rounded-lg border border-zinc-700 px-4 py-3 text-left text-sm transition hover:border-violet-400 hover:bg-zinc-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-300 disabled:cursor-not-allowed disabled:opacity-50";

export function FlashCardQuiz() {
  const [state, setState] = useState<QuizState | null>(null);
  const [picker, setPicker] = useState(false);
  const [storageUnavailable, setStorageUnavailable] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      try { setState(parseSaved(window.localStorage.getItem(storageKey))); }
      catch { setStorageUnavailable(true); setState(emptyState()); }
    });
    return () => { active = false; };
  }, []);

  function save(next: QuizState) {
    setState(next);
    try { window.localStorage.setItem(storageKey, JSON.stringify(next)); }
    catch { setStorageUnavailable(true); }
  }

  function reset() {
    try { window.localStorage.removeItem(storageKey); }
    catch { setStorageUnavailable(true); }
    setState(emptyState());
    setPicker(false);
    setFeedback(null);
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
      <button type="button" className={button} onClick={reset}>Reset flash-card progress</button>
    </div>
    <div>
      <p className="font-mono text-xs tracking-widest text-violet-300 uppercase">System design</p>
      <h1 className="mt-2 text-3xl font-semibold sm:text-4xl">Flash cards</h1>
      <p className="mt-3 max-w-2xl text-zinc-400">Practice one round at a time. Progress stays in this browser.</p>
    </div>
    {storageUnavailable && <p role="status" className="rounded-lg border border-amber-500/50 p-3 text-sm text-amber-200">Browser storage is unavailable. Progress will last only while this page is open.</p>}
    {(!session || picker) ? <section aria-labelledby="rounds-heading" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3"><h2 id="rounds-heading" className="text-xl font-semibold">Choose a round</h2>{session && <button className={button} onClick={() => setPicker(false)}>Resume round {session.round}</button>}</div>
      <p className="text-sm text-zinc-400">Each round has ten cards. Rounds 11 and 12 review earlier topics.</p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{flashRounds.map((round) => {
        const result = state.results[String(round.round)];
        const score = result?.filter((a) => a.misses === 0 && a.hints === 0).length;
        return <button key={round.round} className={button} onClick={() => { save(startRound(state, round.round)); setPicker(false); setFeedback(null); }}><span className="block font-semibold">Round {round.round}{round.reviewOnly ? " · Review" : ""}</span><span className="mt-1 block text-zinc-400">{result ? `${score} / 10 first try` : "10 cards"}</span></button>;
      })}</div>
    </section> : finished ? <section aria-labelledby="result-heading" className="space-y-4 rounded-xl border border-zinc-800 bg-zinc-900/60 p-5 sm:p-7">
      <h2 id="result-heading" className="text-2xl font-semibold">Round {session.round} complete</h2>
      <p>{session.practice ? "Practice complete." : `${firstTry} / ${session.ids.length} correct on the first try without a hint.`}</p>
      {session.practice && saved && <p className="text-sm text-zinc-400">Your original first-try score remains {saved.filter((a) => a.misses === 0 && a.hints === 0).length} / 10.</p>}
      <div className="flex flex-wrap gap-3">
        {saved?.some((a) => a.misses > 0) && <button className={button} onClick={() => { save(startRound(state, session.round, true)); setFeedback(null); }}>Practice missed cards</button>}
        {session.round < 12 && <button className={button} onClick={() => { save(startRound(state, session.round + 1)); setFeedback(null); }}>Start round {session.round + 1}</button>}
        <button className={button} onClick={() => setPicker(true)}>Choose a round</button>
      </div>
    </section> : entry && <section aria-labelledby="question-heading" className="space-y-5 rounded-xl border border-zinc-800 bg-zinc-900/60 p-5 sm:p-7" key={cardKey(session.round, entry.card.id)}>
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-zinc-400"><span>Round {session.round}{session.practice ? " · Missed-card practice" : ""} · Question {session.index + 1} of {session.ids.length}</span><button className={button} onClick={() => setPicker(true)}>Stop and save</button></div>
      <h2 id="question-heading" className="text-xl font-semibold leading-relaxed">{entry.card.prompt}</h2>
      <div className="grid gap-3 sm:grid-cols-2">{choices(entry.card, session.index).map((choice) => <button key={choice} type="button" className={button} disabled={entry.attempt.settled} onClick={() => { const next = answer(state, choice); const attempt = current(next)?.attempt; setFeedback(attempt?.settled ? attempt.misses >= 2 ? `${entry.card.worked} Answer: ${entry.card.correct}.` : "Correct." : "Not quite. Try again or show a hint."); save(next); }}>{choice}</button>)}</div>
      <div role="status" aria-live="polite" className="min-h-6 text-sm leading-relaxed text-violet-200">{feedback ?? (entry.attempt.settled ? entry.attempt.misses >= 2 ? `${entry.card.worked} Answer: ${entry.card.correct}.` : "Correct." : entry.attempt.misses > 0 ? "Not quite. Try again or show a hint." : entry.attempt.hints > 0 ? entry.card.hints[entry.attempt.hints - 1] : "")}</div>
      <div className="flex flex-wrap gap-3">{!entry.attempt.settled ? <button className={button} disabled={entry.attempt.hints >= entry.card.hints.length} onClick={() => { setFeedback(entry.card.hints[entry.attempt.hints]); save(hint(state)); }}>Show hint {Math.min(entry.attempt.hints + 1, entry.card.hints.length)} of {entry.card.hints.length}</button> : <button ref={(node) => { node?.focus(); }} className={button} onClick={() => { setFeedback(null); save(advance(state)); }}>{session.index + 1 === session.ids.length ? "See results" : "Next question"}</button>}</div>
    </section>}
  </div>;
}
