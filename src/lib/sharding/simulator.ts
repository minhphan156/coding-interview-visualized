// Sharding simulator — pure fake-backend logic (deterministic, seeded).
// No backend: every count the UI shows is computed here so tests can
// pin the numbers the learner sees.

/** Deterministic 32-bit FNV-1a hash. Same input, same shard, forever. */
export function hash32(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export type ShardKey = "is_premium" | "created_at" | "country" | "user_id";

export const SHARD_KEY_VERDICTS: Record<ShardKey, string> = {
  is_premium:
    "Boolean key: only two piles ever exist, and the free pile holds almost everyone.",
  created_at:
    "Every new write has today's date, so all 1,000 writes land on the newest shard.",
  country:
    "90% of users are in one country, so one shard holds 900 of 1,000 users.",
  user_id:
    "Millions of values hashed evenly — each shard gets about a quarter. This is the key.",
};

/**
 * Add `users` seeded users across `shards` shards under a candidate key.
 * Seeded population: 10% premium, 90% US, all writes dated today.
 */
export function distributeUsers(
  key: ShardKey,
  users = 1000,
  shards = 4,
): number[] {
  const counts = new Array<number>(shards).fill(0);
  for (let id = 1; id <= users; id++) {
    let shard: number;
    switch (key) {
      case "is_premium":
        shard = id % 10 === 0 ? 1 : 0; // 10% premium → shard 1, rest shard 0
        break;
      case "created_at":
        shard = shards - 1; // today's writes → newest shard
        break;
      case "country":
        // 90% US → shard 0; the rest spread over the other shards.
        shard = id % 10 !== 0 ? 0 : 1 + (hash32(`country:${id}`) % (shards - 1));
        break;
      case "user_id":
        shard = hash32(`user:${id}`) % shards;
        break;
    }
    counts[shard]++;
  }
  return counts;
}

export type RoutingStrategy = "range" | "hash" | "directory";

export type RoutingResult = {
  shardsTouched: number;
  lookupSteps: number;
  error?: string;
  routerNote: string;
};

/** Point query (one user) vs range scan (users 500–600) per strategy. */
export function routeQuery(
  strategy: RoutingStrategy,
  query: "point" | "range",
  shards = 4,
  directoryDown = false,
): RoutingResult {
  if (strategy === "directory" && directoryDown) {
    return {
      shardsTouched: 0,
      lookupSteps: 1,
      error: "directory unavailable",
      routerNote:
        "Router asked the directory, got no answer, and could not route at all — healthy shards, dead system.",
    };
  }
  // Directory range scan = one lookup per key in the range (101 keys).
  const lookupSteps =
    strategy === "directory" ? (query === "range" ? 101 : 1) : 0;
  if (query === "point") {
    return {
      shardsTouched: 1,
      lookupSteps,
      routerNote:
        strategy === "range"
          ? "user 12345 falls in shard 1's range → 1 shard."
          : strategy === "hash"
            ? "hash(user 12345) % 4 → 1 shard."
            : "Directory lookup says user 12345 → shard 2, then 1 shard query. Two hops.",
    };
  }
  // Range scan: contiguous ids.
  if (strategy === "range") {
    return {
      shardsTouched: 1,
      lookupSteps,
      routerNote:
        "Users 500–600 sit inside one range → 1 shard. This is range sharding's home turf.",
    };
  }
  return {
    shardsTouched: shards,
    lookupSteps,
    routerNote:
      strategy === "hash"
        ? "Hashing scattered users 500–600 across every shard → scatter to all 4 and merge."
        : "Directory mappings scatter users 500–600 across all 4 shards — after 101 per-key lookups.",
  };
}

export type HotSpotMode = "normal" | "celebrity" | "isolated" | "compound";

/** Requests/min per shard. Ordinary shard ≈100; celebrity adds 100,000 (1000× one user). */
export function hotSpotLoads(mode: HotSpotMode, shards = 4): number[] {
  const base = new Array<number>(shards).fill(100);
  const celebrity = 100_000;
  switch (mode) {
    case "normal":
      return base;
    case "celebrity":
      base[1] += celebrity; // celebrity hashes to shard B (index 1)
      return base;
    case "isolated":
      // Dedicated 5th shard carries the celebrity alone.
      return [...base, celebrity];
    case "compound":
      // Bucketed key hash(user_id + bucket): requests salt across buckets,
      // splitting celebrity traffic across all shards right now. (A date
      // suffix alone would only spread data over time, not today's load.)
      return base.map((load) => load + celebrity / shards);
  }
}

export type CrossShardResult = {
  shardsTouched: number;
  networkCalls: number;
  candidateRows: number;
  latencyMs: number;
  source: "shard" | "scatter-gather" | "cache";
};

export function crossShardQuery(
  query: "profile" | "top10",
  cached: boolean,
  shards = 64,
): CrossShardResult {
  if (query === "profile") {
    return {
      shardsTouched: 1,
      networkCalls: 1,
      candidateRows: 1,
      latencyMs: 5,
      source: "shard",
    };
  }
  if (cached) {
    return {
      shardsTouched: 0,
      networkCalls: 1,
      candidateRows: 10,
      latencyMs: 2,
      source: "cache",
    };
  }
  return {
    shardsTouched: shards,
    networkCalls: shards,
    candidateRows: shards * 10, // each shard returns its own top 10
    latencyMs: 180, // slowest of 64 shards sets the tail
    source: "scatter-gather",
  };
}

/** Keys that change shard when plain modulo grows from `from` to `to`. */
export function moduloMovedKeys(keys = 10_000, from = 4, to = 5): number {
  let moved = 0;
  for (let id = 1; id <= keys; id++) {
    const h = hash32(`user:${id}`);
    if (h % from !== h % to) moved++;
  }
  return moved;
}

/**
 * Keys that move when a consistent-hashing ring grows by one node.
 * Each node owns 100 virtual points on the ring; a key belongs to the
 * next point clockwise. The new node only claims keys in its arcs.
 */
export function consistentHashMovedKeys(
  keys = 10_000,
  from = 4,
  to = 5,
): number {
  const ring = (nodes: number) => {
    const points: { pos: number; node: number }[] = [];
    for (let node = 0; node < nodes; node++) {
      for (let v = 0; v < 100; v++) {
        points.push({ pos: hash32(`node:${node}:v:${v}`), node });
      }
    }
    return points.sort((a, b) => a.pos - b.pos);
  };
  const owner = (points: { pos: number; node: number }[], pos: number) => {
    for (const point of points) if (point.pos >= pos) return point.node;
    return points[0].node;
  };
  const before = ring(from);
  const after = ring(to);
  let moved = 0;
  for (let id = 1; id <= keys; id++) {
    const pos = hash32(`user:${id}`);
    if (owner(before, pos) !== owner(after, pos)) moved++;
  }
  return moved;
}

export type SagaResult = {
  balanceA: number;
  balanceB: number;
  steps: string[];
  compensated: boolean;
};

/**
 * Transfer `amount` from A to B. Cross-shard = saga (deduct, add,
 * refund on failure). Single-shard = one atomic transaction.
 * Balances must end correct — and total money conserved — in every path.
 */
export function runTransfer(opts: {
  balanceA?: number;
  balanceB?: number;
  amount?: number;
  sameShard: boolean;
  failStep2?: boolean;
}): SagaResult {
  const startA = opts.balanceA ?? 100;
  const startB = opts.balanceB ?? 50;
  const amount = opts.amount ?? 30;
  if (opts.sameShard && opts.failStep2) {
    return {
      balanceA: startA,
      balanceB: startB,
      steps: [
        `BEGIN on shard 1: deduct $${amount} from A, then the add to B fails`,
        `ROLLBACK — atomic transaction undoes both. A $${startA}, B $${startB}.`,
      ],
      compensated: false,
    };
  }
  if (opts.sameShard) {
    return {
      balanceA: startA - amount,
      balanceB: startB + amount,
      steps: [
        `BEGIN on shard 1: A $${startA} → $${startA - amount}, B $${startB} → $${startB + amount}`,
        "COMMIT — both changes, atomically. No saga needed.",
      ],
      compensated: false,
    };
  }
  const steps = [`Step 1 · deduct $${amount} from A (shard 1): A $${startA} → $${startA - amount}`];
  if (opts.failStep2) {
    steps.push(`Step 2 · add $${amount} to B (shard 2): FAILED (shard 2 timeout)`);
    steps.push(
      `Compensate · refund $${amount} to A (shard 1): A $${startA - amount} → $${startA}`,
    );
    return { balanceA: startA, balanceB: startB, steps, compensated: true };
  }
  steps.push(`Step 2 · add $${amount} to B (shard 2): B $${startB} → $${startB + amount}`);
  steps.push("Saga complete — eventual consistency, no 2PC coordinator.");
  return {
    balanceA: startA - amount,
    balanceB: startB + amount,
    steps,
    compensated: false,
  };
}
