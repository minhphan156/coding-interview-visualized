"use client";

// Sharding simulator: Request / Router / Shards. Tap an action, the
// router log shows the routing decision (key, hash/range/directory),
// and shard load bars + counts show server truth. Fake in-browser only,
// deterministic seeded data from @/lib/sharding/simulator.

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  Predict, ScenarioShell, StatePanel, chipBtn, chipStyle, ghostBtn,
  panelClass, panelTitleClass, primaryBtn, useWire,
  type Lesson, type ScenarioDef,
} from "@/components/sim-chrome";
import {
  SHARD_KEY_VERDICTS, consistentHashMovedKeys, crossShardQuery,
  distributeUsers, hotSpotLoads, moduloMovedKeys, routeQuery, runTransfer,
  type HotSpotMode, type RoutingStrategy, type ShardKey,
} from "@/lib/sharding/simulator";

const fmt = (n: number) => n.toLocaleString("en-US");

/** Shard load bars — the Shards panel's server truth. */
function ShardBars({ title, caption, loads, unit }: {
  title: string; caption: string; loads: number[]; unit: string;
}) {
  const max = Math.max(...loads, 1);
  const total = loads.reduce((a, b) => a + b, 0);
  return (
    <section className={panelClass} aria-label="Shards">
      <h2 className={panelTitleClass}>🧩 Shards — server truth</h2>
      <p className="mt-1 text-[13px] text-zinc-400">{caption}</p>
      <div className="mt-3 space-y-2.5">
        {loads.map((load, i) => {
          const pct = Math.round((load / max) * 100);
          const hot = load > (total / loads.length) * 2 && loads.length > 1;
          return (
            <div key={i}>
              <div className="flex items-baseline justify-between gap-2 text-[13px]">
                <span className="font-mono font-bold" style={{ color: hot ? "#e57373" : "#66bb6a" }}>
                  {title} {String.fromCharCode(65 + i)}{hot ? " 🔥" : ""}
                </span>
                <span className="font-mono text-zinc-300">{fmt(load)} {unit}</span>
              </div>
              <div aria-hidden className="mt-1 h-3 overflow-hidden rounded-full bg-white/[0.07]">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{ width: `${Math.max(pct, load > 0 ? 2 : 0)}%`, background: hot ? "#e57373" : "#66bb6a" }}
                />
              </div>
            </div>
          );
        })}
      </div>
      <p className="mt-3 font-mono text-[13px] text-zinc-300">
        total: {fmt(total)} {unit} across {loads.length} shards
      </p>
    </section>
  );
}

function Chips<T extends string>({ label, options, value, onPick, disabled }: {
  label: string;
  options: { id: T; label: string }[];
  value: T;
  onPick: (id: T) => void;
  disabled?: boolean;
}) {
  return (
    <div>
      <p className="mb-1.5 text-[13px] font-semibold text-zinc-300">{label}</p>
      <div className="flex flex-wrap gap-2" role="group" aria-label={label}>
        {options.map((option) => (
          <button
            key={option.id}
            type="button"
            aria-pressed={value === option.id}
            disabled={disabled}
            onClick={() => onPick(option.id)}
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

function Toggle({ label, on, onFlip, disabled }: {
  label: string; on: boolean; onFlip: () => void; disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      disabled={disabled}
      onClick={onFlip}
      className="flex min-h-11 w-full items-center justify-between gap-3 rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-left text-[14px] font-medium text-zinc-100 focus-visible:outline-2 focus-visible:outline-violet-300 disabled:opacity-50"
    >
      <span>{label}</span>
      <span
        aria-hidden
        className="shrink-0 rounded-full px-2.5 py-0.5 font-mono text-[12px] font-bold"
        style={{
          background: on ? "rgba(229,115,115,0.2)" : "rgba(102,187,106,0.18)",
          color: on ? "#e57373" : "#66bb6a",
        }}
      >
        {on ? "ON" : "OFF"}
      </span>
    </button>
  );
}

const lesson = (l: Lesson): Lesson => l;

// ── 1 · Shard key ──────────────────────────────────────────────
function ShardKeyScenario() {
  const wire = useWire();
  const [key, setKey] = useState<ShardKey>("is_premium");
  const [loads, setLoads] = useState<number[]>([0, 0, 0, 0]);
  const [verdict, setVerdict] = useState<string | null>(null);

  const run = async () => {
    const counts = distributeUsers(key, 1000, 4);
    await wire.fire(
      { method: "POST", path: `/users/bulk?n=1000&shard_key=${key}` },
      {
        status: 201,
        body: { shard_key: key, per_shard: counts },
        note: SHARD_KEY_VERDICTS[key],
      },
    );
    setLoads(counts);
    setVerdict(SHARD_KEY_VERDICTS[key]);
  };
  const reset = () => { wire.resetLog(); setKey("is_premium"); setLoads([0, 0, 0, 0]); setVerdict(null); };

  return (
    <ScenarioShell
      phoneLabel="📥 Request"
      wireTitle="🧭 Router — routing decisions"
      phoneTitle="pick a shard key, add 1,000 users"
      wire={wire}
      onReset={reset}
      lesson={lesson({
        title: "The shard key decides balance",
        why: "A skewed key overloads one shard no matter how many you add.",
        what: "High cardinality, even distribution, aligned with queries.",
        how: "Try each key with the same 1,000 seeded users and compare bars.",
        tip: "Say this in the interview: “I shard by user_id — many values, even spread, and queries are already per-user.”",
        bad: "shard_by(is_premium)",
        good: "shard_by(user_id)",
        badWhy: "A boolean makes two piles; the free pile holds almost everyone.",
      })}
      state={
        <ShardBars title="Shard" unit="users" loads={loads}
          caption={verdict ?? "No users yet — pick a key and add 1,000."} />
      }
      phone={<>
        <Predict
          question="Which key spreads 1,000 users most evenly over 4 shards?"
          options={["is_premium (boolean)", "created_at (today)", "country (90% US)", "user_id (hashed)"]}
          answerIndex={3}
          explain="Only user_id has many values with no dominant one. The others pile users onto one shard."
        />
        <Chips label="Shard key" value={key} onPick={setKey} disabled={wire.busy}
          options={[
            { id: "is_premium", label: "is_premium" },
            { id: "created_at", label: "created_at" },
            { id: "country", label: "country" },
            { id: "user_id", label: "user_id ✓" },
          ]} />
        <button type="button" className={primaryBtn} disabled={wire.busy} onClick={run}>
          Run trial: add 1,000 users, key = {key}
        </button>
        <p className="text-[13px] text-zinc-400">
          Each run is a fresh trial with the same seeded population
          (10% premium, 90% US, writes dated today) — only the key changes.
        </p>
      </>}
    />
  );
}

// ── 2 · Routing ────────────────────────────────────────────────
function RoutingScenario() {
  const wire = useWire();
  const [strategy, setStrategy] = useState<RoutingStrategy>("range");
  const [directoryDown, setDirectoryDown] = useState(false);
  const [rows, setRows] = useState<{ label: string; value: string; tone?: "good" | "bad" | "warn" }[]>([
    { label: "last query", value: "none yet" },
  ]);

  const run = async (query: "point" | "range") => {
    const result = routeQuery(strategy, query, 4, directoryDown);
    const path = query === "point" ? "/users/12345" : "/users?range=500..600";
    await wire.fire(
      { method: "GET", path, headers: { "x-routing": strategy } },
      result.error
        ? { status: 503, body: { error: result.error }, note: result.routerNote }
        : {
            status: 200,
            body: { shards_touched: result.shardsTouched, lookup_steps: result.lookupSteps },
            note: result.routerNote,
          },
    );
    setRows([
      { label: "strategy", value: strategy },
      { label: "query", value: query === "point" ? "get user 12345" : "scan users 500–600" },
      {
        label: "shards touched",
        value: result.error ? "0 — routing failed" : String(result.shardsTouched),
        tone: result.error ? "bad" : result.shardsTouched === 1 ? "good" : "warn",
      },
      { label: "extra lookup steps", value: String(result.lookupSteps) },
    ]);
  };
  const reset = () => {
    wire.resetLog(); setStrategy("range"); setDirectoryDown(false);
    setRows([{ label: "last query", value: "none yet" }]);
  };

  return (
    <ScenarioShell
      phoneLabel="📥 Request"
      wireTitle="🧭 Router — routing decisions"
      phoneTitle="same queries, three routing rules"
      wire={wire}
      onReset={reset}
      lesson={lesson({
        title: "Range vs hash vs directory routing",
        why: "The distribution rule decides which queries stay on one shard.",
        what: "Range keeps neighbors together; hash spreads; directory looks up.",
        how: "Run the point query and the range scan under each strategy.",
        tip: "Say this in the interview: “Hash by default for even spread; range only when scans or tenants follow ranges.”",
        bad: "directory lookup on every request, no fallback",
        good: "hash(user_id) — routing computed, no dependency",
        badWhy: "The directory adds latency to every request and is a single point of failure.",
      })}
      state={
        <StatePanel title="🧩 Shards — touched" caption="How many shards the last query actually hit." rows={rows} />
      }
      phone={<>
        <Predict
          question="Under hash routing, how many shards does a scan of users 500–600 touch?"
          options={["1 shard", "2 shards", "All 4 shards"]}
          answerIndex={2}
          explain="Hashing scatters neighboring ids everywhere, so a range scan scatters to every shard and merges."
        />
        <Chips label="Routing strategy" value={strategy} onPick={setStrategy} disabled={wire.busy}
          options={[
            { id: "range", label: "Range" },
            { id: "hash", label: "Hash" },
            { id: "directory", label: "Directory" },
          ]} />
        <button type="button" className={primaryBtn} disabled={wire.busy} onClick={() => run("point")}>
          Point query: get user 12345
        </button>
        <button type="button" className={ghostBtn} disabled={wire.busy} onClick={() => run("range")}>
          Range query: scan users 500–600
        </button>
        <Toggle label="Directory service is DOWN" on={directoryDown}
          onFlip={() => setDirectoryDown((v) => !v)} disabled={wire.busy} />
        <p className="text-[13px] text-zinc-400">
          Flip the directory down, pick Directory, and run a query — then
          try the same with Hash.
        </p>
      </>}
    />
  );
}

// ── 3 · Hot spot ───────────────────────────────────────────────
function HotSpotScenario() {
  const wire = useWire();
  const [mode, setMode] = useState<HotSpotMode>("normal");
  const [loads, setLoads] = useState<number[]>(hotSpotLoads("normal"));

  const apply = async (next: HotSpotMode, note: string) => {
    await wire.fire(
      { method: "POST", path: `/traffic/${next}` },
      { status: 200, body: { mode: next, per_shard_req_min: hotSpotLoads(next) }, note },
    );
    setMode(next);
    setLoads(hotSpotLoads(next));
  };
  const reset = () => { wire.resetLog(); setMode("normal"); setLoads(hotSpotLoads("normal")); };

  return (
    <ScenarioShell
      phoneLabel="📥 Request"
      wireTitle="🧭 Router — routing decisions"
      phoneTitle="celebrity traffic on user_id shards"
      wire={wire}
      onReset={reset}
      lesson={lesson({
        title: "Hashing spreads keys, not fame",
        why: "One hot key overloads its shard while the rest idle.",
        what: "Isolate hot keys, or split them with a bucketed compound key.",
        how: "Send celebrity traffic, then apply each fix and watch the bars.",
        tip: "Say this in the interview: “Hashing spreads ordinary users; celebrity-scale keys get isolated to dedicated shards.”",
        bad: "hash(user_id) and hope load is even",
        good: "isolate hot keys + per-shard CPU/latency alerts",
        badWhy: "Even key spread is not even traffic when one key is 1000× hotter.",
      })}
      state={
        <ShardBars title="Shard" unit="req/min" loads={loads}
          caption={
            mode === "normal" ? "Ordinary users, hashed evenly: ~100 req/min each."
            : mode === "celebrity" ? "⭐ Celebrity account hashes to shard B: 100,100 req/min — 1000× a normal user."
            : mode === "isolated" ? "Celebrity isolated on dedicated shard E (make it bigger + cache her profile); ordinary shards back to ~100."
            : "Bucketed key hash(user_id + bucket) splits her traffic across all 4 — still 25,100 each, so capacity/cache must grow too. (A date suffix only spreads over time.)"
          } />
      }
      phone={<>
        <Predict
          question="Users are hashed evenly. A celebrity gets 1000× normal traffic. What happens?"
          options={["Load stays even — hashing balances it", "Her shard drowns; others idle", "All shards slow equally"]}
          answerIndex={1}
          explain="All her traffic shares one key value, so it all routes to one shard. Hashing can't split a single key."
        />
        <button type="button" className={primaryBtn} disabled={wire.busy}
          onClick={() => apply("celebrity", "Every profile view, like, and message for the celebrity routes to shard B.")}>
          ⭐ Send celebrity traffic
        </button>
        <button type="button" className={ghostBtn} disabled={wire.busy}
          onClick={() => apply("isolated", "Directory-style move: celebrity key now lives on dedicated shard E.")}>
          Fix A: isolate celebrity to dedicated shard
        </button>
        <button type="button" className={ghostBtn} disabled={wire.busy}
          onClick={() => apply("compound", "Salt each request with a bucket: hash(user_id + bucket) splits today's traffic. A date suffix alone would not.")}>
          Fix B: bucketed key hash(user_id + bucket)
        </button>
        <button type="button" className={ghostBtn} disabled={wire.busy}
          onClick={() => apply("normal", "Back to ordinary traffic only.")}>
          Back to normal traffic
        </button>
      </>}
    />
  );
}

// ── 4 · Cross-shard ────────────────────────────────────────────
function CrossShardScenario() {
  const wire = useWire();
  const [cacheOn, setCacheOn] = useState(false);
  const [rows, setRows] = useState<{ label: string; value: string; tone?: "good" | "bad" | "warn" }[]>([
    { label: "last query", value: "none yet" },
  ]);

  const run = async (query: "profile" | "top10") => {
    const result = crossShardQuery(query, cacheOn, 64);
    await wire.fire(
      { method: "GET", path: query === "profile" ? "/users/12345/profile" : "/posts/top10-global" },
      {
        status: 200,
        body: {
          shards_touched: result.shardsTouched,
          network_calls: result.networkCalls,
          candidate_rows: result.candidateRows,
          latency_ms: result.latencyMs,
          source: result.source,
        },
        note:
          query === "profile"
            ? "Aligned with the shard key: 1 shard, 1 call, ~5ms."
            : result.source === "cache"
              ? "Precomputed + cached: repeat request touches 0 shards."
              : "Scatter-gather: 64 shards queried, 640 candidates merged, slowest shard sets ~180ms.",
      },
    );
    setRows([
      { label: "query", value: query === "profile" ? "get profile (user 12345)" : "top-10 posts globally" },
      {
        label: "shards touched",
        value: String(result.shardsTouched),
        tone: result.shardsTouched <= 1 ? "good" : "bad",
      },
      { label: "network calls", value: String(result.networkCalls) },
      { label: "candidate rows merged", value: fmt(result.candidateRows) },
      { label: "latency", value: `~${result.latencyMs}ms` },
      { label: "source", value: result.source },
    ]);
  };
  const reset = () => {
    wire.resetLog(); setCacheOn(false);
    setRows([{ label: "last query", value: "none yet" }]);
  };

  return (
    <ScenarioShell
      phoneLabel="📥 Request"
      wireTitle="🧭 Router — routing decisions"
      phoneTitle="1 shard vs scatter-gather to 64"
      wire={wire}
      onReset={reset}
      lesson={lesson({
        title: "Scatter-gather is 64× the work",
        why: "Global queries pay per-shard cost plus tail latency.",
        what: "Cache or precompute global answers; keep common path single-shard.",
        how: "Compare profile vs top-10, then turn the cache on and repeat.",
        tip: "Say this in the interview: “Trending is precomputed and cached — no scatter-gather on the request path.”",
        bad: "GET /trending → query all 64 shards live",
        good: "background job precomputes trending → cache",
        badWhy: "64 calls and merge on every request, with the slowest shard setting latency.",
      })}
      state={
        <StatePanel title="🧩 Shards — touched" caption="Counts from the last query, exactly as computed." rows={rows} />
      }
      phone={<>
        <Predict
          question="Top-10 posts globally, sharded by user_id over 64 shards. Shards touched?"
          options={["1", "10", "All 64"]}
          answerIndex={2}
          explain="Posts live on every user shard, so the router scatters to all 64, waits, and merges 640 candidates."
        />
        <button type="button" className={primaryBtn} disabled={wire.busy} onClick={() => run("profile")}>
          Get profile: user 12345
        </button>
        <button type="button" className={ghostBtn} disabled={wire.busy} onClick={() => run("top10")}>
          Top-10 posts globally
        </button>
        <Toggle label="Cache / precompute top-10 (background job)" on={cacheOn}
          onFlip={() => setCacheOn((v) => !v)} disabled={wire.busy} />
        <p className="text-[13px] text-zinc-400">
          Turn the cache on, then run top-10 again: 0 shards touched.
          Slight staleness is fine for trending.
        </p>
      </>}
    />
  );
}

// ── 5 · Resharding ─────────────────────────────────────────────
function ReshardingScenario() {
  const wire = useWire();
  const [rows, setRows] = useState<{ label: string; value: string; tone?: "good" | "bad" | "warn" }[]>([
    { label: "keys", value: "10,000 users on 4 shards" },
    { label: "last growth", value: "none yet" },
  ]);

  const grow = async (kind: "modulo" | "consistent") => {
    const moved = kind === "modulo" ? moduloMovedKeys(10_000, 4, 5) : consistentHashMovedKeys(10_000, 4, 5);
    await wire.fire(
      { method: "POST", path: `/reshard?strategy=${kind}&from=4&to=5` },
      {
        status: 200,
        body: { keys: 10_000, keys_moved: moved, pct_moved: `${((moved / 10_000) * 100).toFixed(1)}%` },
        note:
          kind === "modulo"
            ? "hash % 4 → % 5 remaps almost every key. That's a giant data migration."
            : "The new node only claims its arcs of the ring — a fraction of keys move.",
      },
    );
    setRows([
      { label: "strategy", value: kind === "modulo" ? "plain modulo hash % N" : "consistent hashing (ring + virtual nodes)" },
      { label: "growth", value: "4 → 5 shards, 10,000 keys" },
      {
        label: "keys moved",
        value: `${fmt(moved)} of 10,000 (${((moved / 10_000) * 100).toFixed(1)}%)`,
        tone: kind === "modulo" ? "bad" : "good",
      },
      { label: "keys staying put", value: fmt(10_000 - moved) },
    ]);
  };
  const reset = () => {
    wire.resetLog();
    setRows([
      { label: "keys", value: "10,000 users on 4 shards" },
      { label: "last growth", value: "none yet" },
    ]);
  };

  return (
    <ScenarioShell
      phoneLabel="📥 Request"
      wireTitle="🧭 Router — routing decisions"
      phoneTitle="grow 4 → 5 shards, count what moves"
      wire={wire}
      onReset={reset}
      lesson={lesson({
        title: "Growth is where modulo breaks",
        why: "Resharding cost decides whether adding capacity is routine or scary.",
        what: "Consistent hashing moves a fraction; modulo moves almost everything.",
        how: "Grow the same 10,000 keys both ways and compare moved counts.",
        tip: "Say this in the interview: “Consistent hashing, so adding shards moves only a fraction of the data.”",
        bad: "shard = hash(user_id) % 4  // forever?",
        good: "consistent hashing ring + virtual nodes",
        badWhy: "Changing the modulo remaps nearly every key — most of your data migrates at once.",
      })}
      state={
        <StatePanel title="🧩 Shards — data movement" caption="Exact moved-key counts for 10,000 seeded users." rows={rows} />
      }
      phone={<>
        <Predict
          question="10,000 keys, plain hash % 4 → % 5. Roughly how many keys move?"
          options={["~2,000 (a fifth)", "~5,000 (half)", "~8,000 (almost all)"]}
          answerIndex={2}
          explain="The modulo result changes for most keys, so most rows change shard. Consistent hashing moves only ~a fifth."
        />
        <button type="button" className={primaryBtn} disabled={wire.busy} onClick={() => grow("modulo")}>
          Grow with plain modulo (% 4 → % 5)
        </button>
        <button type="button" className={ghostBtn} disabled={wire.busy} onClick={() => grow("consistent")}>
          Grow with consistent hashing (add a node)
        </button>
        <p className="text-[13px] text-zinc-400">
          Same 10,000 seeded users both times. This is the growth story:
          start with headroom (e.g. ~64 shards), add shards, move a fraction.
        </p>
      </>}
    />
  );
}

// ── 6 · Saga ───────────────────────────────────────────────────
function SagaScenario() {
  const wire = useWire();
  const [failStep2, setFailStep2] = useState(false);
  const [sameShard, setSameShard] = useState(false);
  const [balances, setBalances] = useState({ a: 100, b: 50 });
  const [steps, setSteps] = useState<string[]>(["No transfer yet. A $100 (shard 1) · B $50 (shard 2)."]);

  const run = async () => {
    const result = runTransfer({ sameShard, failStep2 });
    await wire.fire(
      {
        method: "POST",
        path: "/transfers",
        body: { from: "A", to: "B", amount: 30, same_shard: sameShard, fail_step_2: failStep2 },
      },
      {
        status: result.compensated ? 502 : 200,
        body: { balance_a: result.balanceA, balance_b: result.balanceB, compensated: result.compensated },
        note: result.compensated
          ? "Step 2 failed, so the saga compensated: A was refunded. Balances end correct."
          : sameShard && failStep2
            ? "Atomic transaction failed mid-way and rolled back — balances untouched."
            : sameShard
              ? "Both users co-located: one atomic transaction. Best design."
            : "Saga completed across shards — eventual consistency, no 2PC.",
      },
    );
    setBalances({ a: result.balanceA, b: result.balanceB });
    setSteps(result.steps);
  };
  const reset = () => {
    wire.resetLog(); setFailStep2(false); setSameShard(false);
    setBalances({ a: 100, b: 50 });
    setSteps(["No transfer yet. A $100 (shard 1) · B $50 (shard 2)."]);
  };

  return (
    <ScenarioShell
      phoneLabel="📥 Request"
      wireTitle="🧭 Router — routing decisions"
      phoneTitle="transfer $30 from A to B"
      wire={wire}
      onReset={reset}
      lesson={lesson({
        title: "Sagas, not two-phase commit",
        why: "Cross-shard writes can't share one database transaction.",
        what: "Steps with compensating actions; best is single-shard by design. Each run starts at A $100 / B $50.",
        how: "Fail step 2 and watch the refund; then co-locate both users.",
        tip: "Say this in the interview: “Transactions stay single-shard by design; cross-shard transfers are sagas with a refund step — no 2PC.”",
        bad: "2PC coordinator on every cross-shard write",
        good: "saga: deduct → add → refund if add fails",
        badWhy: "2PC is slow and fragile; a coordinator failure can wedge writes system-wide.",
      })}
      state={
        <StatePanel
          title="🧩 Shards — balances (truth)"
          caption="Total money must stay $150 in every path."
          badge={{ label: `total $${balances.a + balances.b}`, tone: balances.a + balances.b === 150 ? "good" : "bad" }}
          rows={[
            { label: "A (shard 1)", value: `$${balances.a}` },
            { label: "B (shard 2)", value: `$${balances.b}` },
            ...steps.map((step, i) => ({ label: `step ${i + 1}`, value: step })),
          ]}
        />
      }
      phone={<>
        <Predict
          question="Deduct from A succeeds, adding to B fails. What must happen next?"
          options={["Nothing — money is just gone", "Refund A (compensating action)", "Restart both shards"]}
          answerIndex={1}
          explain="Each saga step has an undo. The refund restores A, so balances end correct without 2PC."
        />
        <Toggle label="Fail step 2 (add to B times out)" on={failStep2}
          onFlip={() => setFailStep2((v) => !v)} disabled={wire.busy} />
        <Toggle label="Both users co-located on one shard" on={sameShard}
          onFlip={() => setSameShard((v) => !v)} disabled={wire.busy} />
        <button type="button" className={primaryBtn} disabled={wire.busy} onClick={run}>
          Transfer $30: A → B
        </button>
        <p className="text-[13px] text-zinc-400">
          Try all four toggle combinations. Balances must end correct —
          A $70 / B $80 on success, A $100 / B $50 after a compensated
          failure. 2PC is deliberately not offered: production avoids it.
        </p>
      </>}
    />
  );
}

const SCENARIOS: ScenarioDef[] = [
  {
    id: "shard-key",
    title: "Pick the shard key",
    section: "03 · Choosing the shard key",
    blurb: "Add 1,000 users under four candidate keys — load bars show skew vs even.",
    Component: ShardKeyScenario,
  },
  {
    id: "routing",
    title: "Range vs hash vs directory",
    section: "04–06 · Distribution strategies",
    blurb: "Same point + range queries, three routing rules — plus a directory outage.",
    Component: RoutingScenario,
  },
  {
    id: "hot-spot",
    title: "Celebrity hot spot",
    section: "07 · Hot spots",
    blurb: "1000× traffic on one key, then isolate it or split it with a bucketed key.",
    Component: HotSpotScenario,
  },
  {
    id: "cross-shard",
    title: "Scatter-gather vs cache",
    section: "08 · Cross-shard operations",
    blurb: "Profile (1 shard) vs top-10 global (64 shards) vs cached (0 shards).",
    Component: CrossShardScenario,
  },
  {
    id: "resharding",
    title: "Resharding: modulo vs consistent",
    section: "05 · Hash-based + growth",
    blurb: "Grow 4 → 5 shards over 10,000 keys and count exactly what moves.",
    Component: ReshardingScenario,
  },
  {
    id: "saga",
    title: "Money transfer saga",
    section: "09 · Consistency",
    blurb: "Deduct, add, refund on failure — balances correct in every path.",
    Component: SagaScenario,
  },
];

export function ShardingSimulatorHub() {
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
    requestAnimationFrame(() => {
      document.getElementById("sharding-sim-scenario")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }, []);

  const activeIndex = Math.max(0, SCENARIOS.findIndex((s) => s.id === activeId));
  const active = SCENARIOS[activeIndex];
  const prev = activeIndex > 0 ? SCENARIOS[activeIndex - 1] : null;
  const next = activeIndex < SCENARIOS.length - 1 ? SCENARIOS[activeIndex + 1] : null;
  const ActiveComponent = active.Component;

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
      <p className="font-mono text-[12px] tracking-[0.18em] text-violet-300 uppercase">
        System Design · Sharding simulator
      </p>
      <h1 className="mt-1 text-[28px] font-extrabold tracking-tight text-zinc-50">
        Every sharding trade-off, tappable.
      </h1>
      <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-zinc-300">
        {SCENARIOS.length} scenarios for the Sharding study page. Each one:
        predict first, tap a request, watch the router decide, and see shard
        load bars and counts show server truth. Fake in-browser only —
        deterministic seeded data, no backend.
      </p>
      <div className="mt-3">
        <Link
          href="/system-design/sharding"
          className="inline-flex min-h-11 items-center rounded-xl border border-white/15 bg-white/[0.04] px-4 text-[15px] font-semibold text-zinc-100 transition-colors hover:border-violet-400/50 hover:bg-violet-500/10 focus-visible:outline-2 focus-visible:outline-violet-300"
        >
          ← Sharding study notes
        </Link>
      </div>

      <nav aria-label="Sharding simulator scenarios" className="mt-5">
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
                  <span className="mt-0.5 block text-[15px] font-semibold">{scenario.title}</span>
                  <span className="mt-0.5 block text-[13px] leading-snug text-zinc-400">{scenario.blurb}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      <div id="sharding-sim-scenario" className="mt-6 scroll-mt-20 border-t border-white/10 pt-6">
        <p className="font-mono text-[12px] tracking-[0.18em] text-violet-300 uppercase">{active.section}</p>
        <h2 className="mt-1 text-[24px] font-extrabold tracking-tight text-zinc-50">{active.title}</h2>
        <p className="mt-1 max-w-2xl text-[15px] text-zinc-300">{active.blurb}</p>
        <div className="mt-5">
          <ActiveComponent key={active.id} />
        </div>
      </div>

      <div className="mt-8 flex flex-wrap gap-2 border-t border-white/10 pt-5">
        {prev && (
          <button type="button" onClick={() => pick(prev.id)}
            className="min-h-11 flex-1 rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2.5 text-left text-[14px] font-semibold text-zinc-100 hover:border-violet-400/50 focus-visible:outline-2 focus-visible:outline-violet-300">
            ← {prev.title}
          </button>
        )}
        {next && (
          <button type="button" onClick={() => pick(next.id)}
            className="min-h-11 flex-1 rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2.5 text-right text-[14px] font-semibold text-zinc-100 hover:border-violet-400/50 focus-visible:outline-2 focus-visible:outline-violet-300">
            {next.title} →
          </button>
        )}
      </div>
    </div>
  );
}

