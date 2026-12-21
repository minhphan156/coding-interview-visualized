"use client";

// Database Indexing simulator hub: 5 scenarios over a deterministic
// fake database. Mirrors the API simulator's UX (picker grid, hash
// deep links, prev/next, predict-then-reveal, reset, lesson panel)
// and reuses its chrome primitives, but the panels are Query / Plan /
// Pages read instead of Phone / Wire / State — indexing cost is page
// reads, not network calls. All numbers come from the pure lib in
// @/lib/db-indexing/simulator.

import Link from "next/link";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import {
  LessonPanel,
  Predict,
  chipBtn,
  chipStyle,
  panelClass,
  panelTitleClass,
  primaryBtn,
  type Lesson,
} from "@/components/sim-chrome";
import {
  COMPOSITE_QUERIES,
  COMPOSITE_SAMPLE,
  EVENTS_PER_CITY_DAY,
  EVENTS_ROWS,
  INDEX_COUNT_OPTIONS,
  PICKER_INDEXES,
  PICKER_QUERIES,
  USERS_HEAP_PAGES,
  USERS_ROWS,
  WORKLOADS,
  compositeSampleMatch,
  runCovering,
  runLookup,
  runLsmWriteCost,
  runPicker,
  runWriteCost,
  writeVerdict,
  type CompositeQueryId,
  type LookupMode,
  type PickerIndexId,
  type PickerQueryId,
  type WorkloadId,
} from "@/lib/db-indexing/simulator";

const fmt = (n: number) => n.toLocaleString("en-US");

function Label({ children }: { children: string }) {
  return (
    <p className="font-mono text-[12px] font-semibold tracking-[0.14em] text-zinc-400 uppercase">
      {children}
    </p>
  );
}

function Sql({ children }: { children: string }) {
  return (
    <pre className="overflow-x-auto rounded-lg bg-black/40 px-3 py-2.5 font-mono text-[13px] leading-relaxed whitespace-pre text-zinc-100">
      {children}
    </pre>
  );
}

function Counter({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: "good" | "bad" | "warn";
}) {
  const color =
    tone === "bad" ? "#e57373" : tone === "warn" ? "#ffb74d" : tone === "good" ? "#66bb6a" : "#fafafa";
  return (
    <div className="min-w-0 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5">
      <p className="font-mono text-[11px] tracking-[0.12em] text-zinc-400 uppercase">
        {label}
      </p>
      <p className="mt-0.5 font-mono text-[20px] font-bold break-all" style={{ color }}>
        {value}
      </p>
    </div>
  );
}

/** Log-scale bar so 4 pages vs 10,000 pages are both visible. */
function PagesBar({ label, pages, max, unit = "pages" }: { label: string; pages: number; max: number; unit?: string }) {
  const pct = Math.max(3, (Math.log10(pages + 1) / Math.log10(max + 1)) * 100);
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 text-[13px]">
        <span className="text-zinc-300">{label}</span>
        <span className="font-mono font-bold text-zinc-50">{fmt(pages)} {unit}</span>
      </div>
      <div
        className="mt-1 h-3 overflow-hidden rounded-full bg-white/[0.06]"
        role="img"
        aria-label={`${label}: ${fmt(pages)} ${unit}`}
      >
        <div
          className="h-full rounded-full"
          style={{
            width: `${pct}%`,
            background: pages > max / 4 ? "#e57373" : pages > 100 ? "#ffb74d" : "#66bb6a",
          }}
        />
      </div>
    </div>
  );
}

function SayThis({ text, revealed }: { text: string; revealed: boolean }) {
  if (!revealed) {
    return (
      <p className="rounded-xl border border-dashed border-white/15 px-3 py-3 text-[13px] text-zinc-400">
        Run the scenario to unlock the “say this in the interview” sentence.
      </p>
    );
  }
  return (
    <p className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-3 py-3 text-[14px] leading-relaxed text-emerald-50">
      <span className="font-bold">Say this in the interview: </span>“{text}”
    </p>
  );
}

function ScenarioLayout({
  queryTitle,
  query,
  plan,
  lesson,
  sayThis,
  ran,
  onReset,
}: {
  queryTitle: string;
  query: ReactNode;
  plan: ReactNode;
  lesson: Lesson;
  sayThis: string;
  ran: boolean;
  onReset: () => void;
}) {
  return (
    <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <div className="min-w-0 space-y-4">
        <section className={panelClass} aria-label="Query">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className={panelTitleClass}>🔎 Query — {queryTitle}</h3>
            <button
              type="button"
              onClick={onReset}
              className="min-h-11 shrink-0 rounded-lg px-2 text-[13px] font-semibold text-zinc-300 underline decoration-zinc-600 underline-offset-4 hover:text-zinc-50 focus-visible:outline-2 focus-visible:outline-violet-300"
            >
              Reset scenario
            </button>
          </div>
          <div className="mt-3 space-y-3">{query}</div>
        </section>
        <LessonPanel lesson={lesson} />
      </div>
      <div className="min-w-0 space-y-4">
        <section className={panelClass} aria-label="Plan and pages read">
          <h3 className={panelTitleClass}>🗄️ Plan — pages read</h3>
          <div className="mt-3 space-y-3" aria-live="polite">
            {plan}
          </div>
        </section>
        <SayThis text={sayThis} revealed={ran} />
      </div>
    </div>
  );
}

function ToggleRow<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { id: T; label: string }[];
  value: T;
  onChange: (id: T) => void;
}) {
  return (
    <div>
      <Label>{label}</Label>
      <div className="mt-1.5 flex flex-wrap gap-2" role="group" aria-label={label}>
        {options.map((option) => (
          <button
            key={option.id}
            type="button"
            aria-pressed={value === option.id}
            onClick={() => onChange(option.id)}
            className={`${chipBtn} flex-1`}
            style={chipStyle(value === option.id)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

const MODEL_NOTE =
  "Toy model: 8 KB pages, ~100 rows per heap page, ~200 entries per B-tree leaf page.";

// ------------------------------------------------------------------ 1
function BtreeLookupScenario() {
  const [mode, setMode] = useState<LookupMode>("email");
  const [indexOn, setIndexOn] = useState(false);
  const [ran, setRan] = useState(false);
  const [resetCount, setResetCount] = useState(0);
  const result = runLookup(mode, indexOn);
  const baseline = runLookup(mode, false);

  const change = (fn: () => void) => () => {
    fn();
    setRan(false);
  };

  return (
    <ScenarioLayout
      queryTitle="users, 1,000,000 rows"
      key={resetCount}
      onReset={change(() => {
        setMode("email");
        setIndexOn(false);
        setResetCount((c) => c + 1);
      })}
      ran={ran}
      sayThis={
        mode === "email"
          ? "An index turns a lookup from O(n) page reads into O(log n) — here, 10,000 heap pages down to 3 B-tree pages plus one heap fetch."
          : "A B-tree range query descends once, then walks linked leaf pages in sorted order — cost grows with rows matched, not table size."
      }
      lesson={{
        title: "Seq scan vs B-tree seek",
        why: "Without an index the database checks every row; at a million rows that is 10,000 page reads for one login.",
        what: "A B-tree is wide and shallow: root, one internal page, one leaf — then one heap fetch for the full row.",
        how: "Index the column the hot query filters on (email here); ranges walk linked leaves in sorted order.",
        tip: "Name the index with the query: “login by email, so users.email gets a unique B-tree.”",
        bad: "-- no index on email\nSELECT * FROM users\nWHERE email = ?;  -- scans 1M rows",
        good: "CREATE UNIQUE INDEX\n  ON users (email);",
        badWhy: "Every login reads all 10,000 heap pages. It works in dev with 100 rows and melts in production.",
      }}
      query={
        <>
          <ToggleRow
            label="Query"
            value={mode}
            onChange={(id) => change(() => setMode(id))()}
            options={[
              { id: "email", label: "Exact email" },
              { id: "range", label: "One-day range" },
            ]}
          />
          <Sql>
            {mode === "email"
              ? "SELECT * FROM users\nWHERE email =\n  'minh@example.com';"
              : "SELECT * FROM users\nWHERE created_at\n  >= '2026-12-20'\n  AND created_at\n  <  '2026-12-21';"}
          </Sql>
          <ToggleRow
            label={mode === "email" ? "Index on (email)" : "Index on (created_at)"}
            value={indexOn ? "on" : "off"}
            onChange={(id) => change(() => setIndexOn(id === "on"))()}
            options={[
              { id: "off", label: "Index OFF" },
              { id: "on", label: "Index ON" },
            ]}
          />
          {mode === "email" ? (
            <Predict
              question="With the index ON, how many pages does the email lookup read?"
              options={["About 10,000 — same as the scan", "About 4 — root, internal, leaf, heap", "About 1,000 — one per thousand rows"]}
              answerIndex={1}
              explain="The tree is only 3 levels deep at a million rows, because each page holds ~200 keys. Depth grows with log n, not n."
            />
          ) : (
            <Predict
              question="With the index ON, what dominates the one-day range cost?"
              options={["The 3-page descent", "1,400 heap trips, one per matching row", "Scanning all 10,000 heap pages"]}
              answerIndex={1}
              explain="The leaf walk is only 7 pages; fetching each full row from the heap is the real bill — which is why covering indexes exist (scenario 3)."
            />
          )}
          <button type="button" className={primaryBtn} onClick={() => setRan(true)}>
            Run query
          </button>
          <p className="text-[12px] text-zinc-500">{MODEL_NOTE}</p>
        </>
      }
      plan={
        ran ? (
          <>
            <p className="text-[15px] font-bold text-zinc-50">{result.plan}</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Counter label="Index pages" value={fmt(result.indexPages)} />
              <Counter label="Heap trips" value={fmt(result.heapTrips)} />
              <Counter
                label="Total touches"
                value={fmt(result.totalPages)}
                tone={result.totalPages > 1000 ? "bad" : "good"}
              />
              <Counter label="Rows returned" value={fmt(result.rowsReturned)} />
            </div>
            <p className="text-[13px] text-zinc-300">
              Rows examined: <strong className="text-zinc-50">{fmt(result.rowsExamined)}</strong>
              {indexOn
                ? ` — vs ${fmt(baseline.totalPages)} pages for the sequential scan.`
                : ` of ${fmt(USERS_ROWS)} — with no index there is no shortcut, so every page is read.`}
            </p>
            <PagesBar label="This run (log scale)" pages={result.totalPages} max={USERS_HEAP_PAGES} />
            <PagesBar label="Sequential scan baseline (log scale)" pages={baseline.totalPages} max={USERS_HEAP_PAGES} />
            <ol className="space-y-1.5">
              {result.path.map((step, i) => (
                <li
                  key={step}
                  className="rounded-lg border border-white/[0.06] bg-white/[0.04] px-2.5 py-2 font-mono text-[12px] leading-relaxed text-zinc-200"
                >
                  <span className="text-violet-300">{i + 1}. </span>
                  {step}
                </li>
              ))}
            </ol>
            {mode === "range" && indexOn && (
              <p className="text-[13px] leading-relaxed text-zinc-300">
                Note the heap fetches: 1,400 matching rows still cost 1,400 heap trips.
                If the range matched a large fraction of the table, the planner would
                give up on the index and seq-scan instead — that crossover is real.
              </p>
            )}
          </>
        ) : (
          <p className="text-[14px] text-zinc-400">
            Pick a query, toggle the index, predict, then run. Watch total pages —
            that counter is the whole lesson.
          </p>
        )
      }
    />
  );
}

// ------------------------------------------------------------------ 2
function CompositePrefixScenario() {
  const [queryId, setQueryId] = useState<CompositeQueryId>("city-date");
  const [ran, setRan] = useState(false);
  const [resetCount, setResetCount] = useState(0);
  const result = COMPOSITE_QUERIES.find((q) => q.id === queryId) ?? COMPOSITE_QUERIES[0];
  const verdictLabel =
    result.verdict === "full-seek"
      ? "✓ Full seek"
      : result.verdict === "partial-seek"
        ? "◐ Partial seek + filter"
        : "✗ No efficient seek → seq scan";
  const verdictColor =
    result.verdict === "full-seek" ? "#66bb6a" : result.verdict === "partial-seek" ? "#ffb74d" : "#e57373";

  return (
    <ScenarioLayout
      queryTitle="events, 1,200,000 rows"
      key={resetCount}
      onReset={() => {
        setQueryId("city-date");
        setRan(false);
        setResetCount((c) => c + 1);
      }}
      ran={ran}
      sayThis="Composite indexes follow the leftmost-prefix rule — equality columns first, then the range or sort column — because entries are sorted by the first column, then the second within it."
      lesson={{
        title: "Leftmost-prefix rule",
        why: "One composite index can serve several queries — but only ones that start from its leftmost column.",
        what: "Entries sort by city, then date within city, then status. A filter on date alone finds matches scattered across every city block.",
        how: "Order columns: equality filters first, range/sort column last. (city, event_date, status) serves city and city+date seeks.",
        tip: "When you name a composite index, say the column order and why — that is the part interviewers probe.",
        bad: "CREATE INDEX ON events\n  (event_date, city);\n-- city-only query can't seek",
        good: "CREATE INDEX ON events\n  (city, event_date, status);",
        badWhy: "Leading with date strands the common city query: SF rows are scattered across every date block.",
      }}
      query={
        <>
          <Sql>{"CREATE INDEX ON events\n  (city, event_date, status);"}</Sql>
          <div>
            <Label>Query filter</Label>
            <div className="mt-1.5 grid grid-cols-2 gap-2" role="group" aria-label="Query filter">
              {COMPOSITE_QUERIES.map((q) => (
                <button
                  key={q.id}
                  type="button"
                  aria-pressed={queryId === q.id}
                  onClick={() => {
                    setQueryId(q.id);
                    setRan(false);
                  }}
                  className={chipBtn}
                  style={chipStyle(queryId === q.id)}
                >
                  {q.label}
                </button>
              ))}
            </div>
          </div>
          <Sql>{`SELECT * FROM events\n${result.sql};`}</Sql>
          <Predict
            question="Which filter can NOT use this index to seek?"
            options={["city only", "city + date", "date only, without city"]}
            answerIndex={2}
            explain="Date is second in the sort order, so one date's entries are scattered across all 40 city blocks — there is no single place to jump to."
          />
          <button type="button" className={primaryBtn} onClick={() => setRan(true)}>
            Run query — ask the planner
          </button>
          <p className="text-[12px] text-zinc-500">
            {MODEL_NOTE} 400 cities, ~100 events per city per day, 4 statuses.
          </p>
        </>
      }
      plan={
        ran ? (
          <>
            <p className="text-[15px] font-bold" style={{ color: verdictColor }}>
              {verdictLabel}
            </p>
            <p className="text-[14px] text-zinc-200">{result.plan}</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Counter label="Index pages" value={fmt(result.indexPages)} />
              <Counter label="Heap trips" value={fmt(result.heapTrips)} />
              <Counter
                label="Total touches"
                value={fmt(result.totalPages)}
                tone={result.verdict === "no-seek" ? "bad" : result.verdict === "partial-seek" ? "warn" : "good"}
              />
              <Counter label="Rows returned" value={fmt(result.rowsReturned)} />
            </div>
            <p className="text-[13px] leading-relaxed text-zinc-300">
              Rows scanned: <strong className="text-zinc-50">{fmt(result.rowsScanned)}</strong> of{" "}
              {fmt(EVENTS_ROWS)}. {result.why}
            </p>
            <div>
              <Label>Index order (sample) — green returned, amber scanned, grey untouched</Label>
              <div className="mt-1.5 overflow-hidden rounded-xl border border-white/10">
                {COMPOSITE_SAMPLE.map((row, i) => {
                  const match = compositeSampleMatch(queryId, row);
                  return (
                    <p
                      key={i}
                      className="flex flex-wrap gap-x-3 px-3 py-1.5 font-mono text-[12px]"
                      style={{
                        background:
                          match === "returned"
                            ? "rgba(102,187,106,0.18)"
                            : match === "scanned"
                              ? "rgba(255,183,77,0.14)"
                              : "transparent",
                        color: match === "untouched" ? "#71717a" : "#e4e4e7",
                        borderBottom: "1px solid rgba(255,255,255,0.05)",
                      }}
                    >
                      <span className="w-10 font-bold">{row.city}</span>
                      <span>{row.date}</span>
                      <span>{row.status}</span>
                      <span className="ml-auto">
                        {match === "returned" ? "✓ returned" : match === "scanned" ? "scanned" : ""}
                      </span>
                    </p>
                  );
                })}
              </div>
              <p className="mt-1.5 text-[12px] text-zinc-500">
                Sorted city → date → status. Try “date only”: green matches scatter
                across city blocks, so the planner seq-scans the heap and never
                touches this index. (Newer Postgres/MySQL can sometimes skip-scan
                a low-cardinality first column — interview basics: leftmost prefix.)
              </p>
            </div>
          </>
        ) : (
          <p className="text-[14px] text-zinc-400">
            Same index, five different filters. Predict which ones seek, then run each
            and compare rows scanned.
          </p>
        )
      }
    />
  );
}

// ------------------------------------------------------------------ 3
function CoveringScenario() {
  const [includeId, setIncludeId] = useState(false);
  const [selectDescription, setSelectDescription] = useState(false);
  const [ran, setRan] = useState(false);
  const [resetCount, setResetCount] = useState(0);
  const result = runCovering({ includeId, selectDescription });

  const change = (fn: () => void) => () => {
    fn();
    setRan(false);
  };

  return (
    <ScenarioLayout
      queryTitle="events, city + date = 100 rows"
      key={resetCount}
      onReset={change(() => {
        setIncludeId(false);
        setSelectDescription(false);
        setResetCount((c) => c + 1);
      })}
      ran={ran}
      sayThis="A covering index stores every column the query needs — with INCLUDE for payload columns — so the database answers from the index alone and skips 100 heap trips."
      lesson={{
        title: "Covering index / index-only scan",
        why: "Finding rows in the index is half the cost; fetching each full row from the heap is the other half.",
        what: "If every selected column is in the index, the heap trip disappears: an index-only scan.",
        how: "Put filter columns in the key, payload columns in INCLUDE (id here; MySQL/InnoDB already stores the PK in secondary indexes). Don't INCLUDE fat columns like description — they bloat every leaf page.",
        tip: "Mention the visibility-map nuance: index-only still confirms rows are visible, usually from an in-memory bitmap.",
        bad: "SELECT id, city, event_date\nFROM events WHERE city='SF'\n  AND event_date = ?;\n-- index (city, event_date)\n-- → 100 heap trips for id",
        good: "CREATE INDEX ON events\n  (city, event_date)\n  INCLUDE (id);",
        badWhy: "The seek is fast, then 100 random heap fetches dominate the query — the classic hidden cost.",
      }}
      query={
        <>
          <Sql>
            {`SELECT id, city, event_date${selectDescription ? ",\n  description" : ""}\nFROM events\nWHERE city = 'SF'\n  AND event_date = '2026-12-20';`}
          </Sql>
          <ToggleRow
            label="Index definition"
            value={includeId ? "include" : "plain"}
            onChange={(id) => change(() => setIncludeId(id === "include"))()}
            options={[
              { id: "plain", label: "(city, event_date)" },
              { id: "include", label: "+ INCLUDE (id)" },
            ]}
          />
          <ToggleRow
            label="Also select description?"
            value={selectDescription ? "yes" : "no"}
            onChange={(id) => change(() => setSelectDescription(id === "yes"))()}
            options={[
              { id: "no", label: "No" },
              { id: "yes", label: "Yes, + description" },
            ]}
          />
          <Predict
            question="With INCLUDE (id) and no description, how many heap trips?"
            options={["100 — one per row", "1 — one shared trip", "0 — index-only scan"]}
            answerIndex={2}
            explain="id, city and event_date all live in the index entries, so nothing needs the heap. Add description back and the trips return."
          />
          <button type="button" className={primaryBtn} onClick={() => setRan(true)}>
            Run query
          </button>
        </>
      }
      plan={
        ran ? (
          <>
            <p
              className="text-[15px] font-bold"
              style={{ color: result.heapTrips === 0 ? "#66bb6a" : "#ffb74d" }}
            >
              {result.plan}
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Counter label="Index pages" value={fmt(result.indexPages)} />
              <Counter
                label="Heap trips"
                value={fmt(result.heapTrips)}
                tone={result.heapTrips === 0 ? "good" : "warn"}
              />
              <Counter label="Total touches" value={fmt(result.totalPages)} />
              <Counter label="Rows returned" value={fmt(result.rowsReturned)} />
            </div>
            <div>
              <Label>{`Heap trips — one dot per matching row (${EVENTS_PER_CITY_DAY})`}</Label>
              <div
                className="mt-1.5 grid grid-cols-10 gap-1"
                role="img"
                aria-label={`${result.heapTrips} of ${EVENTS_PER_CITY_DAY} rows needed a heap trip`}
              >
                {Array.from({ length: EVENTS_PER_CITY_DAY }, (_, i) => (
                  <span
                    key={i}
                    aria-hidden
                    className="aspect-square rounded-full"
                    style={{
                      background: i < result.heapTrips ? "#ffb74d" : "rgba(102,187,106,0.35)",
                    }}
                  />
                ))}
              </div>
              <p className="mt-1.5 text-[12px] text-zinc-500">
                Amber = trip to the heap. Green = answered from the index entry.
              </p>
            </div>
            <p className="text-[13px] leading-relaxed text-zinc-300">{result.why}</p>
          </>
        ) : (
          <p className="text-[14px] text-zinc-400">
            The seek finds 100 rows either way. The question is what happens next —
            toggle INCLUDE and description, predict, then run.
          </p>
        )
      }
    />
  );
}

// ------------------------------------------------------------------ 4
function WriteCostScenario() {
  const [indexCount, setIndexCount] = useState<number>(1);
  const [workload, setWorkload] = useState<WorkloadId>("oltp");
  const [engine, setEngine] = useState<"btree" | "lsm">("btree");
  const [ran, setRan] = useState(false);
  const [resetCount, setResetCount] = useState(0);
  const btreeResult = runWriteCost(indexCount);
  const result = engine === "lsm" ? runLsmWriteCost() : btreeResult;
  const verdict = writeVerdict(workload, indexCount);
  const demand = WORKLOADS[workload].writesPerSec;

  const change = (fn: () => void) => () => {
    fn();
    setRan(false);
  };

  return (
    <ScenarioLayout
      queryTitle="INSERT one row, then 10,000"
      key={resetCount}
      onReset={change(() => {
        setIndexCount(1);
        setWorkload("oltp");
        setEngine("btree");
        setResetCount((c) => c + 1);
      })}
      ran={ran}
      sayThis="Every index taxes every write — heap plus one update per index — so I add indexes per hot query, and for write-flood workloads I'd pick an LSM store that appends and merges instead of updating pages in place."
      lesson={{
        title: "Indexes tax writes",
        why: "Reads get faster, but each insert/update must maintain every index — random page updates, plus disk space.",
        what: "Write cost = 1 heap write + N index updates. At 6 indexes one insert is 7 writes.",
        how: "Index per hot query, not per column. Write-heavy logging: few indexes, batching, or an LSM engine (memtable → SSTables → compaction).",
        tip: "Always pair an index proposal with its write cost — “and it costs one extra update per insert.”",
        bad: "-- index every column\nCREATE INDEX ON logs (a);\nCREATE INDEX ON logs (b);\nCREATE INDEX ON logs (c); -- …",
        good: "-- index the one hot filter\nCREATE INDEX ON logs\n  (service, created_at);",
        badWhy: "A logging table inserting 5,000 rows/s pays 6 index updates per row to serve reads that rarely come.",
      }}
      query={
        <>
          <Sql>{"INSERT INTO events (...)\nVALUES (...);"}</Sql>
          <div>
            <Label>Indexes on the table</Label>
            <div className="mt-1.5 flex gap-2" role="group" aria-label="Indexes on the table">
              {INDEX_COUNT_OPTIONS.map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-pressed={indexCount === n}
                  onClick={change(() => setIndexCount(n))}
                  className={`${chipBtn} flex-1`}
                  style={chipStyle(indexCount === n)}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>
          <ToggleRow
            label="Workload"
            value={workload}
            onChange={(id) => change(() => setWorkload(id))()}
            options={[
              { id: "oltp", label: "Read-heavy OLTP" },
              { id: "logging", label: "Write-heavy logging" },
            ]}
          />
          <p className="text-[13px] text-zinc-400">
            {WORKLOADS[workload].label}: {fmt(WORKLOADS[workload].readsPerSec)} reads/s,{" "}
            {fmt(demand)} writes/s.
          </p>
          <Predict
            question="With 6 indexes, how many writes does one INSERT become?"
            options={["1 — indexes update themselves", "6 — one per index", "7 — heap + 6 indexes"]}
            answerIndex={2}
            explain="The row lands in the heap, then every index gets its own entry updated — 1 + 6 = 7 writes, most of them random page touches."
          />
          <button type="button" className={primaryBtn} onClick={() => setRan(true)}>
            Run insert
          </button>
          <p className="text-[12px] text-zinc-500">
            Toy latency model: 0.20 ms heap append + 0.15 ms per index update.
          </p>
        </>
      }
      plan={
        ran ? (
          <>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Counter label={engine === "lsm" ? "Appends / insert" : "Writes / insert"} value={fmt(result.writesPerInsert)} tone={engine === "btree" && indexCount >= 6 ? "warn" : undefined} />
              <Counter label="Bulk 10k writes" value={fmt(result.bulkWrites)} />
              <Counter label="Insert latency" value={`${result.insertMs.toFixed(2)} ms`} />
              <Counter label="Max inserts/s" value={fmt(result.maxInsertsPerSec)} />
            </div>
            <div>
              <Label>{engine === "lsm" ? "Write path (LSM)" : "Write fan-out (B-tree)"}</Label>
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5 font-mono text-[12px]">
                <span className="rounded-lg border border-sky-400/40 bg-sky-500/10 px-2 py-1.5 text-sky-100">
                  {engine === "lsm" ? "INSERT → memtable + WAL append" : "INSERT → heap"}
                </span>
                {engine === "btree" && Array.from({ length: indexCount }, (_, i) => (
                  <span
                    key={i}
                    className="rounded-lg border border-amber-400/40 bg-amber-500/10 px-2 py-1.5 text-amber-100"
                  >
                    + index {i + 1}
                  </span>
                ))}
                {engine === "lsm" && (
                  <span className="text-zinc-400">— indexes merge later, in compaction.</span>
                )}
                {engine === "btree" && indexCount === 0 && (
                  <span className="text-zinc-400">— and nothing else. Reads pay instead.</span>
                )}
              </div>
            </div>
            <p
              className="rounded-xl border px-3 py-2.5 text-[13px] leading-relaxed"
              style={{
                borderColor: verdict.keepsUp ? "rgba(102,187,106,0.4)" : "rgba(229,115,115,0.4)",
                background: verdict.keepsUp ? "rgba(102,187,106,0.08)" : "rgba(229,115,115,0.08)",
                color: "#e4e4e7",
              }}
            >
              {engine === "lsm"
                ? `✓ LSM appends sustain ~${fmt(result.maxInsertsPerSec)} inserts/s on one writer — the bill arrives later as compaction CPU/disk and messier reads, not insert latency.`
                : `${verdict.keepsUp ? "✓ " : "✗ "}${verdict.text} ${WORKLOADS[workload].note}`}
            </p>
            <div>
              <ToggleRow
                label="Engine comparison"
                value={engine}
                onChange={(id) => setEngine(id)}
                options={[
                  { id: "btree", label: "B-tree (update in place)" },
                  { id: "lsm", label: "LSM (append + merge)" },
                ]}
              />
              <p className="mt-2 rounded-lg bg-black/40 px-3 py-2.5 font-mono text-[12px] leading-relaxed text-zinc-200">
                {engine === "btree"
                  ? "insert → heap page + each index page\n  updated in place (random writes)\nread   → 3-page descent, predictable"
                  : "insert → memtable (memory) + WAL append\n  flush → sorted SSTable files\n  compaction merges them later\nread   → check memtable + SSTables\n  (Bloom filters skip most files)"}
              </p>
              <p className="mt-1.5 text-[13px] leading-relaxed text-zinc-300">
                {engine === "btree"
                  ? "B-trees pay write cost immediately, in random page updates — and reads stay fast and predictable."
                  : "LSM trees turn writes into sequential appends and pay later in compaction CPU/disk and messier reads. That trade wins when writes flood in (metrics, logs, wide-column stores)."}
              </p>
            </div>
          </>
        ) : (
          <p className="text-[14px] text-zinc-400">
            Scenario 1 showed what indexes save reads. This one shows the bill:
            pick an index count and a workload, predict, then run.
          </p>
        )
      }
    />
  );
}

// ------------------------------------------------------------------ 5
function IndexPickerScenario() {
  const [query, setQuery] = useState<PickerQueryId>("email");
  const [index, setIndex] = useState<PickerIndexId>("btree");
  const [ran, setRan] = useState(false);
  const [resetCount, setResetCount] = useState(0);
  const result = runPicker(query, index);
  const table = PICKER_QUERIES[query];
  const verdictLabel =
    result.verdict === "great"
      ? "✓ Works well"
      : result.verdict === "poor"
        ? "◐ Works poorly"
        : "✗ Cannot answer → seq scan";
  const verdictColor =
    result.verdict === "great" ? "#66bb6a" : result.verdict === "poor" ? "#ffb74d" : "#e57373";

  const change = (fn: () => void) => () => {
    fn();
    setRan(false);
  };

  return (
    <ScenarioLayout
      queryTitle="pick query × index type"
      key={resetCount}
      onReset={change(() => {
        setQuery("email");
        setIndex("btree");
        setResetCount((c) => c + 1);
      })}
      ran={ran}
      sayThis="B-tree by default; hash only for pure equality, geospatial cells for proximity, inverted index for full-text — the access pattern picks the structure."
      lesson={{
        title: "Right index for the query",
        why: "“Add an index” is incomplete — the structure has to match the question's shape.",
        what: "B-tree: equality + range + sort. Hash: equality only. Geohash/R-tree: 2-D proximity. Inverted: word → documents.",
        how: "Start from the access pattern, then name the structure. Specialized indexes earn their place only when the pattern demands it.",
        tip: "Defaulting to B-tree and justifying exceptions out loud is exactly the staff-level signal.",
        bad: "-- hash index, range query\nCREATE INDEX ON users\n  USING hash (created_at);\nWHERE created_at BETWEEN …",
        good: "CREATE INDEX ON users\n  (created_at);  -- B-tree",
        badWhy: "Hashing scrambles order, so the range query ignores the index and seq-scans — you paid write cost for nothing.",
      }}
      query={
        <>
          <div>
            <Label>Query type</Label>
            <div className="mt-1.5 grid grid-cols-2 gap-2" role="group" aria-label="Query type">
              {(Object.keys(PICKER_QUERIES) as PickerQueryId[]).map((id) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={query === id}
                  onClick={change(() => setQuery(id))}
                  className={chipBtn}
                  style={chipStyle(query === id)}
                >
                  {PICKER_QUERIES[id].label}
                </button>
              ))}
            </div>
          </div>
          <Sql>{`SELECT * FROM ${table.table}\n${table.sql};`}</Sql>
          <div>
            <Label>Index type</Label>
            <div className="mt-1.5 grid grid-cols-2 gap-2" role="group" aria-label="Index type">
              {(Object.keys(PICKER_INDEXES) as PickerIndexId[]).map((id) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={index === id}
                  onClick={change(() => setIndex(id))}
                  className={chipBtn}
                  style={chipStyle(index === id)}
                >
                  {PICKER_INDEXES[id].label}
                </button>
              ))}
            </div>
          </div>
          <Predict
            question="A hash index on created_at — can it answer a date-range query?"
            options={["Yes, hashing is faster", "No — hashing scrambles order", "Only for one-day ranges"]}
            answerIndex={1}
            explain="Adjacent dates hash to unrelated buckets, so “between” has no contiguous block to walk. Ranges need sorted order: B-tree."
          />
          <button type="button" className={primaryBtn} onClick={() => setRan(true)}>
            Run query
          </button>
        </>
      }
      plan={
        ran ? (
          <>
            <p className="text-[15px] font-bold" style={{ color: verdictColor }}>
              {verdictLabel}
            </p>
            <p className="text-[14px] text-zinc-200">{result.plan}</p>
            <div className="grid grid-cols-2 gap-2">
              <Counter
                label="Rows scanned"
                value={fmt(result.rowsScanned)}
                tone={result.verdict === "great" ? "good" : result.verdict === "poor" ? "warn" : "bad"}
              />
              <Counter label={`${table.table} rows`} value={fmt(table.tableRows)} />
            </div>
            <PagesBar
              label="Rows scanned vs table size (log scale)"
              pages={result.rowsScanned}
              max={table.tableRows}
              unit="rows"
            />
            <p className="text-[13px] leading-relaxed text-zinc-300">{result.why}</p>
            <p className="text-[12px] text-zinc-500">
              Try every combination: each query has a structure that fits, and the
              B-tree is great twice, poor once, useless once — the default, not
              the answer to everything. Row counts are illustrative.
            </p>
          </>
        ) : (
          <p className="text-[14px] text-zinc-400">
            Four queries, four index types, sixteen combinations. Predict the hash
            question, then hunt for each query’s “works well” pairing.
          </p>
        )
      }
    />
  );
}

// ------------------------------------------------------------------ hub
type Scenario = {
  id: string;
  title: string;
  section: string;
  blurb: string;
  Component: () => ReactNode;
};

const SCENARIOS: Scenario[] = [
  {
    id: "btree-lookup",
    title: "Seq scan vs B-tree seek",
    section: "01 · How indexes work",
    blurb: "10,000 heap pages vs a 3-page descent — plus the range leaf-walk.",
    Component: BtreeLookupScenario,
  },
  {
    id: "composite-prefix",
    title: "Composite index: leftmost prefix",
    section: "09 · Composite indexes",
    blurb: "Five filters, one (city, date, status) index — which ones seek?",
    Component: CompositePrefixScenario,
  },
  {
    id: "covering",
    title: "Covering index: skip the heap",
    section: "10 · Covering indexes",
    blurb: "INCLUDE (id) turns 100 heap trips into an index-only scan.",
    Component: CoveringScenario,
  },
  {
    id: "write-cost",
    title: "Indexes tax writes",
    section: "02 · The cost",
    blurb: "1 insert = heap + N index updates; OLTP vs logging, B-tree vs LSM.",
    Component: WriteCostScenario,
  },
  {
    id: "index-picker",
    title: "Right index for the query",
    section: "11 · Choosing in an interview",
    blurb: "B-tree, hash, geospatial, inverted — match structure to pattern.",
    Component: IndexPickerScenario,
  },
];

export function DbIndexingSimulatorHub() {
  const [activeId, setActiveId] = useState<string>(SCENARIOS[0].id);

  useEffect(() => {
    const fromHash = () => {
      const id = window.location.hash.replace("#", "");
      if (SCENARIOS.some((s) => s.id === id)) setActiveId(id);
    };
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, []);

  const pick = useCallback((id: string) => {
    setActiveId(id);
    window.history.replaceState(null, "", `#${id}`);
  }, []);

  const active = SCENARIOS.find((s) => s.id === activeId) ?? SCENARIOS[0];
  const ActiveComponent = active.Component;
  const activeIndex = SCENARIOS.findIndex((s) => s.id === active.id);
  const prev = activeIndex > 0 ? SCENARIOS[activeIndex - 1] : null;
  const next = activeIndex < SCENARIOS.length - 1 ? SCENARIOS[activeIndex + 1] : null;

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
      <p className="font-mono text-[12px] tracking-[0.18em] text-violet-300 uppercase">
        System Design · Database Indexing simulator
      </p>
      <h1 className="mt-1 text-[28px] font-extrabold tracking-tight text-zinc-50">
        Every page read, counted.
      </h1>
      <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-zinc-300">
        {SCENARIOS.length} scenarios over a deterministic fake database. Each one:
        predict first, run the query, and watch the planner’s page counter — the
        number an interviewer is really asking about. The basic “index on/off”
        demo lives in the Data Modeling simulator; this one goes deeper: planner
        choices, composite prefixes, covering scans, and write cost.
      </p>
      <div className="mt-3">
        <Link
          href="/system-design/db-indexing"
          className="inline-flex min-h-11 items-center rounded-xl border border-white/15 bg-white/[0.04] px-4 text-[15px] font-semibold text-zinc-100 transition-colors hover:border-violet-400/50 hover:bg-violet-500/10 focus-visible:outline-2 focus-visible:outline-violet-300"
        >
          ← Database Indexing study notes
        </Link>
      </div>

      <nav aria-label="Simulator scenarios" className="mt-5">
        <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {SCENARIOS.map((scenario, index) => {
            const isActive = scenario.id === active.id;
            return (
              <li key={scenario.id}>
                <button
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => pick(scenario.id)}
                  className="min-h-11 w-full rounded-xl border px-3 py-2.5 text-left focus-visible:outline-2 focus-visible:outline-violet-300"
                  style={chipStyle(isActive)}
                >
                  <span className="block font-mono text-[12px] tracking-wide text-violet-300 uppercase">
                    {String(index + 1).padStart(2, "0")} · {scenario.section}
                  </span>
                  <span className="mt-0.5 block text-[15px] font-semibold">
                    {scenario.title}
                  </span>
                  <span className="mt-0.5 block text-[13px] leading-snug text-zinc-400">
                    {scenario.blurb}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      <div className="mt-6 border-t border-white/10 pt-6">
        <p className="font-mono text-[12px] tracking-[0.18em] text-violet-300 uppercase">
          {active.section}
        </p>
        <h2 className="mt-1 text-[24px] font-extrabold tracking-tight text-zinc-50">
          {active.title}
        </h2>
        <p className="mt-1 max-w-2xl text-[15px] text-zinc-300">{active.blurb}</p>
        <div className="mt-5">
          {/* Key remounts the scenario so state never leaks across picks. */}
          <ActiveComponent key={active.id} />
        </div>
      </div>

      <div className="mt-8 flex flex-wrap gap-2 border-t border-white/10 pt-5">
        {prev && (
          <button
            type="button"
            onClick={() => pick(prev.id)}
            className="min-h-11 flex-1 rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2.5 text-left text-[14px] font-semibold text-zinc-100 hover:border-violet-400/50 focus-visible:outline-2 focus-visible:outline-violet-300"
          >
            ← {prev.title}
          </button>
        )}
        {next && (
          <button
            type="button"
            onClick={() => pick(next.id)}
            className="min-h-11 flex-1 rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2.5 text-right text-[14px] font-semibold text-zinc-100 hover:border-violet-400/50 focus-visible:outline-2 focus-visible:outline-violet-300"
          >
            {next.title} →
          </button>
        )}
      </div>
    </div>
  );
}
