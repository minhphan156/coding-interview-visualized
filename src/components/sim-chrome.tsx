"use client";

// Shared chrome for every API-design concept simulator: Phone / Wire /
// State / Lesson panels + the fake-network lifecycle hook. Each scenario
// supplies its own phone controls and pure fake-backend handler; the wire
// log, in-flight state, and lesson framing stay identical everywhere so
// the learner's eye always knows where to look.

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

export type WireRequest = {
  method: string; // GET | POST | PUT | DELETE | QUERY | RPC | WS | SSE …
  path: string;
  headers?: Record<string, string>;
  body?: Record<string, unknown> | string;
};

export type WireResponse = {
  status: number;
  body: Record<string, unknown>;
  note: string;
};

export type WireEntry = {
  id: number;
  request: WireRequest;
  state: "pending" | "done";
  response?: WireResponse;
};

export type Lesson = {
  title: string;
  why: string;
  what: string;
  how: string;
  tip: string;
  bad: string;
  good: string;
  badWhy: string;
};

export type ScenarioDef = {
  id: string;
  title: string;
  /** Study-page section(s) this scenario simulates. */
  section: string;
  blurb: string;
  Component: () => ReactNode;
};

export const LATENCY_MS = 450;

export const panelClass =
  "rounded-2xl border border-white/10 bg-white/[0.03] p-4 min-w-0";
export const panelTitleClass =
  "font-mono text-[12px] font-semibold tracking-[0.18em] text-violet-300 uppercase";
export const primaryBtn =
  "flex min-h-11 w-full items-center justify-center rounded-xl bg-violet-600 px-4 py-2.5 text-[15px] font-semibold text-white transition-colors hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-violet-300";
export const ghostBtn =
  "flex min-h-11 w-full items-center justify-center rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2.5 text-[15px] font-medium text-zinc-100 transition-colors hover:border-violet-400/50 hover:bg-violet-500/10 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-violet-300";
export const chipBtn =
  "flex min-h-11 items-center justify-center rounded-xl border px-3 py-2 text-[14px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-violet-300";

export function chipStyle(active: boolean): React.CSSProperties {
  return {
    borderColor: active ? "#a78bfa" : "rgba(255,255,255,0.15)",
    background: active ? "rgba(139,92,246,0.2)" : "rgba(255,255,255,0.04)",
    color: active ? "#ede9fe" : "#d4d4d8",
  };
}

function statusColor(status: number): string {
  if (status < 300) return "#66bb6a";
  if (status < 500) return "#ffb74d";
  return "#e57373";
}

/**
 * Fake-network lifecycle. `fire(req, res)` appends a pending wire entry,
 * waits LATENCY_MS, marks it done with the response, and resolves — so a
 * scenario can `await fire(...)` and only then apply the state change,
 * exactly like a real client waiting on the server. `busy` disables
 * controls meanwhile (no double-fire). `push` logs an instant entry
 * (server pushes: SSE/WS) with no pending phase.
 */
export function useWire() {
  const [log, setLog] = useState<WireEntry[]>([]);
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const nextId = useRef(1);

  const fire = useCallback(
    async (request: WireRequest, response: WireResponse): Promise<void> => {
      const id = nextId.current++;
      setBusy(true);
      setLog((prev) => [{ id, request, state: "pending" }, ...prev]);
      setExpandedId(id);
      await new Promise((resolve) => setTimeout(resolve, LATENCY_MS));
      setLog((prev) =>
        prev.map((entry) =>
          entry.id === id ? { ...entry, state: "done", response } : entry,
        ),
      );
      setBusy(false);
    },
    [],
  );

  const push = useCallback((request: WireRequest, response: WireResponse) => {
    const id = nextId.current++;
    setLog((prev) => [{ id, request, state: "done", response }, ...prev]);
    setExpandedId(id);
  }, []);

  const resetLog = useCallback(() => {
    setLog([]);
    setExpandedId(null);
    setBusy(false);
    // Restart the sequence so #1 is the first call after a reset.
    nextId.current = 1;
  }, []);

  const toggle = useCallback((id: number) => {
    setExpandedId((prev) => (prev === id ? null : id));
  }, []);

  return { log, expandedId, busy, fire, push, resetLog, toggle };
}

export type Wire = ReturnType<typeof useWire>;

export function WirePanel({
  wire,
  title = "🌐 Wire — fake network calls",
  activeId,
  direction,
  caption,
  pendingText,
}: {
  wire: Pick<Wire, "log" | "expandedId" | "toggle">;
  title?: string;
  activeId?: number;
  direction?: "outbound" | "inbound";
  caption?: string;
  pendingText?: string;
}) {
  const { log, expandedId, toggle } = wire;
  const historyRef = useRef<HTMLOListElement>(null);

  useEffect(() => {
    if (activeId !== undefined && direction === "outbound" && historyRef.current) {
      historyRef.current.scrollTop = 0;
    }
  }, [activeId, direction]);

  return (
    <section className={`${panelClass} api-simulation-wire`} aria-label={title}>
      <h2 className={panelTitleClass}>{title}</h2>
      <p className="mt-1 text-[13px] text-zinc-400">
        {caption ?? "Every tap is one call here. Numbers show order — #1 was first; newest is on top and expanded, tap older ones to reopen."}
      </p>
      <ol ref={historyRef} className="api-wire-log mt-3 space-y-2" aria-label="Network call history">
        {log.map((entry) => {
          const expanded = entry.id === expandedId;
          const { request, response } = entry;
          return (
            <li
              key={entry.id}
              aria-label={`Call #${entry.id}: ${request.method} ${request.path}`}
              className="overflow-hidden rounded-xl border border-white/10 bg-black/40"
              style={entry.id === activeId ? { borderColor: direction === "inbound" ? "#6ee7c5" : "#67e8f9", boxShadow: `0 0 18px ${direction === "inbound" ? "#34d39966" : "#22d3ee66"}` } : undefined}
            >
              <button
                type="button"
                onClick={() => toggle(entry.id)}
                aria-expanded={expanded}
                className="flex min-h-11 w-full items-center gap-2 px-3 py-2 text-left focus-visible:outline-2 focus-visible:outline-violet-300"
              >
                <span
                  className="min-w-7 shrink-0 rounded-md border border-violet-300/30 bg-violet-500/15 px-1.5 py-0.5 text-center font-mono text-[12px] font-bold text-violet-200"
                  title={`Call #${entry.id}${entry.id === 1 ? " — the first call" : ""}`}
                >
                  #{entry.id}
                </span>
                <span
                  className="shrink-0 rounded-md px-1.5 py-0.5 font-mono text-[12px] font-bold"
                  style={{
                    color:
                      request.method === "GET" ? "#64a0e8" : "#66bb6a",
                    background: "rgba(255,255,255,0.07)",
                  }}
                >
                  {request.method}
                </span>
                <span className="min-w-0 flex-1 truncate font-mono text-[13px] text-zinc-100">
                  {request.path}
                </span>
                {entry.state === "pending" ? (
                  <span className="flex shrink-0 items-center gap-1.5 text-[12px] text-amber-300">
                    <span
                      aria-hidden
                      className="inline-block size-3.5 rounded-full border-2 border-amber-300/30 border-t-amber-300 motion-safe:animate-spin"
                    />
                    in flight…
                  </span>
                ) : (
                  <span
                    className="shrink-0 font-mono text-[13px] font-bold"
                    style={{ color: statusColor(response?.status ?? 0) }}
                  >
                    {response?.status}
                  </span>
                )}
              </button>
              {expanded && (
                <div className="border-t border-white/10 px-3 py-2.5">
                  <p className="font-mono text-[12px] break-all whitespace-pre-wrap text-zinc-400">
                    → #{entry.id} {request.method} {request.path}
                    {request.headers
                      ? Object.entries(request.headers)
                          .map(([k, v]) => `\n  ${k}: ${v}`)
                          .join("")
                      : ""}
                    {request.body
                      ? `\n  body: ${
                          typeof request.body === "string"
                            ? request.body
                            : JSON.stringify(request.body)
                        }`
                      : ""}
                  </p>
                  {entry.state === "pending" ? (
                    <p className="mt-2 text-[13px] text-amber-300">
                      {pendingText ?? `Waiting ~${LATENCY_MS}ms for the fake server… controls are disabled so a double-tap cannot fire twice.`}
                    </p>
                  ) : (
                    <>
                      <pre className="mt-2 overflow-x-auto rounded-lg bg-white/[0.04] p-2.5 font-mono text-[12px] leading-relaxed text-zinc-100">
                        {`← ${response?.status}\n${JSON.stringify(response?.body, null, 2)}`}
                      </pre>
                      <p className="mt-2 text-[13px] leading-relaxed text-zinc-300">
                        {response?.note}
                      </p>
                    </>
                  )}
                </div>
              )}
            </li>
          );
        })}
        {log.length === 0 && (
          <li className="rounded-xl border border-dashed border-white/15 px-3 py-4 text-center text-[13px] text-zinc-400">
            No calls yet — tap a control to fire the first one.
          </li>
        )}
      </ol>
    </section>
  );
}

export type StateRow = {
  label: string;
  value: string;
  highlight?: boolean;
  tone?: "good" | "bad" | "warn";
};

export function StatePanel({
  title = "🗄️ Server state — truth",
  caption,
  rows,
  badge,
}: {
  title?: string;
  caption?: string;
  rows: StateRow[];
  badge?: { label: string; tone?: "good" | "bad" | "warn" };
}) {
  const toneColor = (tone?: string) =>
    tone === "bad" ? "#e57373" : tone === "warn" ? "#ffb74d" : "#66bb6a";
  return (
    <section className={`${panelClass} api-simulation-state`} aria-label="Server state">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className={panelTitleClass}>{title}</h2>
        {badge && (
          <p
            className="rounded-lg px-2 py-1 font-mono text-[13px] font-bold"
            style={{
              background: "rgba(255,255,255,0.06)",
              color: toneColor(badge.tone),
            }}
          >
            {badge.label}
          </p>
        )}
      </div>
      {caption && <p className="mt-1 text-[13px] text-zinc-400">{caption}</p>}
      <div className="api-state-rows mt-3 space-y-1.5">
        {rows.map((row, i) => (
          <p
            key={`${row.label}-${i}`}
            className="rounded-lg px-2.5 py-2 font-mono text-[12px] leading-relaxed break-all"
            style={{
              background: row.highlight
                ? "rgba(102,187,106,0.18)"
                : "rgba(255,255,255,0.04)",
              border: row.highlight
                ? "1px solid rgba(102,187,106,0.7)"
                : "1px solid rgba(255,255,255,0.06)",
              color: row.tone ? toneColor(row.tone) : "#e4e4e7",
            }}
          >
            <span className="text-zinc-400">{row.label} </span>
            {row.value}
          </p>
        ))}
      </div>
    </section>
  );
}

export function LessonPanel({ lesson, before }: { lesson: Lesson; before?: ReactNode }) {
  const [showBad, setShowBad] = useState(false);
  return (
    <section className={panelClass} aria-label="Lesson for this scenario">
      <h2 className={panelTitleClass}>🎓 This concept</h2>
      <h3 className="mt-1.5 text-[17px] font-bold text-zinc-50">
        {lesson.title}
      </h3>
      {before}
      <dl className="mt-2 space-y-1.5 text-[14px] leading-relaxed">
        <div>
          <dt className="inline font-bold text-sky-300">Why </dt>
          <dd className="inline text-zinc-200">{lesson.why}</dd>
        </div>
        <div>
          <dt className="inline font-bold text-emerald-300">What </dt>
          <dd className="inline text-zinc-200">{lesson.what}</dd>
        </div>
        <div>
          <dt className="inline font-bold text-amber-300">How </dt>
          <dd className="inline text-zinc-200">{lesson.how}</dd>
        </div>
      </dl>
      <p className="mt-3 rounded-xl border border-violet-400/30 bg-violet-500/10 px-3 py-2 text-[14px] text-violet-100">
        <span className="font-bold">Interview tip: </span>
        {lesson.tip}
      </p>
      <div className="mt-3">
        <div
          className="flex gap-2"
          role="group"
          aria-label="Bad versus good"
        >
          <button
            type="button"
            aria-pressed={showBad}
            onClick={() => setShowBad(true)}
            className="min-h-11 flex-1 rounded-xl border px-3 text-[14px] font-semibold focus-visible:outline-2 focus-visible:outline-violet-300"
            style={{
              borderColor: showBad ? "#e57373" : "rgba(255,255,255,0.15)",
              background: showBad ? "rgba(229,115,115,0.15)" : "transparent",
              color: showBad ? "#e57373" : "#a1a1aa",
            }}
          >
            ✗ Bad
          </button>
          <button
            type="button"
            aria-pressed={!showBad}
            onClick={() => setShowBad(false)}
            className="min-h-11 flex-1 rounded-xl border px-3 text-[14px] font-semibold focus-visible:outline-2 focus-visible:outline-violet-300"
            style={{
              borderColor: !showBad ? "#66bb6a" : "rgba(255,255,255,0.15)",
              background: !showBad
                ? "rgba(102,187,106,0.15)"
                : "transparent",
              color: !showBad ? "#66bb6a" : "#a1a1aa",
            }}
          >
            ✓ Good
          </button>
        </div>
        <p className="mt-2 overflow-x-auto rounded-lg bg-black/40 px-3 py-2.5 font-mono text-[13px] whitespace-nowrap text-zinc-100">
          {showBad ? lesson.bad : lesson.good}
        </p>
        {showBad && (
          <p className="mt-2 text-[13px] leading-relaxed text-zinc-300">
            {lesson.badWhy}
          </p>
        )}
      </div>
    </section>
  );
}

/** Predict-then-reveal: guess first, then the answer unlocks. */
export function Predict({
  question,
  options,
  answerIndex,
  explain,
}: {
  question: string;
  options: string[];
  answerIndex: number;
  explain: string;
}) {
  const [picked, setPicked] = useState<number | null>(null);
  return (
    <div className="rounded-xl border border-amber-400/30 bg-amber-500/[0.07] p-3">
      <p className="text-[14px] font-semibold text-amber-100">
        🤔 Predict: {question}
      </p>
      <div className="mt-2 grid gap-2">
        {options.map((option, i) => {
          const revealed = picked !== null;
          const isAnswer = i === answerIndex;
          return (
            <button
              key={option}
              type="button"
              disabled={revealed}
              aria-pressed={picked === i}
              onClick={() => setPicked(i)}
              className="min-h-11 rounded-xl border px-3 py-2 text-left text-[14px] font-medium focus-visible:outline-2 focus-visible:outline-violet-300 disabled:cursor-default"
              style={{
                borderColor: revealed
                  ? isAnswer
                    ? "#66bb6a"
                    : picked === i
                      ? "#e57373"
                      : "rgba(255,255,255,0.12)"
                  : "rgba(255,255,255,0.2)",
                background: revealed
                  ? isAnswer
                    ? "rgba(102,187,106,0.15)"
                    : picked === i
                      ? "rgba(229,115,115,0.15)"
                      : "transparent"
                  : "rgba(255,255,255,0.04)",
                color: "#e4e4e7",
              }}
            >
              {option}
              {revealed && isAnswer ? " ✓" : ""}
              {revealed && picked === i && !isAnswer ? " ✗" : ""}
            </button>
          );
        })}
      </div>
      <p aria-live="polite" className="mt-2 text-[13px] leading-relaxed text-zinc-200 empty:mt-0">
        {picked !== null && <>{picked === answerIndex ? "Right. " : "Not quite. "}{explain}</>}
      </p>
    </div>
  );
}

/**
 * Standard scenario layout: phone controls left, wire + state right on
 * desktop; stacked phone → wire → state → lesson on a real phone.
 */
export function ScenarioShell({
  phoneTitle,
  phone,
  wire,
  state,
  lesson,
  onReset,
  phoneLabel = "📱 Phone",
  wireTitle,
}: {
  phoneTitle: string;
  phone: ReactNode;
  wire: Wire;
  state: ReactNode;
  lesson: Lesson;
  onReset: () => void;
  phoneLabel?: string;
  wireTitle?: string;
}) {
  // Bumping the epoch remounts phone + lesson so Predict answers and the
  // Bad/Good toggle reset with the scenario. Reset is disabled while a
  // call is in flight so a pending fire() can't undo the reset.
  const [epoch, setEpoch] = useState(0);
  const handleReset = () => {
    setEpoch((e) => e + 1);
    onReset();
  };
  return (
    <div className="api-simulation-grid grid min-w-0 gap-4 xl:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <div className="api-simulation-stack min-w-0 space-y-4">
        <section className={panelClass} aria-label={phoneLabel}>
          <div className="flex items-baseline justify-between gap-2">
            <h2 className={panelTitleClass}>{phoneLabel} — {phoneTitle}</h2>
            <button
              type="button"
              onClick={handleReset}
              disabled={wire.busy}
              className="min-h-11 shrink-0 rounded-lg px-2 text-[13px] font-semibold text-zinc-300 underline decoration-zinc-600 underline-offset-4 hover:text-zinc-50 focus-visible:outline-2 focus-visible:outline-violet-300"
            >
              Reset scenario
            </button>
          </div>
          <div key={epoch} className="mt-3 space-y-3">{phone}</div>
        </section>
        <LessonPanel key={`lesson-${epoch}`} lesson={lesson} />
      </div>
      <div className="api-simulation-stack min-w-0 space-y-4">
        <WirePanel wire={wire} title={wireTitle} />
        {state}
      </div>
    </div>
  );
}
