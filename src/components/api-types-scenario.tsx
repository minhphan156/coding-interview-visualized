"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  LessonPanel,
  Predict,
  StatePanel,
  WirePanel,
  ghostBtn,
  panelClass,
  panelTitleClass,
  primaryBtn,
  type WireEntry,
} from "@/components/sim-chrome";
import {
  NEEDED_FIELDS,
  SCREEN,
  planApiTypes,
  type ApiStyle,
} from "@/lib/api-design/scenarios-a";
const LABEL: Record<ApiStyle, string> = {
  rest: "REST",
  rpc: "RPC",
  graphql: "GraphQL",
};
const DURATIONS = {
  preparation: 350,
  travel: 700,
  server: 350,
  arrival: 350,
  result: 350,
} as const;
type Stage =
  | {
      kind: "idle";
    }
  | {
      kind:
        | "preparation"
        | "outbound"
        | "server"
        | "inbound"
        | "arrival"
        | "result";
      style: ApiStyle;
      index: number;
      total: number;
      path: string;
      status: number;
      id: number;
    }
  | {
      kind: "complete";
      style: ApiStyle;
    };
type Result = {
  calls: number;
  bytes: number;
  over: number;
};
const lesson = {
  title: "Same screen, three API styles",
  why: "A screen rarely maps 1:1 to one resource. The style decides who does the joining — client, server procedure, or query engine — and how much unused data crosses the wire.",
  what: "REST: resources + verbs, client stitches calls together. RPC: call a named procedure shaped for the use case. GraphQL: client declares exact fields in one query.",
  how: "Run all three above and compare calls, bytes, over-fetched fields. REST wins on caching/standard HTTP; RPC on tight internal contracts; GraphQL when many clients need different shapes of the same graph.",
  tip: "Don't say 'GraphQL is better than REST.' Say what varies: number of clients, shape variety, caching needs, team ownership — then pick.",
  bad: "GET /events/123 → /venues/9 → /me/bookings (waterfall)",
  good: "POST /graphql { event { name venue { name } } }",
  badWhy:
    "Three sequential round trips, each waiting on the last, plus fields nobody renders. On mobile latency, the waterfall is the cost.",
};
export function ApiTypesScenario() {
  const [stage, setStage] = useState<Stage>({ kind: "idle" });
  const [phone, setPhone] = useState<"empty" | "loading" | "shown">("empty");
  const [results, setResults] = useState<Partial<Record<ApiStyle, Result>>>({});
  const [log, setLog] = useState<WireEntry[]>([]);
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [epoch, setEpoch] = useState(0);
  const generation = useRef(0);
  const nextId = useRef(1);
  const pending = useRef<{
    timer: ReturnType<typeof setTimeout>;
    resolve: () => void;
  } | null>(null);
  const active = useRef(false);
  const cancel = useCallback(() => {
    generation.current++;
    active.current = false;
    if (pending.current) {
      clearTimeout(pending.current.timer);
      pending.current.resolve();
      pending.current = null;
    }
  }, []);
  useEffect(() => () => cancel(), [cancel]);
  const delay = (ms: number) =>
    new Promise<void>((resolve) => {
      const timer = setTimeout(() => {
        pending.current = null;
        resolve();
      }, ms);
      pending.current = { timer, resolve };
    });
  const reset = () => {
    cancel();
    setStage({ kind: "idle" });
    setPhone("empty");
    setResults({});
    setLog([]);
    setExpandedId(null);
    setEpoch((n) => n + 1);
  };
  async function run(style: ApiStyle) {
    if (active.current) return;
    active.current = true;
    const runId = ++generation.current;
    setPhone("loading");
    const plan = planApiTypes(style);
    for (let index = 0; index < plan.calls.length; index++) {
      const call = plan.calls[index];
      const id = nextId.current++;
      const request = {
        method: call.method,
        path: call.path,
        ...(call.requestBody !== undefined ? { body: call.requestBody } : {}),
      };
      const details = {
        style,
        index,
        total: plan.calls.length,
        path: call.path,
        status: call.status,
        id,
      };
      setStage({ kind: "preparation", ...details });
      await delay(DURATIONS.preparation);
      if (generation.current !== runId) return;
      setLog((old) => [{ id, request, state: "pending" }, ...old]);
      setExpandedId(id);
      setStage({ kind: "outbound", ...details });
      await delay(DURATIONS.travel);
      if (generation.current !== runId) return;
      setStage({ kind: "server", ...details });
      await delay(DURATIONS.server);
      if (generation.current !== runId) return;
      setLog((old) =>
        old.map((entry) =>
          entry.id === id
            ? {
                ...entry,
                state: "done",
                response: {
                  status: call.status,
                  body: call.responseBody,
                  note: call.note,
                },
              }
            : entry,
        ),
      );
      setStage({ kind: "inbound", ...details });
      await delay(DURATIONS.travel);
      if (generation.current !== runId) return;
      if (index === plan.calls.length - 1) {
        setPhone("shown");
        setStage({ kind: "result", ...details });
        await delay(DURATIONS.result);
      } else {
        setStage({ kind: "arrival", ...details });
        await delay(DURATIONS.arrival);
      }
      if (generation.current !== runId) return;
    }
    setResults((old) => ({
      ...old,
      [style]: {
        calls: plan.calls.length,
        bytes: plan.totalBytes,
        over: plan.overFetchFields.length,
      },
    }));
    setStage({ kind: "complete", style });
    active.current = false;
  }
  const running = stage.kind !== "idle" && stage.kind !== "complete";
  const travelling = stage.kind === "outbound" || stage.kind === "inbound";
  const packetAtServer = stage.kind === "outbound" || stage.kind === "server";
  const packetColor =
    stage.kind === "idle"
      ? "bg-zinc-500"
      : packetAtServer || stage.kind === "preparation"
        ? "bg-cyan-300 shadow-[0_0_14px_#67e8f9]"
        : "bg-emerald-300 shadow-[0_0_14px_#6ee7b7]";
  const phaseLabels = {
    preparation: "Preparing request",
    outbound: "Sending request",
    server: "Server processing",
    inbound: "Returning response",
    arrival: "Response arrived at phone",
    result: "Event ready",
  } as const;
  const stageText =
    stage.kind === "idle"
      ? "Ready to run"
      : stage.kind === "complete"
        ? `${LABEL[stage.style]} results updated`
        : `${LABEL[stage.style]} ${stage.index + 1} of ${stage.total} · ${phaseLabels[stage.kind]}`;
  const routeText =
    stage.kind === "idle"
      ? "Choose an API style to start."
      : stage.kind === "complete"
        ? "Response arrived at the phone."
        : stage.kind === "preparation"
          ? `Preparing ${stage.path}`
          : stage.kind === "outbound"
            ? `Outbound → ${stage.path}`
            : stage.kind === "server"
              ? `Server processing ${stage.path}`
              : stage.kind === "inbound"
                ? `Inbound ← ${stage.status} ${stage.path}`
                : `Response arrived at phone: ${stage.path}`;
  const row = (style: ApiStyle) => {
    const r = results[style];
    return {
      label: LABEL[style],
      value: r
        ? `${r.calls} call${r.calls > 1 ? "s" : ""} · ${r.bytes} bytes · ${r.over} over-fetched fields`
        : "not run yet",
      tone: r ? (r.over ? ("warn" as const) : ("good" as const)) : undefined,
      highlight: stage.kind === "complete" && stage.style === style,
    };
  };
  const wire = {
    log,
    expandedId,
    toggle: (id: number) => setExpandedId((old) => (old === id ? null : id)),
  };
  return (
    <div className="api-simulation-types min-w-0 space-y-4">
      <section className={`${panelClass} api-simulation-controls`} aria-label="Simulation controls">
        <h2 className={panelTitleClass}>Simulation controls</h2>
        <div className="api-simulation-intro mt-2 flex flex-wrap items-center justify-between gap-2">
          <p className="text-[14px] text-zinc-200">
            One action: <strong>show event + venue + my booking status.</strong>{" "}
            Try it three ways and watch the wire.
          </p>
          <button
            type="button"
            onClick={reset}
            className="min-h-11 text-[13px] font-semibold text-zinc-300 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-violet-300"
          >
            Reset scenario
          </button>
        </div>
        <p
          role="status"
          className="mt-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 font-mono text-[12px] font-semibold text-violet-200"
        >
          {stage.kind === "complete"
            ? "Comparison"
            : stage.kind === "server"
              ? "Server"
              : stage.kind === "outbound" || stage.kind === "inbound"
                ? "Wire"
                : "Phone"}{" "}
          · {stageText}
        </p>
        <div
          className={`api-simulation-route mt-3 rounded-xl border bg-slate-950/40 p-3 ${stage.kind === "server" ? "border-cyan-300 shadow-[0_0_18px_#22d3ee55]" : "border-white/10"}`}
          aria-label="Network route"
        >
          <div className="flex justify-between text-[12px] font-semibold text-zinc-300">
            <span>Phone</span>
            <span>Internet</span>
            <span
              className={
                stage.kind === "server"
                  ? "text-cyan-200 drop-shadow-[0_0_8px_#22d3ee]"
                  : ""
              }
            >
              Server
            </span>
          </div>
          <div className="relative mx-3 mt-3 h-0.5 bg-slate-600">
            <span
              aria-hidden
              className={`absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full ${packetColor} ${travelling ? "motion-safe:transition-[left] motion-safe:duration-700 motion-safe:ease-linear" : ""}`}
              style={{ left: packetAtServer ? "100%" : "0%" }}
            />
          </div>
          <p className="mt-3 break-all text-[12px] text-zinc-300">
            {routeText}
          </p>
        </div>
        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          {(Object.keys(LABEL) as ApiStyle[]).map((style) => (
            <button
              key={style}
              type="button"
              disabled={running}
              onClick={() => run(style)}
              className={`${style === "rest" ? primaryBtn : ghostBtn} ${stage.kind === "preparation" && stage.style === style ? "outline-2 outline-offset-2 outline-violet-300" : ""}`}
            >
              {style === "rpc"
                ? "Run as RPC — getEventScreen()"
                : `Run as ${LABEL[style]}`}
            </button>
          ))}
        </div>
      </section>
      <div className="api-simulation-grid grid min-w-0 gap-4 xl:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <div className="api-simulation-stack min-w-0 space-y-4">
          <section className={panelClass} aria-label="Phone event screen">
            <h2 className={panelTitleClass}>📱 Phone — Event screen</h2>
            <div
              className={`mt-3 min-h-28 rounded-xl border bg-black/40 p-3 ${stage.kind === "result" ? "border-emerald-300 shadow-[0_0_18px_#34d39955]" : "border-white/10"}`}
              aria-live="polite"
            >
              {phone === "empty" ? (
                <p className="text-sm text-zinc-400">
                  Run an API style to load event details.
                </p>
              ) : phone === "loading" ? (
                <>
                  <p className="text-sm text-zinc-300">
                    Loading event details…
                  </p>
                  <div aria-hidden className="mt-3 space-y-2">
                    <div className="h-3 w-2/3 rounded bg-zinc-700" />
                    <div className="h-3 w-1/2 rounded bg-zinc-800" />
                    <div className="h-3 w-1/3 rounded bg-zinc-800" />
                  </div>
                </>
              ) : (
                <>
                  <p className="text-[16px] font-bold text-zinc-50">
                    {SCREEN.eventName}
                  </p>
                  <p className="mt-1 text-[14px] text-zinc-300">
                    {SCREEN.eventDate} · {SCREEN.venueName}
                  </p>
                  <p className="mt-1 text-[14px] text-emerald-300">
                    ✓ Booking {SCREEN.bookingStatus}
                  </p>
                </>
              )}
            </div>
          </section>
          <LessonPanel
            key={epoch}
            lesson={lesson}
            before={
              <div className="mt-3">
                <Predict
                  question="Which style makes the fewest calls for this screen?"
                  options={[
                    "REST — one resource per call",
                    "RPC — one procedure call",
                    "GraphQL — one query",
                    "RPC and GraphQL tie at 1 call",
                  ]}
                  answerIndex={3}
                  explain="Both collapse the screen into a single round trip. They differ in who defines the shape: RPC's server-side procedure vs GraphQL's client-side field selection."
                />
              </div>
            }
          />
        </div>
        <div className="api-simulation-stack min-w-0 space-y-4">
          <WirePanel
            wire={wire}
            caption="Follow each request and response. Numbers show order — #1 was first. Select any call to inspect it."
            activeId={
              stage.kind === "outbound" || stage.kind === "inbound"
                ? stage.id
                : undefined
            }
            direction={stage.kind === "inbound" ? "inbound" : "outbound"}
            pendingText="Request in progress…"
          />
          <div
            className={
              stage.kind === "server"
                ? "rounded-2xl shadow-[0_0_20px_#22d3ee88] ring-1 ring-cyan-300"
                : ""
            }
          >
            <StatePanel
              caption="Measured from the actual fake payloads — run each style to fill its row."
              badge={{
                label: `${Object.keys(results).length}/3 styles run`,
                tone: Object.keys(results).length === 3 ? "good" : "warn",
              }}
              rows={[
                { label: "screen needs", value: NEEDED_FIELDS.join(", ") },
                row("rest"),
                row("rpc"),
                row("graphql"),
              ]}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
