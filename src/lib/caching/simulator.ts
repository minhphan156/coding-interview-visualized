// Pure fake-backend logic for the Caching simulator.
// No real Redis/DB: deterministic functions the UI steps through,
// unit-tested in simulator.test.cjs.

export type EvictionPolicy = "LRU" | "LFU" | "FIFO";

export type EvictionStep = {
  key: string;
  hit: boolean;
  evicted: string | null;
  /** Cache contents after this access, in insertion order. */
  cache: string[];
};

export type EvictionResult = {
  steps: EvictionStep[];
  hits: number;
  misses: number;
  hitRate: number; // 0..1
};

/** Access sequence used by the eviction scenario (capacity 3). */
export const EVICTION_SEQUENCE = ["A", "B", "C", "A", "B", "D", "A", "E", "B"];
export const EVICTION_CAPACITY = 3;

/**
 * Simulate one eviction policy over an access sequence.
 * - LRU: evict least recently used (a hit refreshes recency).
 * - LFU: evict least frequently used; ties break by oldest insertion.
 * - FIFO: evict oldest inserted; hits change nothing.
 */
export function simulateEviction(
  policy: EvictionPolicy,
  sequence: string[] = EVICTION_SEQUENCE,
  capacity: number = EVICTION_CAPACITY,
): EvictionResult {
  // entries in insertion order; `usedAt` = last access tick, `count` = accesses
  let entries: { key: string; usedAt: number; count: number }[] = [];
  const steps: EvictionStep[] = [];
  let hits = 0;

  if (capacity <= 0) {
    return {
      steps: sequence.map((key) => ({ key, hit: false, evicted: null, cache: [] })),
      hits: 0,
      misses: sequence.length,
      hitRate: 0,
    };
  }
  sequence.forEach((key, tick) => {
    const existing = entries.find((e) => e.key === key);
    if (existing) {
      hits += 1;
      existing.count += 1;
      if (policy === "LRU") existing.usedAt = tick;
      steps.push({ key, hit: true, evicted: null, cache: entries.map((e) => e.key) });
      return;
    }
    let evicted: string | null = null;
    if (entries.length >= capacity) {
      let victim = entries[0];
      for (const e of entries) {
        if (policy === "LRU" && e.usedAt < victim.usedAt) victim = e;
        if (policy === "LFU" && e.count < victim.count) victim = e;
        // FIFO: victim stays entries[0] (oldest inserted)
      }
      evicted = victim.key;
      entries = entries.filter((e) => e.key !== victim.key);
    }
    entries.push({ key, usedAt: tick, count: 1 });
    steps.push({ key, hit: false, evicted, cache: entries.map((e) => e.key) });
  });

  return {
    steps,
    hits,
    misses: sequence.length - hits,
    hitRate: sequence.length === 0 ? 0 : hits / sequence.length,
  };
}

export type StampedeResult = {
  requests: number;
  dbQueries: number;
  waitersServedFromRefill: number;
  dbMelted: boolean;
};

/** Hot key expires under `requests` concurrent readers. */
export function stampedeOutcome(requests: number, coalesce: boolean): StampedeResult {
  if (coalesce) {
    return {
      requests,
      dbQueries: requests > 0 ? 1 : 0,
      waitersServedFromRefill: Math.max(0, requests - 1),
      dbMelted: false,
    };
  }
  return {
    requests,
    dbQueries: requests,
    waitersServedFromRefill: 0,
    dbMelted: requests >= 50,
  };
}

export type HotKeyFix = "none" | "in-process" | "replicate" | "cdn-client" | "rate-limit";

export type HotKeyResult = {
  /** Per-shard CPU % for 4 Redis shards. */
  shardCpu: number[];
  /** Share of requests that never reach Redis. */
  absorbedBeforeRedis: number; // 0..1
  p99Ms: number;
};

/**
 * One celebrity key at ~1M req/s hashes to a single Redis shard.
 * Fixes either absorb reads before Redis or spread the key.
 */
export function hotKeyOutcome(fix: HotKeyFix): HotKeyResult {
  switch (fix) {
    case "in-process":
      // 95% served from app-server RAM; Redis sees a trickle.
      return { shardCpu: [8, 4, 4, 4], absorbedBeforeRedis: 0.95, p99Ms: 2 };
    case "replicate":
      // Same value on 4 shards, reads balanced across them.
      return { shardCpu: [38, 36, 37, 35], absorbedBeforeRedis: 0, p99Ms: 3 };
    case "cdn-client":
      // Edge + device copies short-circuit before Redis.
      return { shardCpu: [12, 5, 5, 5], absorbedBeforeRedis: 0.9, p99Ms: 30 };
    case "rate-limit":
      // Per-key limiter sheds excess reads (429s) before the shard.
      return { shardCpu: [45, 5, 5, 5], absorbedBeforeRedis: 0.55, p99Ms: 8 };
    case "none":
    default:
      return { shardCpu: [100, 6, 5, 6], absorbedBeforeRedis: 0, p99Ms: 480 };
  }
}

/** Latency stack per layer, fastest first (illustrative interview numbers). */
export const LAYER_LATENCY = [
  { layer: "Client / in-process (RAM, same box)", ms: 0.1 },
  { layer: "Redis (same datacenter)", ms: 1 },
  { layer: "CDN edge (same region)", ms: 30 },
  { layer: "Postgres query (disk)", ms: 50 },
  { layer: "Origin across an ocean", ms: 280 },
] as const;

export function hitRate(hits: number, total: number): number {
  return total === 0 ? 0 : hits / total;
}
