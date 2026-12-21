"use client";

// Caching simulator: 5 tappable scenarios over a fake in-browser
// cache+DB. Reuses the API simulator chrome (Phone / Wire / State /
// Lesson) with cache counters instead of DB rows: latency, DB query
// count, hit rate. Pure logic lives in src/lib/caching/simulator.ts.

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Predict,
  ScenarioShell,
  StatePanel,
  chipBtn,
  chipStyle,
  ghostBtn,
  primaryBtn,
  useWire,
  type Lesson,
  type ScenarioDef,
} from "@/components/sim-chrome";
import {
  EVICTION_SEQUENCE,
  LAYER_LATENCY,
  hitRate,
  hotKeyOutcome,
  simulateEviction,
  stampedeOutcome,
  type EvictionPolicy,
  type HotKeyFix,
} from "@/lib/caching/simulator";

const pct = (n: number) => `${Math.round(n * 100)}%`;

// ── 1 · Cache-aside miss → hit → TTL expiry ────────────────────
function CacheAsideScenario() {
  const wire = useWire();
  const TTL = 30;
  const [cached, setCached] = useState<{ value: string; ttlLeft: number } | null>(null);
  const [reads, setReads] = useState(0);
  const [hits, setHits] = useState(0);
  const [dbQueries, setDbQueries] = useState(0);
  const [last, setLast] = useState<string>("No read yet — tap Read profile.");

  const read = async () => {
    if (wire.busy) return;
    if (cached && cached.ttlLeft > 0) {
      await wire.fire(
        { method: "GET", path: "/users/123/profile" },
        { status: 200, body: { name: "Minh", source: "redis", latency_ms: 1 }, note: "Cache HIT — Redis answered in ~1ms, Postgres never saw the request." },
      );
      setReads((n) => n + 1);
      setHits((n) => n + 1);
      setLast("HIT · ~1ms · DB query count unchanged.");
    } else {
      await wire.fire(
        { method: "GET", path: "/users/123/profile" },
        { status: 200, body: { name: "Minh", source: "postgres", latency_ms: 50 }, note: "Cache MISS — app queried Postgres (~50ms), then stored the copy in Redis with a 30s TTL." },
      );
      setReads((n) => n + 1);
      setDbQueries((n) => n + 1);
      setCached({ value: "Minh", ttlLeft: TTL });
      setLast("MISS · ~50ms · DB queried once, cache refilled (TTL 30s).");
    }
  };

  const advance = () => {
    if (!cached) return;
    const left = cached.ttlLeft - 10;
    if (left <= 0) {
      setCached(null);
      setLast("Clock +10s — TTL hit zero, key expired (not evicted — age, not memory pressure). Next read misses.");
    } else {
      setCached({ ...cached, ttlLeft: left });
      setLast(`Clock +10s — TTL countdown: ${left}s left.`);
    }
  };

  const reset = () => {
    if (wire.busy) return;
    wire.resetLog();
    setCached(null);
    setReads(0);
    setHits(0);
    setDbQueries(0);
    setLast("No read yet — tap Read profile.");
  };

  const lesson: Lesson = {
    title: "Cache-aside (lazy loading)",
    why: "Repeated reads should not pay disk latency or DB load every time.",
    what: "App checks Redis first; on miss it loads Postgres and fills the cache with a TTL.",
    how: "Read once (miss, ~50ms), read again (hit, ~1ms), advance the clock past the TTL and watch the next read miss again.",
    tip: "Say this in the interview: “Cache-aside — check Redis, on miss load from Postgres and populate with a TTL.”",
    bad: "redis.set(key, value)  // no TTL",
    good: "redis.set(key, value, EX 600)",
    badWhy: "No TTL means stale forever and unbounded memory. Every fill needs an expiry.",
  };

  return (
    <ScenarioShell
      phoneTitle="Profile app"
      wire={wire}
      lesson={lesson}
      onReset={reset}
      phone={
        <>
          <Predict
            question="Second read, right after the first — DB queries go up?"
            options={["Yes, every read queries Postgres", "No, Redis serves it in ~1ms"]}
            answerIndex={1}
            explain="The first read filled the cache. Until the TTL expires, reads are hits and the DB counter stays flat."
          />
          <button type="button" className={primaryBtn} disabled={wire.busy} onClick={read}>
            Read profile (GET /users/123/profile)
          </button>
          <button type="button" className={ghostBtn} disabled={!cached || wire.busy} onClick={advance}>
            ⏩ Advance clock 10s (TTL countdown)
          </button>
          <p className="text-[14px] text-zinc-300" role="status">{last}</p>
        </>
      }
      state={
        <StatePanel
          title="⚡ Cache + DB counters"
          caption="Key user:123:profile · simulated clock, TTL 30s"
          badge={{ label: `hit rate ${pct(hitRate(hits, reads))}`, tone: hits > 0 ? "good" : "warn" }}
          rows={[
            { label: "redis user:123:profile =", value: cached ? `"${cached.value}" · TTL ${cached.ttlLeft}s left` : "(empty / expired)", highlight: Boolean(cached), tone: cached ? "good" : "warn" },
            { label: "reads =", value: String(reads) },
            { label: "cache hits =", value: String(hits), tone: "good" },
            { label: "DB queries =", value: String(dbQueries), tone: dbQueries > 1 ? "warn" : undefined },
            { label: "last read =", value: last },
          ]}
        />
      }
    />
  );
}

// ── 2 · Writes & staleness ─────────────────────────────────────
function WritesScenario() {
  const wire = useWire();
  const [dbValue, setDbValue] = useState("photo-v1");
  const [cacheValue, setCacheValue] = useState<string | null>("photo-v1");
  const [pending, setPending] = useState<string | null>(null);
  const [version, setVersion] = useState(1);
  const [staleReads, setStaleReads] = useState(0);
  const [lostWrites, setLostWrites] = useState(0);
  const [last, setLast] = useState("DB and cache agree on photo-v1. Update the DB only, then read.");

  const nextVersion = () => {
    const v = version + 1;
    setVersion(v);
    return `photo-v${v}`;
  };

  const updateDbOnly = async () => {
    if (wire.busy) return;
    const v = nextVersion();
    await wire.fire(
      { method: "PUT", path: "/users/123/photo", body: { photo: v } },
      { status: 200, body: { db: v, cache: cacheValue }, note: cacheValue ? "DB updated, cache NOT invalidated — the stale window is now open." : "DB updated; cache was empty, so the next read refills fresh." },
    );
    setDbValue(v);
    setPending(null); // a newer write supersedes any pending flush
    setLast(cacheValue
      ? `DB = ${v}, cache still = ${cacheValue}. Read now to see staleness.`
      : `DB = ${v}, cache empty — next read refills fresh, no stale window.`);
  };

  const read = async () => {
    if (wire.busy) return;
    const served = cacheValue ?? dbValue;
    const stale = served !== dbValue;
    await wire.fire(
      { method: "GET", path: "/users/123/profile" },
      { status: 200, body: { photo: served, source: cacheValue ? "redis" : "postgres", stale }, note: stale ? "STALE READ — cache served the old photo while the DB has the new one." : "Fresh read — served value matches the DB." },
    );
    if (!cacheValue) setCacheValue(dbValue);
    if (stale) setStaleReads((n) => n + 1);
    setLast(stale ? `Stale read served ${served}; DB truth is ${dbValue}.` : `Fresh read: ${served}.`);
  };

  const invalidate = async () => {
    if (wire.busy) return;
    await wire.fire(
      { method: "DELETE", path: "/cache/user:123:profile" },
      { status: 200, body: { deleted: cacheValue !== null }, note: cacheValue ? "Invalidate-on-write: key deleted, next read refills from the DB — fresh." : "Nothing was cached — invalidation is a no-op; next read refills fresh anyway." },
    );
    setCacheValue(null);
    setLast("Cache key deleted. Next read misses, refills fresh from DB.");
  };

  const writeThrough = async () => {
    if (wire.busy) return;
    const v = nextVersion();
    await wire.fire(
      { method: "PUT", path: "/users/123/photo", body: { photo: v, mode: "write-through" } },
      { status: 200, body: { db: v, cache: v, write_latency_ms: 55 }, note: "Write-through: cache + DB updated before ack. Slower write (~55ms), reads always fresh." },
    );
    setDbValue(v);
    setCacheValue(v);
    setPending(null); // supersedes any pending write-behind flush
    setLast(`Write-through done: DB and cache both ${v}. No stale window.`);
  };

  const writeBehind = async () => {
    if (wire.busy) return;
    const v = nextVersion();
    await wire.fire(
      { method: "PUT", path: "/users/123/photo", body: { photo: v, mode: "write-behind" } },
      { status: 202, body: { ack: "cached", write_latency_ms: 1, flushed: false }, note: "Write-behind: acked in ~1ms from cache. DB flush is pending — crash now and this write is lost." },
    );
    setCacheValue(v);
    setPending(v);
    setLast(`Write-behind acked ${v} fast. DB still ${dbValue} until flush.`);
  };

  const flush = () => {
    if (!pending) return;
    setDbValue(pending);
    setLast(`Flushed: DB now ${pending}. The write-behind window closed safely.`);
    setPending(null);
  };

  const crash = () => {
    if (!pending) {
      setLast("No pending write-behind flush — nothing to lose. Try write-behind first.");
      return;
    }
    setLostWrites((n) => n + 1);
    setCacheValue(null);
    setLast(`💥 Cache crashed before flush — acked write ${pending} is LOST. DB still ${dbValue}; next read serves the old value.`);
    setPending(null);
  };

  const reset = () => {
    if (wire.busy) return;
    wire.resetLog();
    setDbValue("photo-v1");
    setCacheValue("photo-v1");
    setPending(null);
    setVersion(1);
    setStaleReads(0);
    setLostWrites(0);
    setLast("DB and cache agree on photo-v1. Update the DB only, then read.");
  };

  const lesson: Lesson = {
    title: "Writes: staleness, write-through, write-behind",
    why: "Two copies of the truth disagree after writes unless you design the write path.",
    what: "Invalidate-on-write closes the stale window; write-through trades write speed for freshness; write-behind trades durability for speed.",
    how: "Update DB only → read stale → invalidate → read fresh. Then compare write-through vs write-behind + crash.",
    tip: "Say this in the interview: “On writes I delete the cache entry so the next read refills fresh; write-behind only for loss-tolerant counters.”",
    bad: "db.update(photo)  // cache forgotten",
    good: "db.update(photo); redis.del(key)",
    badWhy: "Forgetting invalidation serves the old value until TTL — the classic stale-read bug.",
  };

  return (
    <ScenarioShell
      phoneTitle="Profile photo editor"
      wire={wire}
      lesson={lesson}
      onReset={reset}
      phone={
        <>
          <Predict
            question="DB updated, cache not invalidated — what does the next read serve?"
            options={["The new photo (DB wins)", "The old photo (cache wins until refresh)"]}
            answerIndex={1}
            explain="Reads check the cache first. Until invalidation or TTL expiry, the stale copy is what users see."
          />
          <button type="button" className={primaryBtn} disabled={wire.busy} onClick={updateDbOnly}>
            1 · Update DB only (no invalidation)
          </button>
          <button type="button" className={ghostBtn} disabled={wire.busy} onClick={read}>
            2 · Read profile
          </button>
          <button type="button" className={ghostBtn} disabled={wire.busy} onClick={invalidate}>
            3 · Invalidate cache key, then read again
          </button>
          <button type="button" className={ghostBtn} disabled={wire.busy} onClick={writeThrough}>
            Write-through update (slow write, always fresh)
          </button>
          <button type="button" className={ghostBtn} disabled={wire.busy} onClick={writeBehind}>
            Write-behind update (fast ack, flush pending)
          </button>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className={ghostBtn} disabled={!pending || wire.busy} onClick={flush}>
              Flush to DB
            </button>
            <button type="button" className={ghostBtn} disabled={wire.busy} onClick={crash}>
              💥 Crash cache
            </button>
          </div>
          <p className="text-[14px] text-zinc-300" role="status">{last}</p>
        </>
      }
      state={
        <StatePanel
          title="⚡ Cache + DB truth"
          caption="Consistency window made visible"
          badge={{ label: `stale reads ${staleReads} · lost writes ${lostWrites}`, tone: lostWrites > 0 ? "bad" : staleReads > 0 ? "warn" : "good" }}
          rows={[
            { label: "postgres photo =", value: dbValue },
            { label: "redis photo =", value: cacheValue ?? "(empty)", tone: cacheValue && cacheValue !== dbValue ? "warn" : "good" },
            { label: "pending flush =", value: pending ?? "none", tone: pending ? "warn" : undefined },
            { label: "agree?", value: cacheValue === dbValue ? "yes — fresh" : cacheValue === null ? "cache empty — next read refills" : "NO — stale window open", tone: cacheValue === dbValue ? "good" : "warn" },
            { label: "last =", value: last },
          ]}
        />
      }
    />
  );
}

// ── 3 · Stampede ───────────────────────────────────────────────
function StampedeScenario() {
  const wire = useWire();
  const [coalesce, setCoalesce] = useState(false);
  const [totalDbQueries, setTotalDbQueries] = useState(0);
  const [runs, setRuns] = useState(0);
  const [lastRunMelted, setLastRunMelted] = useState<boolean | null>(null);
  const [last, setLast] = useState("feed:home is cached and hot. Expire it under 100 concurrent readers.");

  const run = async () => {
    if (wire.busy) return;
    const outcome = stampedeOutcome(100, coalesce);
    await wire.fire(
      { method: "GET", path: "/feed/home ×100 concurrent" },
      {
        status: outcome.dbMelted ? 503 : 200,
        body: { db_queries: outcome.dbQueries, waiters: outcome.waitersServedFromRefill, coalescing: coalesce },
        note: coalesce
          ? "Single-flight: 1 request rebuilt the feed, 99 waited and were served from the refill."
          : "Stampede: all 100 missed at expiry and queried Postgres at once — DB CPU saturated, requests timing out.",
      },
    );
    setTotalDbQueries((n) => n + outcome.dbQueries);
    setRuns((n) => n + 1);
    setLastRunMelted(outcome.dbMelted);
    setLast(
      coalesce
        ? "With coalescing: 100 readers → 1 DB query, 99 served from refill."
        : "Without protection: 100 readers → 100 DB queries. DB melted 🔥",
    );
  };

  const reset = () => {
    if (wire.busy) return;
    wire.resetLog();
    setCoalesce(false);
    setTotalDbQueries(0);
    setRuns(0);
    setLastRunMelted(null);
    setLast("feed:home is cached and hot. Expire it under 100 concurrent readers.");
  };

  const lesson: Lesson = {
    title: "Cache stampede (thundering herd)",
    why: "A popular key expiring turns one expensive query into hundreds at the worst moment.",
    what: "Request coalescing / single-flight lets one request refill while others wait for its result.",
    how: "Run the expiry unprotected, then flip single-flight on and run it again — compare DB queries.",
    tip: "Say this in the interview: “For hot keys I coalesce refills — one rebuilds, the rest wait — plus jittered TTLs.”",
    bad: "every miss → db.query(feed)",
    good: "singleFlight(key, () => db.query(feed))",
    badWhy: "Uncoalesced misses multiply DB load exactly when the cache stops protecting it.",
  };

  return (
    <ScenarioShell
      phoneTitle="Homepage feed"
      wire={wire}
      lesson={lesson}
      onReset={reset}
      phone={
        <>
          <Predict
            question="Hot key expires with 100 readers in flight, no protection — DB queries?"
            options={["1 — they share the refill", "100 — every reader misses and queries"]}
            answerIndex={1}
            explain="Without coalescing, each concurrent miss independently rebuilds the value. That spike is the stampede."
          />
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="Single-flight toggle">
            <button type="button" aria-pressed={!coalesce} disabled={wire.busy} className={chipBtn} style={chipStyle(!coalesce)} onClick={() => setCoalesce(false)}>
              ✗ No protection
            </button>
            <button type="button" aria-pressed={coalesce} disabled={wire.busy} className={chipBtn} style={chipStyle(coalesce)} onClick={() => setCoalesce(true)}>
              ✓ Single-flight
            </button>
          </div>
          <button type="button" className={primaryBtn} disabled={wire.busy} onClick={run}>
            Expire feed:home + 100 concurrent requests
          </button>
          <p className="text-[14px] text-zinc-300" role="status">{last}</p>
        </>
      }
      state={
        <StatePanel
          title="⚡ Cache + DB counters"
          caption="feed:home · TTL expiry under load · counters illustrative (real stampedes: hundreds–thousands)"
          badge={{ label: `DB queries total ${totalDbQueries}`, tone: totalDbQueries >= 100 ? "bad" : "good" }}
          rows={[
            { label: "protection =", value: coalesce ? "single-flight ON" : "none", tone: coalesce ? "good" : "warn" },
            { label: "expiry runs =", value: String(runs) },
            { label: "DB queries (total) =", value: String(totalDbQueries), tone: totalDbQueries >= 100 ? "bad" : "good" },
            { label: "DB CPU (last run) =", value: lastRunMelted === null ? "idle" : lastRunMelted ? "saturated 🔥" : "one query — calm", tone: lastRunMelted ? "bad" : "good" },
            { label: "last =", value: last },
          ]}
        />
      }
    />
  );
}

// ── 4 · Eviction race ──────────────────────────────────────────
function EvictionScenario() {
  const wire = useWire();
  const [policy, setPolicy] = useState<EvictionPolicy>("LRU");
  const [stepIndex, setStepIndex] = useState(0); // accesses applied
  const result = simulateEviction(policy);
  const applied = result.steps.slice(0, stepIndex);
  const hitsSoFar = applied.filter((s) => s.hit).length;
  const current = stepIndex > 0 ? result.steps[stepIndex - 1] : null;
  const done = stepIndex >= EVICTION_SEQUENCE.length;

  const pickPolicy = (p: EvictionPolicy) => {
    setPolicy(p);
    setStepIndex(0);
    wire.resetLog();
  };

  const pushStep = (i: number) => {
    const st = result.steps[i];
    wire.push(
      { method: "GET", path: `/cache/${st.key}` },
      {
        status: 200,
        body: { result: st.hit ? "HIT" : "MISS", evicted: st.evicted, cache: st.cache, policy },
        note: st.hit
          ? `${st.key} served from cache.`
          : st.evicted
            ? `${st.key} missed; ${policy} evicted ${st.evicted} to make room.`
            : `${st.key} missed; cached in a free slot.`,
      },
    );
  };

  const step = () => {
    if (done) return;
    pushStep(stepIndex);
    setStepIndex((n) => n + 1);
  };

  const runAll = () => {
    for (let i = stepIndex; i < EVICTION_SEQUENCE.length; i++) pushStep(i);
    setStepIndex(EVICTION_SEQUENCE.length);
  };

  const reset = () => {
    if (wire.busy) return;
    wire.resetLog();
    setStepIndex(0);
  };

  const lesson: Lesson = {
    title: "Eviction: LRU vs LFU vs FIFO",
    why: "Memory is finite — which key leaves decides your hit rate.",
    what: "LRU evicts least recently used, LFU least frequently used, FIFO oldest inserted. TTL bounds freshness on top.",
    how: `Same sequence ${EVICTION_SEQUENCE.join(" ")} into a 3-slot cache. Step through each policy and compare final hit rates.`,
    tip: "Say this in the interview: “LRU eviction with TTLs — LRU is the safe default; LFU if popularity is stable.”",
    bad: "TTL only, no eviction policy",
    good: "allkeys-lru + per-key TTL",
    badWhy: "TTL alone does not bound memory under a write flood; you need an eviction policy too.",
  };

  const comparison = (["LRU", "LFU", "FIFO"] as EvictionPolicy[]).map((p) => {
    const r = simulateEviction(p);
    return { label: `${p} final =`, value: `${r.hits}/${EVICTION_SEQUENCE.length} hits · ${pct(r.hitRate)} hit rate`, highlight: p === policy };
  });

  return (
    <ScenarioShell
      phoneTitle="Tiny 3-slot cache"
      wire={wire}
      lesson={lesson}
      onReset={reset}
      phone={
        <>
          <Predict
            question={`Sequence ${EVICTION_SEQUENCE.join(" ")} in 3 slots — which policy hits most?`}
            options={["FIFO (oldest out)", "LFU (protect frequent keys)", "They tie"]}
            answerIndex={1}
            explain="A and B are read repeatedly. LFU protects them; FIFO evicts A despite its hits; LRU lands in between."
          />
          <div className="grid grid-cols-3 gap-2" role="group" aria-label="Eviction policy">
            {(["LRU", "LFU", "FIFO"] as EvictionPolicy[]).map((p) => (
              <button key={p} type="button" aria-pressed={policy === p} className={chipBtn} style={chipStyle(policy === p)} onClick={() => pickPolicy(p)}>
                {p}
              </button>
            ))}
          </div>
          <p className="font-mono text-[14px] text-zinc-300">
            accesses: {EVICTION_SEQUENCE.map((k, i) => (i < stepIndex ? `[${k}]` : k)).join(" ")}
          </p>
          <button type="button" className={primaryBtn} disabled={done} onClick={step}>
            {done ? "Sequence complete" : `Access next key: ${EVICTION_SEQUENCE[stepIndex]}`}
          </button>
          <button type="button" className={ghostBtn} disabled={done} onClick={runAll}>
            Run whole sequence
          </button>
          <p className="text-[14px] text-zinc-300" role="status">
            {current
              ? `Accessed ${current.key}: ${current.hit ? "HIT ✓" : `MISS${current.evicted ? ` — evicted ${current.evicted}` : ""}`}. Cache now [${current.cache.join(", ")}].`
              : "Pick a policy, then step through the accesses."}
          </p>
        </>
      }
      state={
        <StatePanel
          title="⚡ Cache slots + score"
          caption="Capacity 3 · same sequence under every policy"
          badge={{ label: `${policy} hit rate ${pct(hitRate(hitsSoFar, stepIndex))} (${hitsSoFar}/${stepIndex})`, tone: done ? "good" : "warn" }}
          rows={[
            { label: "slots =", value: current ? `[${current.cache.join("] [")}]` : "[ ] [ ] [ ]", highlight: Boolean(current?.hit) },
            { label: "last access =", value: current ? `${current.key} → ${current.hit ? "HIT" : "MISS"}${current.evicted ? `, evicted ${current.evicted}` : ""}` : "none yet" },
            ...comparison,
          ]}
        />
      }
    />
  );
}

// ── 5 · Hot key & layers ───────────────────────────────────────
function HotKeyScenario() {
  const wire = useWire();
  const [fix, setFix] = useState<HotKeyFix>("none");
  const [sent, setSent] = useState(false);
  const outcome = hotKeyOutcome(fix);

  const send = async () => {
    if (wire.busy) return;
    await wire.fire(
      { method: "GET", path: "/users/celebrity/profile ×1M/s" },
      {
        status: fix === "none" ? 503 : 200,
        body: { shard_cpu: outcome.shardCpu, p99_ms: outcome.p99Ms, absorbed_before_redis: pct(outcome.absorbedBeforeRedis) },
        note:
          fix === "none"
            ? "One key hashes to one shard: shard 1 at 100% CPU, others idle, p99 exploding — despite a great hit rate."
            : "Fix applied: load spread or absorbed before Redis, p99 back to single digits/low teens.",
      },
    );
    setSent(true);
  };

  const reset = () => {
    if (wire.busy) return;
    wire.resetLog();
    setFix("none");
    setSent(false);
  };

  const fixButtons: { id: HotKeyFix; label: string }[] = [
    { id: "none", label: "✗ No fix" },
    { id: "in-process", label: "In-process local cache" },
    { id: "replicate", label: "Replicate key ×4 shards" },
    { id: "cdn-client", label: "CDN + client (public data)" },
    { id: "rate-limit", label: "Per-key rate limit" },
  ];

  const lesson: Lesson = {
    title: "Hot keys & cache layers",
    why: "One viral key concentrates load on one shard; averages hide the bottleneck.",
    what: "Absorb hot reads in-process or at the edge, or replicate the key across shards and balance reads.",
    how: "Send celebrity traffic with no fix, then try each fix and watch shard CPU + p99. CDN/client only works for public, cacheable data. Latency stack below the counters.",
    tip: "Say this in the interview: “For hot keys, a short-TTL in-process layer in front of Redis keeps one shard from melting.”",
    bad: "one key → one shard → 1M req/s",
    good: "local 5s copy + Redis behind it",
    badWhy: "Hit rate looks perfect while a single shard saturates — distribution, not caching, is the failure.",
  };

  return (
    <ScenarioShell
      phoneTitle="Celebrity profile"
      wire={wire}
      lesson={lesson}
      onReset={reset}
      phone={
        <>
          <Predict
            question="99% hit rate, one celebrity key at 1M req/s — what breaks?"
            options={["Nothing, hits are cheap", "The one Redis shard holding that key"]}
            answerIndex={1}
            explain="A key lives on one shard. All its traffic lands there while sibling shards idle."
          />
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="Hot key fix">
            {fixButtons.map((b) => (
              <button
                key={b.id}
                type="button"
                aria-pressed={fix === b.id}
                disabled={wire.busy}
                className={chipBtn}
                style={chipStyle(fix === b.id)}
                onClick={() => {
                  setFix(b.id);
                  setSent(false);
                }}
              >
                {b.label}
              </button>
            ))}
          </div>
          <button type="button" className={primaryBtn} disabled={wire.busy} onClick={send}>
            Send 1M req/s celebrity traffic
          </button>
          <p className="text-[14px] text-zinc-300" role="status">
            {sent
              ? fix === "none"
                ? "Shard 1 saturated at 100% CPU, p99 ~480ms. Pick a fix and resend."
                : `Fix working: max shard CPU ${Math.max(...outcome.shardCpu)}%, p99 ~${outcome.p99Ms}ms.`
              : "Pick a fix (or none), then send the traffic."}
          </p>
        </>
      }
      state={
        <StatePanel
          title="⚡ Redis shards + latency stack"
          caption="Key user:celebrity · 4 shards"
          badge={{ label: sent ? `p99 ~${outcome.p99Ms}ms` : "no traffic yet", tone: sent && fix === "none" ? "bad" : "good" }}
          rows={[
            ...outcome.shardCpu.map((cpu, i) => ({
              label: `shard ${i + 1} CPU =`,
              value: sent ? `${cpu}% ${"█".repeat(Math.max(1, Math.round(cpu / 10)))}` : "idle",
              tone: (sent && cpu >= 90 ? "bad" : sent && cpu >= 50 ? "warn" : "good") as "bad" | "warn" | "good",
            })),
            { label: "absorbed before Redis =", value: sent ? pct(outcome.absorbedBeforeRedis) : "—" },
            ...LAYER_LATENCY.map((l) => ({ label: `${l.layer} ≈`, value: `${l.ms}ms` })),
          ]}
        />
      }
    />
  );
}

// ── Hub ────────────────────────────────────────────────────────
const SCENARIOS: ScenarioDef[] = [
  { id: "cache-aside", title: "Cache-aside: miss → hit → TTL expiry", section: "05 · Cache-aside", blurb: "First read ~50ms + DB query, second ~1ms hit, TTL expiry misses again.", Component: CacheAsideScenario },
  { id: "writes-staleness", title: "Writes & staleness", section: "06–07 · Write patterns", blurb: "Stale read, invalidate-on-write, write-through vs write-behind + crash.", Component: WritesScenario },
  { id: "stampede", title: "Stampede: 100 readers, one expiry", section: "10 · Stampede", blurb: "100 DB queries vs single-flight coalescing to 1.", Component: StampedeScenario },
  { id: "eviction", title: "Eviction race: LRU vs LFU vs FIFO", section: "09 · Eviction", blurb: "Same sequence, 3 slots — watch victims and final hit rates differ.", Component: EvictionScenario },
  { id: "hot-key-layers", title: "Hot key & cache layers", section: "11 · Hot keys", blurb: "Celebrity key melts one shard; in-process, replication, CDN fixes.", Component: HotKeyScenario },
];

export function CachingSimulatorHub() {
  const [activeId, setActiveId] = useState<string>(SCENARIOS[0].id);

  const scenarioRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const fromHash = () => {
      const id = window.location.hash.replace("#", "");
      if (SCENARIOS.some((s) => s.id === id)) {
        setActiveId(id);
        // Deep link from the study page: land on the scenario, not the hub top.
        requestAnimationFrame(() =>
          scenarioRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }),
        );
      }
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
        System Design · Caching simulator
      </p>
      <h1 className="mt-1 text-[28px] font-extrabold tracking-tight text-zinc-50">
        Feel the cache counters move.
      </h1>
      <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-zinc-300">
        {SCENARIOS.length} scenarios over a fake in-browser cache + DB — no
        real Redis. Tap the phone, watch the wire, and see latency, DB
        query count, and hit rate change as labeled.
      </p>
      <div className="mt-3">
        <Link
          href="/system-design/caching"
          className="inline-flex min-h-11 items-center rounded-xl border border-white/15 bg-white/[0.04] px-4 text-[15px] font-semibold text-zinc-100 transition-colors hover:border-violet-400/50 hover:bg-violet-500/10 focus-visible:outline-2 focus-visible:outline-violet-300"
        >
          ← Caching study notes
        </Link>
      </div>

      <nav aria-label="Caching simulator scenarios" className="mt-5">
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

      <div ref={scenarioRef} className="mt-6 scroll-mt-16 border-t border-white/10 pt-6">
        <p className="font-mono text-[12px] tracking-[0.18em] text-violet-300 uppercase">{active.section}</p>
        <h2 className="mt-1 text-[24px] font-extrabold tracking-tight text-zinc-50">{active.title}</h2>
        <p className="mt-1 max-w-2xl text-[15px] text-zinc-300">{active.blurb}</p>
        <div className="mt-5">
          <ActiveComponent key={active.id} />
        </div>
      </div>

      <div className="mt-8 flex flex-wrap gap-2 border-t border-white/10 pt-5">
        {prev && (
          <button type="button" onClick={() => pick(prev.id)} className="min-h-11 flex-1 rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2.5 text-left text-[14px] font-semibold text-zinc-100 hover:border-violet-400/50 focus-visible:outline-2 focus-visible:outline-violet-300">
            ← {prev.title}
          </button>
        )}
        {next && (
          <button type="button" onClick={() => pick(next.id)} className="min-h-11 flex-1 rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2.5 text-right text-[14px] font-semibold text-zinc-100 hover:border-violet-400/50 focus-visible:outline-2 focus-visible:outline-violet-300">
            {next.title} →
          </button>
        )}
      </div>
    </div>
  );
}
