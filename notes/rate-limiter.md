Here are both answers, written as essay text you can paste into `REFLECTION.essay`. They describe your `code.ts` implementation.

---

### 1. Atomicity, cost under load, and several processes on one machine

**What makes each decision atomic.** The server runs on one Node.js event loop, so only one piece of JavaScript runs at a time. Concurrent HTTP requests are queued as separate callbacks, and each callback runs to completion before the next one starts. `check()` is fully synchronous. It reads the clock, reads the per-key state from the `Map`, decides, writes the new state back, and updates `totalAllowed` or `totalRejected`, all without an `await`, a Promise, or any other point where control returns to the event loop. No other request can run between the read and the write, so there are no lost updates. Two simultaneous requests can't both see the last free slot and both be accepted.

`stats()` is also synchronous, and it runs between two `check()` calls, never during one. So it always sees a consistent picture. Every decision has been counted exactly once, and `activeKeys` matches the entries in the `Map`. The counters can never disagree with the state.

This only holds because there's no `await` in the middle. If `check()` became async, for example by reading state from a database, the read and the write could interleave with other requests, and the guarantee would be gone.

**What this costs as traffic grows.**
- **One core.** Every check across all clients is serialized on one thread, so throughput is capped by a single CPU core. A slow check also delays every other request waiting on the event loop.
- **Policy A grows with `limit`.** Each check copies the timestamp list with `filter`, which is O(limit) time, and each key stores up to `limit` timestamps.
- **Memory never shrinks.** Keys are never deleted, so memory and `activeKeys` grow with every new `(client, endpoint)` pair, including clients that never return.

**How to reduce it.**
- Keep each check O(1) and allocation-free. For Policy A, use a ring buffer per key with a head index that advances past expired timestamps instead of building a new array. Where approximate limits are acceptable, switch to a sliding-window counter (only this window's count and the previous one's), which is O(1) in both time and memory. Policy B is already O(1).
- Evict idle keys. A Policy A key can be deleted once its newest timestamp has expired. A Policy B key can be deleted once its bucket would have refilled to `capacity`, which takes `capacity / refillRate` seconds, because a missing key behaves exactly like a full bucket. This can be done lazily on access, or in a periodic sweep over a small batch of keys so the event loop is never blocked for long.
- Keep `check()` cheap so it never becomes the bottleneck. The single thread is what makes it safe, so the goal is to keep each turn on it short.

**Several server processes on the same machine.** Each process has its own memory, so each has its own `Map` and its own counters. With N processes and connections spread across them, a client could get up to N × `limit` requests through, and each process's `stats()` would only show its share. The event-loop argument doesn't protect state across processes. Options:
- **One process owns each key.** Send each `(client, endpoint)` to the same process every time, for example by hashing the key. The single-threaded guarantee then holds per key. Node's `cluster` module distributes connections, not keys, so this needs a routing layer in front.
- **One process owns all the state.** Workers ask a single state-owning process over IPC. That keeps atomicity, because that one process still handles requests one at a time, but every check pays an IPC round trip, and that process becomes the bottleneck.
- **A local shared store.** Run Redis on the same machine and do each decision in one atomic operation there (see answer 2).

`SharedArrayBuffer` with `Atomics` only works between `worker_threads` inside one process, not between separate processes.

---

### 2. Moving to a multi-instance, horizontally scaled deployment

With several instances behind a load balancer, the in-memory `Map` has to move into a shared store such as Redis. The core requirement stays the same: each decision must be one atomic read-modify-write. Now the store has to provide that, instead of the event loop.

**Atomic decisions in Redis.** Implement each policy as a Lua script (or a Redis Function). Redis runs each script to completion without interleaving, which gives the same guarantee the event loop gave on one process.
- **Policy A** uses a sorted set per key, scored by timestamp. The script removes expired entries with `ZREMRANGEBYSCORE`, counts the rest with `ZCARD`, and on acceptance adds the new entry with `ZADD`, using a unique member such as timestamp plus a random suffix so two requests in the same millisecond don't collide. It reads the oldest entry with `ZRANGE … 0 0 WITHSCORES` to compute `resetAfterMs`.
- **Policy B** uses a hash per key holding `tokens` and `updatedAt`. The script reads both, refills, caps at `capacity`, decides, and writes both back.
- Both set a TTL with `PEXPIRE`, which gives idle-key eviction for free. For Policy A the TTL is `windowMs`. For Policy B it's the time to refill to `capacity`.

**Use one clock.** Each instance's `Date.now()` can differ slightly, and that skew would distort windows and refills. Read the time inside the script with Redis `TIME`, so every decision uses the same clock.

**The API contract changes.** A network call can't be synchronous, so `check()` must return a Promise. That breaks this assignment's synchronous contract, and the server must `await` it. It also adds a network round trip to every request. Mitigations: keep the connection pooled, call the script with `EVALSHA` so the script body isn't re-sent each time, and put Redis close to the instances.

**Stats.** Incrementing global counters inside the same script keeps them consistent with the decisions, but it turns them into hot keys that every request writes. At high volume, give each instance its own counters and sum them when `stats()` is read. Alternatively, count locally and flush periodically, which trades exactness for throughput. Counting `activeKeys` by scanning is expensive. Track it with a counter that's updated when keys are created and expire, or estimate it with a HyperLogLog.

**Scaling Redis itself.** Shard with Redis Cluster. Keys such as `rl:{client:endpoint}` keep each key's data in one shard, so each script only touches one shard, and load spreads as clients grow.

**Failure modes.**
- **Redis is slow or down.** Decide whether to fail open (allow requests, protecting availability) or fail closed (reject them, protecting capacity). Add short timeouts and a circuit breaker.
- **Failover.** Replication is asynchronous, so a failover can lose the last few writes and briefly let in a little extra traffic. That's usually acceptable for rate limiting.

**Lower-latency variants.**
- **Local cache with leases.** Each instance takes a batch of tokens from Redis and spends them locally, going back to Redis only when the batch runs out. This sharply cuts round trips, but limits become slightly approximate.
- **Approximate algorithms.** Fixed-window or sliding-window counters need only `INCR` and `EXPIRE`, which are cheap.

**Memcached.** Memcached is a weaker fit. It has no server-side scripting, so a multi-step decision needs compare-and-swap (CAS) retry loops, which get slow under contention. It also has no sorted sets for an exact sliding window. It only works well with counter-based approximations built on atomic `incr`. Redis is the better choice for exact enforcement of both policies.

reduce statement to things:
- "State must be isolated per (clientId, endpoint)." => so you need Map <string, unknown> with key is ( client , endpoint ) and the value is unknown since each client can get different policy
- "check(...) takes no time argument. The time of a request is the moment check(...) is called, so read the clock inside the limiter" => when request come in we need to get its now time ie Now = Date.now()

for Policy A: 

- "Rejected requests must return remaining = 0." => if requestInCounted >= limit , reject and return remaining 0
- "Only accepted requests inside the most recent windowMs should count." and "Expired requests must be removed before evaluating the current request." => CLEAN step timestamp in counted list should > now - windownMs
- "it allows at most limit requests" => CHECK step countedInMap > = limit we reject and return remaining 

for Policy B:
- the value of each key is bugdetToken = token + (refill rate * time elapse ( now - last request ) and request last touched time
- budget will never more than capacity => budget = Math.min(refilled, capacity);
- resetAfterMs = 1 token - elapsed token = remaining needed token / refill rate = time left to wait in ms * 1000 = second
- you can only spend whole token if whole token left ie Token < 1 we reject resetAfterMs (refill rate * time elapse) math floor 
- if req accepted return resetAfterMs: 0


3. The two reset formulas, said in words
A: "when the oldest one leaves." It arrived at oldest and leaves at oldest + windowMs, so the wait is oldest + windowMs − now.
B: "missing divided by speed." It's missing 1 − tokens of a token, refilling at rate per second, so the wait is (1 − tokens) / rate seconds. Multiply by 1000 for milliseconds, then Math.floor to truncate.

These are two common **rate limiting** algorithms, used to cap how many requests a client can make. They feel similar, but they work differently and behave differently under bursts of traffic.

## Token bucket: a coffee punch card that refills

Picture a jar on the counter that holds at most **10 tokens**. A barista drops in **1 new token every 6 seconds**. Once the jar is full, any extra tokens just fall on the floor.

- Each time you want to make a request, you have to take a token from the jar.
- If there's a token, you take it and go ahead.
- If the jar is empty, you get rejected (or you wait until the next token drops in).

**What this means in practice:**
- **Bursts are allowed.** If you haven't been around for a while, the jar fills to 10, so you can fire off 10 requests at once.
- **The long-run rate is capped.** After a burst you're limited to the refill rate, which is 1 every 6 seconds (10 per minute).
- **Two settings:** bucket size (the biggest burst you allow) and refill rate (the sustained throughput).

A second analogy is a phone data plan with rollover. Unused data builds up to a cap, and you can spend it all in one binge, but the monthly allowance only refills so fast.

**Implementation is cheap.** You only store two numbers per user: the current token count and the time of the last refill. When a request arrives, you work out how many tokens should have dripped in since then, add them (up to the cap), and subtract one.

## Sliding window: a bouncer who looks back exactly one hour

It helps to start with the simpler **fixed window** and see why it breaks.

**Fixed window: a bouncer with a clicker who resets on the hour.** The rule is 100 people per hour. At 9:00 the clicker goes back to zero. The weakness: 100 people arrive at 8:59 and another 100 at 9:00. Both batches are within the rule, yet 200 people got in within two minutes. Traffic spikes right at the window edges slip through.

**Sliding window: the bouncer who checks the guest log.** There's no reset on the hour. Each time someone shows up, the bouncer asks, "How many people came in during the **last 60 minutes, counting back from right now**?" If the answer is under 100, you're in. The window moves along with the clock, so there's no edge to take advantage of.

There are two common versions:

1. **Sliding window log (exact).** The bouncer writes down every entry time. When someone arrives, entries older than 60 minutes are crossed out and the rest are counted. It's precise, but memory grows with traffic because every timestamp gets stored.

2. **Sliding window counter (approximate).** The bouncer only keeps tallies for this hour and last hour, then estimates. Say it's 9:15, so you're 25% of the way into the current hour. The estimate is:
   \[
   \text{estimate} = \text{current hour count} + \text{previous hour count} \times 0.75
   \]
   The idea is that roughly 75% of last hour's traffic still falls inside the 60-minute lookback. It's cheap (two counters) and accurate enough for most systems.

## Comparison

| | Token bucket | Sliding window |
|---|---|---|
| Analogy | Jar that refills with tokens | Bouncer checking the last 60 minutes |
| Bursts | Allowed, up to bucket size | Smoothed out, no edge spikes |
| State per user | 2 numbers | Log of timestamps, or 2 counters |
| Good for | APIs that should tolerate occasional spikes | Strict quotas like "at most N per rolling hour" |

**Short version:** token bucket asks "do you have credit saved up?" Sliding window asks "how much have you used recently?" Pick token bucket if a quiet user should be able to burst now and then. Pick sliding window if you need a firm cap over any stretch of time.

things to watch for :
On the first request for a key, counted is [], so counted[0] is undefined, and:
undefined + windowMs - now is NaN.
Math.max(0, NaN) is also NaN, because Math.max doesn't filter it out.