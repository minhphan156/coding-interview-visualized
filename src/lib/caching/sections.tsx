// Caching study page — original study notes.
// Reference lesson: https://www.hellointerview.com/learn/courses/system-design/lesson/thinking-in-scale/caching
// Same block pattern as API Design / Data Modeling / Database Indexing:
// each card answers ONE question (What/How → code → real example → why →
// Bad → Good → tip → self-check). Visuals are original in-page
// boxes/tables recreating the reference lesson's 9 diagram concepts
// (external, CDN, client-side, in-process, cache-aside, write-through,
// write-behind, read-through, stampede); no text or artwork is copied.

import type { ReactNode } from "react";
import {
  CodeBlock, WhyRow, TipPill, SelfCheck, FlowBox, FlowArrow, FlowFork,
  type ApiDesignSection,
} from "@/lib/api-design/sections";

export type CachingSection = ApiDesignSection;

const basePath = process.env.NEXT_PUBLIC_GALLERY_BASE_PATH ?? "";

function P({ children }: { children: ReactNode }) {
  return <p className="text-[15px] leading-relaxed mb-2 last:mb-0">{children}</p>;
}
function Link({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={`${basePath}${href}`} style={{ color: "#a78bfa", textDecoration: "underline", textUnderlineOffset: 3, display: "inline-flex", alignItems: "center", minHeight: 44 }}>
      {children}
    </a>
  );
}

/** Small table visual — scrolls inside its card, never widens the page. */
function MiniTable({ title, cols, rows, accent = "#64a0e8" }: {
  title: string; cols: string[]; rows: string[][]; accent?: string;
}) {
  return (
    <div style={{ minWidth: 0, marginTop: 8 }}>
      <div style={{ fontFamily: "monospace", fontSize: 13, fontWeight: 800, color: accent, marginBottom: 4 }}>{title}</div>
      <div tabIndex={0} role="region" aria-label={title} style={{ overflowX: "auto", WebkitOverflowScrolling: "touch", border: "1px solid #3a3a3a", borderRadius: 8 }}>
        <table style={{ borderCollapse: "collapse", fontSize: 13, fontFamily: "monospace", whiteSpace: "nowrap", width: "100%" }}>
          <thead><tr>{cols.map((c) => (
            <th key={c} scope="col" style={{ textAlign: "left", padding: "6px 10px", background: "#2a2a2a", color: "#f0f0f0", borderBottom: "1px solid #3a3a3a" }}>{c}</th>
          ))}</tr></thead>
          <tbody>{rows.map((r, i) => (
            <tr key={i}>{r.map((cell, j) => (
              <td key={j} style={{ padding: "6px 10px", color: "#cccccc", borderBottom: "1px solid #2e2e2e" }}>{cell}</td>
            ))}</tr>
          ))}</tbody>
        </table>
      </div>
    </div>
  );
}

export const cachingSections: CachingSection[] = [

  // ── 00 · Why cache ───────────────────────────────────────────
  {
    id: "why-cache",
    number: "00",
    title: "Why cache: memory vs disk",
    subtitle: "~1ms from RAM vs ~50ms from Postgres — load and latency both drop",
    blocks: [
      {
        heading: "Architecture — a fast copy in front of the slow truth",
        tone: "neutral",
        content: (
          <div className="flex flex-col gap-0">
            <FlowBox label="Request: GET /users/123/profile" color="blue" />
            <FlowArrow label="check memory first" />
            <FlowBox label="Cache (RAM): user:123:profile" sublabel="hit → answer in ~1ms, database never sees it" color="green" />
            <FlowArrow label="miss → fall through" />
            <FlowBox label="Postgres (disk): ~50ms per query" sublabel="the source of truth — slower, always correct" color="orange" />
          </div>
        ),
      },
      {
        heading: "How — the numbers that justify it",
        tone: "blue",
        content: (<>
          <P>A profile read from Postgres might take <strong>~50ms</strong> — disk access, query planning, row fetching. The same value from an in-memory cache like Redis is <strong>~1ms</strong>. That is roughly a <strong>50× latency cut</strong>, and every hit is also one less query the database has to serve.</P>
          <CodeBlock>{`read profile, no cache:  ~50ms, DB does the work
read profile, cache hit: ~1ms,  DB does nothing
10,000 reads/sec × 95% hit rate
  → DB sees only ~500 queries/sec`}</CodeBlock>
        </>),
      },
      {
        heading: "Real example — the same profile, read a million times",
        tone: "orange",
        content: <P>👤 A popular creator profile is written once a month but read on every page view. Recomputing it from disk a million times a day is pure waste — keep one copy in RAM and serve that. Read-heavy, rarely-changing, expensive-to-fetch data is the cache sweet spot.</P>,
      },
      {
        heading: "Why it matters",
        tone: "green",
        content: (<>
          <WhyRow icon="⚡" lead="Latency" detail="memory sits next to the CPU; disk does not. Hits skip the disk entirely." />
          <WhyRow icon="🛡️" lead="Database load" detail="the DB stops being the bottleneck for repeated reads." />
          <WhyRow icon="🧨" lead="The cost" detail="two copies of the truth can disagree — invalidation and cache-failure handling are the price." />
        </>),
      },
      {
        heading: "✗ Not good — caching before there is a problem",
        tone: "red",
        content: (<>
          <P>❌ Opening the design with “and we add Redis” before showing any bottleneck. A well-indexed database might already be fast enough; an unneeded cache is just a second system to keep consistent.</P>
          <CodeBlock>{`// ✗ cache everything, no numbers
redis.set(key, value)        // no TTL
// stale forever, memory grows forever`}</CodeBlock>
        </>),
      },
      {
        heading: "✓ Good — quantify, then cache the hot reads",
        tone: "green",
        content: (<>
          <P>✅ Name the bottleneck with rough numbers, cache only the frequently-read data, give every key a TTL, and say what happens when the cache is down.</P>
          <CodeBlock>{`// ✓ bounded and self-healing
await redis.set(key, value, "EX", 600)
 // 10-minute TTL: staleness has a ceiling`}</CodeBlock>
          <TipPill>Reads dominate and the same rows keep coming back, so I will put a cache in front of the database — about 1ms instead of 50ms per hit.</TipPill>
          <SelfCheck question="What two things does a cache buy, and what does it cost?"
            answer="It buys lower latency (~1ms vs ~50ms) and less database load. It costs consistency work: invalidation, staleness windows, and a failure mode when the cache dies and traffic floods the DB." />
        </>),
      },
    ],
  },

  // ── 01 · External cache ──────────────────────────────────────
  {
    id: "external-cache",
    number: "01",
    title: "External cache: Redis between app and DB",
    subtitle: "The interview default — one shared cache every server can reach",
    blocks: [
      {
        heading: "Architecture — a standalone service over the network",
        tone: "neutral",
        content: (
          <div className="flex flex-col gap-0">
            <FlowBox label="App servers × N (stateless)" sublabel="any server can serve any request" color="blue" />
            <FlowArrow label="GET user:123:profile" />
            <FlowBox label="Redis / Memcached (shared RAM)" sublabel="one copy, shared by every app server" color="green" />
            <FlowArrow label="miss only" />
            <FlowBox label="Postgres" sublabel="source of truth behind the cache" color="orange" />
          </div>
        ),
      },
      {
        heading: "How — shared, bounded, expirable",
        tone: "blue",
        content: (<>
          <P>An <strong>external cache</strong> is its own service your app talks to over the network. Because it is shared, a value cached by one app server is a hit for all the others. It also manages its own memory: <strong>eviction policies</strong> (topic 09) and <strong>TTL expiry</strong> keep the footprint bounded.</P>
          <CodeBlock>{`const hit = await redis.get("user:123:profile");
if (hit) return JSON.parse(hit);   // ~1ms
const profile = await db.query(...); // ~50ms
await redis.set("user:123:profile",
  JSON.stringify(profile), "EX", 600);
return profile;`}</CodeBlock>
        </>),
      },
      {
        heading: "Real example — session and profile lookups",
        tone: "orange",
        content: <P>🔑 Every authenticated request needs “who is this session?” Hitting Postgres for that on every call is wasteful; one shared Redis lookup answers it for the whole fleet in about a millisecond.</P>,
      },
      {
        heading: "Why it matters",
        tone: "green",
        content: (<>
          <WhyRow icon="🌐" lead="Shared across servers" detail="no per-server copies drifting apart — one cache, one answer." />
          <WhyRow icon="📈" lead="Scales independently" detail="add cache nodes/shards without touching app or DB tiers." />
          <WhyRow icon="🎯" lead="Interview default" detail="when an interviewer hears “caching”, this is the picture they expect first." />
        </>),
      },
      {
        heading: "✗ Not good — treating Redis as the database",
        tone: "red",
        content: (<>
          <P>❌ Storing the only copy of orders or payments in Redis with no persistence plan. A restart or eviction silently deletes business data.</P>
          <CodeBlock>{`// ✗ only copy lives in RAM
await redis.set("order:9", orderJson)
// restart → order gone, money taken`}</CodeBlock>
        </>),
      },
      {
        heading: "✓ Good — cache in front, DB stays the truth",
        tone: "green",
        content: (<>
          <P>✅ Start with external Redis, then layer CDN or client-side caching only if the problem calls for it. If Redis dies, reads fall back to Postgres — slower, still correct.</P>
          <CodeBlock>{`// ✓ cache is disposable by design
try { hit = await redis.get(key) }
catch { hit = null }  // fall through to DB`}</CodeBlock>
          <TipPill>Default move: Redis as a shared external cache between the app tier and Postgres, cache-aside, with TTLs.</TipPill>
          <SelfCheck question="Why external first, instead of caching inside each app server?"
            answer="Sharing: one cached copy serves every server, so hit rate is high and there is a single place to invalidate. Per-server copies multiply memory and drift out of sync." />
        </>),
      },
    ],
  },

  // ── 02 · CDN ─────────────────────────────────────────────────
  {
    id: "cdn",
    number: "02",
    title: "CDN: cache at the edge, near the user",
    subtitle: "Media first — copies in cities worldwide beat one far origin",
    blocks: [
      {
        heading: "Architecture — nearest edge answers, origin is the fallback",
        tone: "neutral",
        content: (
          <div className="flex flex-col gap-0">
            <FlowBox label="User in India requests /img/cat.jpg" color="blue" />
            <FlowArrow label="routed to nearest edge" />
            <FlowBox label="CDN edge (Mumbai): cached copy" sublabel="hit → served in ~20–40ms" color="green" />
            <FlowArrow label="miss → fetch once, store, serve" />
            <FlowBox label="Origin server (Virginia)" sublabel="direct trip would cost ~250–300ms" color="orange" />
          </div>
        ),
      },
      {
        heading: "How — miss once per region, hit for everyone after",
        tone: "blue",
        content: (<>
          <P>A <strong>CDN</strong> (Cloudflare, Fastly, Akamai) is a worldwide fleet of edge servers holding copies of your content. First request in a region misses, the edge fetches from your <strong>origin</strong>, stores the copy, and every later user nearby gets it locally. Modern CDNs can also cache public API responses and HTML and run small edge logic — but media delivery is still the biggest win.</P>
          <CodeBlock>{`GET /img/cat.jpg
  edge HIT   → 200, ~30ms, origin untouched
  edge MISS  → fetch origin, cache, 200
Cache-Control: public, max-age=86400`}</CodeBlock>
        </>),
      },
      {
        heading: "Real example — photos and video thumbnails",
        tone: "orange",
        content: <P>🖼️ A photo app serving images from one region makes distant users wait a quarter-second per picture. Put the images behind a CDN and the same picture loads from a server in their own country — and your origin stops paying bandwidth for every view.</P>,
      },
      {
        heading: "Why it matters",
        tone: "green",
        content: (<>
          <WhyRow icon="🌍" lead="Distance is latency" detail="light-speed round trips dominate; moving bytes closer is the only fix." />
          <WhyRow icon="📉" lead="Origin offload" detail="repeat views never reach your servers at all." />
          <WhyRow icon="🎯" lead="Interview trigger" detail="static media at scale is the safest, clearest reason to say “CDN”." />
        </>),
      },
      {
        heading: "✗ Not good — CDN in front of private, per-user data",
        tone: "red",
        content: (<>
          <P>❌ Caching an authenticated account page at a shared edge with a long TTL: one user’s page can be served to another, and logout does not recall copies already at the edge.</P>
          <CodeBlock>{`// ✗ private page, public caching
Cache-Control: public, max-age=3600
// on GET /account → wrong user risk`}</CodeBlock>
        </>),
      },
      {
        heading: "✓ Good — media on the CDN, private data stays home",
        tone: "green",
        content: (<>
          <P>✅ Versioned, immutable media URLs with long TTLs on the CDN; personalized responses marked private or kept off the edge entirely. Expand to API/HTML caching only when the design calls for it.</P>
          <CodeBlock>{`// ✓ immutable asset, cache forever
GET /img/cat.v42.jpg
Cache-Control: public,
  max-age=31536000, immutable`}</CodeBlock>
          <TipPill>Images and video go on a CDN so users fetch from a nearby edge instead of crossing an ocean to our origin.</TipPill>
          <SelfCheck question="When is a CDN the right first caching layer to mention?"
            answer="When the system serves static media (images, video, files) at scale to geographically spread users. It is a read-through cache at the edge; private per-user data does not belong there." />
        </>),
      },
    ],
  },

  // ── 03 · Client-side ─────────────────────────────────────────
  {
    id: "client-side",
    number: "03",
    title: "Client-side: cache on the device",
    subtitle: "Zero network calls — but the backend loses control of freshness",
    blocks: [
      {
        heading: "Architecture — the copy lives with the requester",
        tone: "neutral",
        content: (
          <div className="flex flex-col gap-0">
            <FlowBox label="Browser / mobile app" sublabel="HTTP cache, localStorage, on-device DB" color="blue" />
            <FlowArrow label="fresh enough? serve locally, no network" />
            <FlowBox label="Local copy on the device" sublabel="instant, works offline" color="green" />
            <FlowArrow label="stale or missing → ask the server" />
            <FlowBox label="API server" sublabel="only sees real misses and refreshes" color="orange" />
          </div>
        ),
      },
      {
        heading: "How — browsers, apps, and even client libraries",
        tone: "blue",
        content: (<>
          <P><strong>Client-side caching</strong> stores data next to whoever asks for it: a browser reusing a downloaded image, a fitness app keeping your runs on-device while offline and syncing later. It also happens inside libraries — a Redis client caches cluster metadata (which node owns which slots) so it can route straight to the right node.</P>
          <CodeBlock>{`// browser reuses the file, no request
Cache-Control: private, max-age=300
ETag: "v42"
// after 5 min: If-None-Match: "v42"
// server: 304 Not Modified (cheap)`}</CodeBlock>
        </>),
      },
      {
        heading: "Real example — offline-first run tracking",
        tone: "orange",
        content: <P>🏃 A running app records your route with no signal, shows it instantly from local storage, and syncs when you are back online. The cache is not an optimization there — it is what makes the feature work at all.</P>,
      },
      {
        heading: "Why it matters",
        tone: "green",
        content: (<>
          <WhyRow icon="🚀" lead="Fastest possible hit" detail="no network round trip at all — the data is already there." />
          <WhyRow icon="📴" lead="Offline support" detail="the app keeps working without connectivity." />
          <WhyRow icon="🎛️" lead="Weak control" detail="you cannot reach into every device to invalidate; staleness is harder to bound." />
        </>),
      },
      {
        heading: "✗ Not good — trusting the client copy for money",
        tone: "red",
        content: (<>
          <P>❌ Showing a cached account balance as truth at checkout. The device copy can be hours old — or edited by the user.</P>
          <CodeBlock>{`// ✗ balance from localStorage
charge(localStorage.balance)
// stale or tampered → wrong charge`}</CodeBlock>
        </>),
      },
      {
        heading: "✓ Good — cache for display, verify for decisions",
        tone: "green",
        content: (<>
          <P>✅ Cache reference data, images, and last-known state for instant display; revalidate with the server before anything irreversible.</P>
          <CodeBlock>{`// ✓ instant paint, server decides
show(cachedProfile)
profile = await api.getProfile()
show(profile)  // fresh copy wins`}</CodeBlock>
          <TipPill>Client-side caching kills repeat network calls, but I would not trust it for anything that must be fresh — invalidation out there is weak.</TipPill>
          <SelfCheck question="What is the main downside of client-side caching?"
            answer="Control: copies live on devices you do not operate, so data can go stale and you cannot force-invalidate them. Great for speed and offline, risky for freshness-critical data." />
        </>),
      },
    ],
  },

  // ── 04 · In-process ──────────────────────────────────────────
  {
    id: "in-process",
    number: "04",
    title: "In-process: cache inside the app server",
    subtitle: "Fastest reads, no sharing — an optimization layer, not the main cache",
    blocks: [
      {
        heading: "Architecture — every server keeps its own small copy",
        tone: "neutral",
        content: (
          <div className="flex flex-col gap-0">
            <FlowBox label="App server A: local Map in RAM" sublabel="config, flags, hot keys — zero network" color="green" />
            <FlowBox label="App server B: its own local Map" sublabel="same keys, possibly different values" color="orange" />
            <FlowArrow label="miss or expired → ask the shared layer" />
            <FlowBox label="Redis → Postgres" sublabel="shared truth behind the local copies" color="blue" />
          </div>
        ),
      },
      {
        heading: "How — small, hot, rarely-changing values only",
        tone: "blue",
        content: (<>
          <P>Servers ship with lots of RAM. Keeping frequently-read small values <strong>inside the process</strong> skips even the Redis network hop. Good candidates: configuration, feature flags, small reference datasets, hot keys, rate-limit counters, precomputed values. The catch: each instance has its <em>own</em> copy — update one and the others never hear about it.</P>
          <CodeBlock>{`const local = new Map();
function getFlag(name) {
  const hit = local.get(name);
  if (hit && Date.now() < hit.exp) {
    return hit.value;      // no network
  }
  // refill from Redis/DB, cache 30s
}`}</CodeBlock>
        </>),
      },
      {
        heading: "Real example — feature flags on every request",
        tone: "orange",
        content: <P>🚩 Every request checks “is the new checkout enabled?” A 30-second in-process copy turns millions of Redis calls into a local memory read, and a flag flip propagates within half a minute — fresh enough for a rollout.</P>,
      },
      {
        heading: "Why it matters",
        tone: "green",
        content: (<>
          <WhyRow icon="⚡" lead="Beats Redis on speed" detail="no network call at all — the fastest layer that exists." />
          <WhyRow icon="🧩" lead="Not shared" detail="copies diverge across servers; invalidation is per-instance guesswork." />
          <WhyRow icon="🎯" lead="Interview framing" detail="mention it only as an optimization layer after the external cache." />
        </>),
      },
      {
        heading: "✗ Not good — in-process as the only cache",
        tone: "red",
        content: (<>
          <P>❌ Caching user profiles only in each server’s memory with no TTL. Load balancing sends the same user to different servers with different stale copies, and a profile edit is invisible until restart.</P>
          <CodeBlock>{`// ✗ unbounded, never expires, unshared
profileCache.set(id, profile)
// server A fresh, server B ancient`}</CodeBlock>
        </>),
      },
      {
        heading: "✓ Good — tiny, short-TTL, in front of Redis",
        tone: "green",
        content: (<>
          <P>✅ Cap the size, keep TTLs short (seconds), and treat Redis/DB as the refill source. Perfect for absorbing a hot key that would otherwise hammer one Redis shard (topic 11).</P>
          <CodeBlock>{`// ✓ bounded + short-lived
cache.set(key, value, { ttl: 5_000,
  max: 1_000 })  // 5s, 1k entries max`}</CodeBlock>
          <TipPill>For the hottest keys I would add a small in-process cache in front of Redis — an optimization layer, not a replacement for it.</TipPill>
          <SelfCheck question="Why is in-process caching not a replacement for Redis?"
            answer="It is unshared: every server holds its own copy, updates do not propagate, and total memory multiplies by fleet size. It wins on speed for small hot values, loses on consistency and sharing." />
        </>),
      },
    ],
  },

  // ── 05 · Cache-aside ─────────────────────────────────────────
  {
    id: "cache-aside",
    number: "05",
    title: "Cache-aside: the default pattern",
    subtitle: "App checks cache, fills on miss — lazy loading, lean cache",
    blocks: [
      {
        heading: "Architecture — the app drives both stores",
        tone: "neutral",
        content: (
          <div className="flex flex-col gap-0">
            <FlowBox label="1 · App asks Redis: user:123:profile?" color="blue" />
            <FlowFork
              leftLabel="HIT"
              leftContent={<FlowBox label="Return it (~1ms)" sublabel="DB untouched" color="green" />}
              rightLabel="MISS"
              rightContent={<FlowBox label="Query Postgres (~50ms)" sublabel="then store copy in Redis" color="orange" />}
            />
            <FlowArrow label="next reader" />
            <FlowBox label="Served from Redis until TTL/invalidation" color="green" />
          </div>
        ),
      },
      {
        heading: "How — only requested data gets cached",
        tone: "blue",
        content: (<>
          <P><strong>Cache-aside</strong> (lazy loading): the application checks the cache first; on a miss it loads from the database, writes the copy into the cache, and returns it. Nothing is cached until someone actually asks, so the cache stays lean and full of proven-hot data. The trade-off: the first reader after a miss pays full DB latency. Try it in the <Link href="/system-design/caching/simulator/#cache-aside">simulator: miss → hit → TTL expiry</Link>.</P>
          <CodeBlock>{`async function getProfile(id) {
  const key = "user:" + id + ":profile";
  const hit = await redis.get(key);
  if (hit) return JSON.parse(hit);
  const row = await db.getUser(id);
  await redis.set(key,
    JSON.stringify(row), "EX", 600);
  return row;
}`}</CodeBlock>
        </>),
      },
      {
        heading: "Real example — product pages",
        tone: "orange",
        content: <P>🛍️ A catalog of ten million products, but only thousands are viewed daily. Cache-aside caches exactly the viewed ones; the long tail never wastes RAM. Preloading everything would evict the hot products to make room for dead ones.</P>,
      },
      {
        heading: "Why it matters",
        tone: "green",
        content: (<>
          <WhyRow icon="🎯" lead="The default answer" detail="if you remember one pattern for interviews, this is it." />
          <WhyRow icon="🧹" lead="Lean cache" detail="only demanded data occupies memory." />
          <WhyRow icon="🐢" lead="Miss penalty" detail="first read after expiry is slow — and a popular key expiring can stampede (topic 10)." />
        </>),
      },
      {
        heading: "✗ Not good — caching the miss as an empty value forever",
        tone: "red",
        content: (<>
          <P>❌ A lookup for a not-yet-created user caches “not found” with no TTL. The user signs up, but every read keeps returning the cached nothing.</P>
          <CodeBlock>{`// ✗ negative result, cached forever
await redis.set(key, "null")
// user created later → still "null"`}</CodeBlock>
        </>),
      },
      {
        heading: "✓ Good — TTL on everything, invalidate on write",
        tone: "green",
        content: (<>
          <P>✅ Every fill gets a TTL; updates delete the key so the next read refills fresh (topic 11). Short TTLs even for negative results.</P>
          <CodeBlock>{`// ✓ update path evicts the copy
await db.updateUser(id, patch);
await redis.del("user:" + id +
  ":profile");  // next read refills`}</CodeBlock>
          <TipPill>Cache-aside: check Redis, on miss load from Postgres and populate the cache with a TTL.</TipPill>
          <SelfCheck question="Who talks to the database in cache-aside — cache or app?"
            answer="The app. It checks the cache, and on a miss it queries the DB itself and writes the result into the cache. The cache is a passive store, unlike read-through." />
        </>),
      },
    ],
  },

  // ── 06 · Write-through ───────────────────────────────────────
  {
    id: "write-through",
    number: "06",
    title: "Write-through: update cache and DB together",
    subtitle: "Fresh reads on the happy path — writes pay double, dual-write risk remains",
    blocks: [
      {
        heading: "Architecture — write lands in both before ack",
        tone: "neutral",
        content: (
          <div className="flex flex-col gap-0">
            <FlowBox label="App writes new profile" color="blue" />
            <FlowArrow label="cache library intercepts" />
            <FlowBox label="Update Redis copy" sublabel="readers see the new value immediately" color="green" />
            <FlowArrow label="synchronously, before returning" />
            <FlowBox label="Write Postgres, then ack" sublabel="write completes only when both are done" color="orange" />
          </div>
        ),
      },
      {
        heading: "How — needs cache-side write support",
        tone: "blue",
        content: (<>
          <P>In <strong>write-through</strong>, the app writes to the cache and the cache layer synchronously writes through to the database before acknowledging. Reads after a write are always fresh. But Redis does not do this natively — you need a caching library/framework with a data-store plugin, or app code simulating it. Writes are slower (two systems), and written-but-never-read data pollutes the cache. Compare it live in the <Link href="/system-design/caching/simulator/#writes-staleness">writes &amp; staleness simulator</Link>.</P>
          <CodeBlock>{`// library hook: cache write triggers
// the DB write before ack
await cache.put(key, profile,
  { writeThrough: async (v) =>
      db.updateUser(id, v) });
// both updated, or the call fails`}</CodeBlock>
        </>),
      },
      {
        heading: "Real example — settings that must read fresh",
        tone: "orange",
        content: <P>⚙️ A user changes their notification settings and immediately reloads. Write-through means the reload can never show the old settings — worth slower writes when reads must always be current.</P>,
      },
      {
        heading: "Why it matters",
        tone: "green",
        content: (<>
          <WhyRow icon="✨" lead="No stale window (happy path)" detail="cache and DB move together on every write — until one side fails mid-write." />
          <WhyRow icon="🐢" lead="Slower writes" detail="ack waits for cache + DB, and cold data pollutes the cache." />
          <WhyRow icon="⚠️" lead="Dual-write problem" detail="one side can succeed while the other fails — retries needed, perfect consistency needs transactions." />
        </>),
      },
      {
        heading: "✗ Not good — two writes, no failure plan",
        tone: "red",
        content: (<>
          <P>❌ Updating Redis, then crashing before the DB write. Reads now serve a value the database never stored — and the next cache refill silently reverts it.</P>
          <CodeBlock>{`// ✗ crash between the two writes
await redis.set(key, v2);
// 💥 process dies here
await db.updateUser(id, v2);`}</CodeBlock>
        </>),
      },
      {
        heading: "✓ Good — pick it when freshness beats write speed",
        tone: "green",
        content: (<>
          <P>✅ Use write-through when reads must always return fresh data and slightly slower writes are acceptable — and say out loud how partial failure is retried or reconciled.</P>
          <CodeBlock>{`// ✓ write-through hook, failure handled
await cache.put(key, v2, {
  writeThrough: (v) =>
    retry(() => db.updateUser(id, v)),
});
// ack only after BOTH sides confirm;
// a failed side retries, never silently
// diverges`}</CodeBlock>
          <TipPill>Write-through keeps reads always fresh at the cost of slower writes — and I still need a plan for one side failing.</TipPill>
          <SelfCheck question="Why is write-through less common than cache-aside in interviews?"
            answer="It needs specialized cache infrastructure (Redis has no native write-through), slows writes, can pollute the cache with unread data, and still has dual-write consistency edge cases." />
        </>),
      },
    ],
  },

  // ── 07 · Write-behind ────────────────────────────────────────
  {
    id: "write-behind",
    number: "07",
    title: "Write-behind: ack now, flush later",
    subtitle: "Blazing writes, real data-loss risk — analytics yes, payments no",
    blocks: [
      {
        heading: "Architecture — cache absorbs writes, DB catches up",
        tone: "neutral",
        content: (
          <div className="flex flex-col gap-0">
            <FlowBox label="App writes metric/event" color="blue" />
            <FlowArrow label="ack immediately" />
            <FlowBox label="Redis holds the write" sublabel="caller already got success" color="green" />
            <FlowArrow label="background batch flush" />
            <FlowBox label="Postgres updated seconds later" sublabel="if the cache crashes first, writes are lost" color="red" />
          </div>
        ),
      },
      {
        heading: "How — batching is the point",
        tone: "blue",
        content: (<>
          <P><strong>Write-behind</strong> (write-back): writes land in the cache, get acknowledged instantly, and a background process batches them into the database. Ten thousand counter increments become one DB update. The risk is explicit: crash before the flush and acknowledged writes vanish. Watch the loss happen in the <Link href="/system-design/caching/simulator/#writes-staleness">writes &amp; staleness simulator</Link>.</P>
          <CodeBlock>{`await redis.incr("views:post:42");
// acked. DB still says old count.
// background flusher, every 5s:
//   read counter → UPDATE posts
//   SET views = counter`}</CodeBlock>
        </>),
      },
      {
        heading: "Real example — view counts and metrics",
        tone: "orange",
        content: <P>📊 A video view counter absorbing a million increments a minute cannot hit Postgres per view. Write-behind batches them; losing a few seconds of view counts in a crash is a rounding error, not an incident.</P>,
      },
      {
        heading: "Why it matters",
        tone: "green",
        content: (<>
          <WhyRow icon="🚀" lead="Write throughput" detail="the DB sees batches, not individual writes." />
          <WhyRow icon="💣" lead="Loss window" detail="acknowledged ≠ durable until the flush lands." />
          <WhyRow icon="🎯" lead="Fit" detail="analytics/metrics pipelines where eventual consistency and rare loss are acceptable." />
        </>),
      },
      {
        heading: "✗ Not good — write-behind for payments",
        tone: "red",
        content: (<>
          <P>❌ Acknowledging a payment into a cache queue. A crash before flush means money moved but no record exists — unrecoverable and unauditable.</P>
          <CodeBlock>{`// ✗ payment acked from RAM only
await redis.rpush("payments", p);
return { ok: true };  // not durable!`}</CodeBlock>
        </>),
      },
      {
        heading: "✓ Good — loss-tolerant data, stated out loud",
        tone: "green",
        content: (<>
          <P>✅ Counters, metrics, last-seen timestamps — data where “approximately right, occasionally lost” is a fine trade for throughput. Name the loss window in the interview.</P>
          <CodeBlock>{`// ✓ durable queue if loss matters
await queue.publish("view-event", e);
// consumer batches into DB, replayable`}</CodeBlock>
          <TipPill>Write-behind for high-volume counters: fast acks, batched flushes, and I accept losing a few seconds on a crash.</TipPill>
          <SelfCheck question="What exactly is lost if a write-behind cache crashes?"
            answer="Every write acknowledged since the last successful flush that exists only in cache memory. The caller was told success, so the loss is silent unless you add a durable queue/log." />
        </>),
      },
    ],
  },

  // ── 08 · Read-through ────────────────────────────────────────
  {
    id: "read-through",
    number: "08",
    title: "Read-through: the cache fetches for you",
    subtitle: "Cache as smart proxy — the CDN shape; rare at the app layer",
    blocks: [
      {
        heading: "Architecture — app never talks to the DB directly",
        tone: "neutral",
        content: (
          <div className="flex flex-col gap-0">
            <FlowBox label="App asks cache: profile 123?" color="blue" />
            <FlowArrow label="hit → return · miss → cache loads it" />
            <FlowBox label="Cache (smart proxy + loader)" sublabel="owns the fetch-and-store logic" color="green" />
            <FlowArrow label="only the cache queries" />
            <FlowBox label="Postgres / origin server" sublabel="app code has no DB read path" color="orange" />
          </div>
        ),
      },
      {
        heading: "How — read-side twin of write-through",
        tone: "blue",
        content: (<>
          <P>In <strong>read-through</strong>, the cache itself loads from the database on a miss, stores the result, and returns it — the app only ever talks to the cache. It centralizes caching logic but needs a specialized library or service, which is why app-level Redis setups usually stay cache-aside. The famous exception: a <strong>CDN is read-through</strong> — edge miss, fetch origin, cache, serve (topic 02).</P>
          <CodeBlock>{`// loader registered once with cache
const cache = makeCache({
  load: (key) => db.getByKey(key),
});
const profile =
  await cache.get("user:123:profile");
// miss? cache fetched + stored it`}</CodeBlock>
        </>),
      },
      {
        heading: "Real example — every CDN request",
        tone: "orange",
        content: <P>🌐 Your browser asks the edge for an image; the edge misses, fetches from origin, caches, and serves. You never wrote that logic — the CDN is a read-through cache by construction.</P>,
      },
      {
        heading: "Why it matters",
        tone: "green",
        content: (<>
          <WhyRow icon="🧩" lead="Centralized logic" detail="one loader, consistent TTLs and keys everywhere." />
          <WhyRow icon="🛠️" lead="Extra machinery" detail="needs a cache library/service that supports loaders." />
          <WhyRow icon="🎯" lead="Interview use" detail="propose it for CDNs and similar infra, rarely for app-level Redis." />
        </>),
      },
      {
        heading: "✗ Not good — read-through where cache-aside is simpler",
        tone: "red",
        content: (<>
          <P>❌ Adopting a heavyweight caching framework for one profile lookup. More moving parts, same result as ten lines of cache-aside.</P>
          <CodeBlock>{`// ✗ framework for a single key
installCacheFramework()
// vs. get → miss → query → set`}</CodeBlock>
        </>),
      },
      {
        heading: "✓ Good — recognize it, deploy it at the edge",
        tone: "green",
        content: (<>
          <P>✅ Name the CDN as read-through to show pattern fluency; keep app-layer reads cache-aside unless a library already provides loaders. Systems often pair read-through reads with write-through writes.</P>
          <MiniTable title="pattern cheat-sheet" cols={["pattern", "who loads DB", "default?"]} rows={[
            ["cache-aside", "app", "yes — app layer"],
            ["read-through", "cache", "CDN / edge"],
            ["write-through", "cache (sync)", "fresh reads"],
            ["write-behind", "cache (async)", "metrics"],
          ]} />
          <TipPill>A CDN is read-through caching at the edge; at the app layer I would stay cache-aside with Redis.</TipPill>
          <SelfCheck question="Cache-aside vs read-through in one line each?"
            answer="Cache-aside: the app checks the cache and loads the DB itself on a miss. Read-through: the cache loads the DB on a miss and the app only talks to the cache." />
        </>),
      },
    ],
  },

  // ── 09 · Eviction ────────────────────────────────────────────
  {
    id: "eviction",
    number: "09",
    title: "Eviction: what gets kicked out",
    subtitle: "LRU default, LFU for steady popularity, FIFO rarely, TTL always",
    blocks: [
      {
        heading: "Architecture — full cache, new key arrives, someone leaves",
        tone: "neutral",
        content: (
          <div className="flex flex-col gap-0">
            <FlowBox label="Cache full: [A] [B] [C]  (3 slots)" sublabel="new key D needs a slot" color="blue" />
            <FlowArrow label="policy picks the victim" />
            <FlowFork
              leftLabel="LRU"
              leftContent={<FlowBox label="Evict least recently used" sublabel="recency predicts reuse" color="green" />}
              rightLabel="FIFO"
              rightContent={<FlowBox label="Evict oldest inserted" sublabel="may kick a still-hot key" color="red" />}
            />
          </div>
        ),
      },
      {
        heading: "Types — the four policies to name",
        tone: "blue",
        content: (<>
          <MiniTable title="eviction policies" cols={["policy", "evicts", "when it wins"]} rows={[
            ["LRU", "least recently used", "default; recency = reuse"],
            ["LFU", "least frequently used", "steady hits: trending, top lists"],
            ["FIFO", "oldest inserted", "simple; ignores usage"],
            ["TTL", "expired by age", "freshness bound, combine"],
          ]} />
          <P><strong>LRU</strong> tracks access order (linked list / ring buffer) so eviction is O(1) and adapts to shifting hot sets — the safe default. <strong>LFU</strong> counts accesses per key (often approximated) and protects consistently popular keys. <strong>FIFO</strong> is a plain queue: simple, but it can evict a hot key just for being old. <strong>TTL</strong> is not an eviction policy by itself — it expires entries by age and is combined with LRU/LFU to bound staleness. Race them in the <Link href="/system-design/caching/simulator/#eviction">eviction simulator</Link>.</P>
          <CodeBlock>{`// Redis: LRU-style eviction + TTLs
maxmemory-policy allkeys-lru
SET user:123:profile ... EX 600
// memory bounded AND staleness bounded`}</CodeBlock>
        </>),
      },
      {
        heading: "Real example — trending videos vs yesterday’s viral clip",
        tone: "orange",
        content: <P>🎬 A top-playlist key hit every second for months deserves protection (LFU). A clip that was hot yesterday but untouched since should make room (LRU). The workload’s shape picks the policy.</P>,
      },
      {
        heading: "Why it matters",
        tone: "green",
        content: (<>
          <WhyRow icon="💾" lead="Memory is finite" detail="no policy = OOM or unbounded growth; eviction is mandatory." />
          <WhyRow icon="🎯" lead="Hit rate is the score" detail="the right victim choice is worth real DB load." />
          <WhyRow icon="⏰" lead="TTL is freshness" detail="sessions and API responses must eventually refresh — TTL guarantees it." />
        </>),
      },
      {
        heading: "✗ Not good — TTL alone, no eviction policy",
        tone: "red",
        content: (<>
          <P>❌ “Everything expires in an hour” with a write flood inside that hour: memory fills long before anything expires, and Redis starts rejecting writes or OOM-killing.</P>
          <CodeBlock>{`// ✗ expiry is not a memory bound
SET k v EX 3600   // × 50M keys
// RAM full in minutes, TTLs irrelevant`}</CodeBlock>
        </>),
      },
      {
        heading: "✓ Good — LRU + TTL, LFU when popularity is stable",
        tone: "green",
        content: (<>
          <P>✅ State both knobs: an eviction policy for memory pressure and a TTL for freshness. Ten minutes on profiles, immediate invalidation on edit.</P>
          <CodeBlock>{`// ✓ two bounds, two jobs
policy: allkeys-lru   // memory bound
TTL: 600s on profiles // freshness bound`}</CodeBlock>
          <TipPill>LRU eviction with a 10-minute TTL on profiles — memory stays bounded and data cannot go too stale.</TipPill>
          <SelfCheck question="Why is TTL not an eviction policy by itself?"
            answer="TTL removes entries by age, but under a write flood memory fills before entries age out. You still need a policy (LRU/LFU) deciding what leaves under memory pressure; TTL adds the freshness bound." />
        </>),
      },
    ],
  },

  // ── 10 · Stampede ────────────────────────────────────────────
  {
    id: "stampede",
    number: "10",
    title: "Stampede: everyone misses at once",
    subtitle: "Hot key expires under load — 1 refill or 1,000 DB queries?",
    blocks: [
      {
        heading: "Architecture — one expiry, a thousand identical misses",
        tone: "neutral",
        content: (
          <div className="flex flex-col gap-0">
            <FlowBox label="feed:home cached, TTL 60s — expires 12:01:00" color="blue" />
            <FlowArrow label="1,000 requests arrive that second" />
            <FlowFork
              leftLabel="✗ No protection"
              leftContent={<FlowBox label="1,000 DB queries at once" sublabel="DB melts, cascading failure" color="red" />}
              rightLabel="✓ Single-flight"
              rightContent={<FlowBox label="1 query refills, 999 wait" sublabel="all served from the refill" color="green" />}
            />
          </div>
        ),
      },
      {
        heading: "How — coalesce the refill, or refresh early",
        tone: "blue",
        content: (<>
          <P>A <strong>cache stampede</strong> (thundering herd): a popular entry expires and every concurrent request misses and rebuilds it simultaneously. Fixes: <strong>request coalescing / single-flight</strong> — one request refills while others wait for its result (most effective); <strong>cache warming</strong> — refresh hot keys before expiry (only helps TTL expiry, not write-invalidation); <strong>probabilistic early expiration</strong> — some requests refresh slightly early. Feel the difference in the <Link href="/system-design/caching/simulator/#stampede">stampede simulator</Link>.</P>
          <CodeBlock>{`// single-flight per key
if (!inflight.has(key)) {
  inflight.set(key, loadAndCache(key)
    .finally(() =>
      inflight.delete(key)));
}
return inflight.get(key);
// 1,000 callers on THIS server, 1 query.
// Per-instance: N servers → up to N
// refills, unless a distributed lock /
// lease coordinates them. Usually fine:
// N queries, not 1,000.`}</CodeBlock>
        </>),
      },
      {
        heading: "Real example — the homepage feed at TTL expiry",
        tone: "orange",
        content: <P>📰 Feed cached for 60 seconds, thousands of readers per second. At the expiry instant, an unprotected cache turns one expensive feed query into thousands — the exact spike caching was supposed to prevent, now self-inflicted on a schedule.</P>,
      },
      {
        heading: "Why it matters",
        tone: "green",
        content: (<>
          <WhyRow icon="🌊" lead="Self-inflicted spike" detail="the cache creates the thundering herd it was meant to absorb." />
          <WhyRow icon="🔁" lead="Same shape on failure" detail="Redis down = every request misses = stampede into the DB." />
          <WhyRow icon="🎯" lead="Interviewer probe" detail="bringing up caching invites “what happens when it expires/dies?”" />
        </>),
      },
      {
        heading: "✗ Not good — identical TTLs on every hot key",
        tone: "red",
        content: (<>
          <P>❌ Warming a thousand keys at deploy with the same 60s TTL: they all expire in the same second, every minute, forever — a metronome of stampedes.</P>
          <CodeBlock>{`// ✗ synchronized expiry
for (k of keys) set(k, v, "EX", 60)
// all die together, every minute`}</CodeBlock>
        </>),
      },
      {
        heading: "✓ Good — single-flight + jittered TTLs",
        tone: "green",
        content: (<>
          <P>✅ Coalesce refills per key, add random jitter to TTLs so expiries spread out, and warm the hottest keys ahead of expiry.</P>
          <CodeBlock>{`// ✓ spread the expiries
const ttl = 60 + Math.random() * 30;
set(key, value, "EX", ttl);
// + single-flight on refill`}</CodeBlock>
          <TipPill>For hot keys I would coalesce refills — one request rebuilds, the rest wait — plus jittered TTLs so keys do not expire in lockstep.</TipPill>
          <SelfCheck question="Why does cache warming not fix every stampede?"
            answer="Warming refreshes keys before TTL expiry. If entries disappear via write-invalidation instead, there is no scheduled expiry to warm ahead of — you need single-flight/coalescing for that path." />
        </>),
      },
    ],
  },

  // ── 11 · Consistency + hot keys ──────────────────────────────
  {
    id: "consistency-hot-keys",
    number: "11",
    title: "Consistency & hot keys: the two sharp edges",
    subtitle: "Stale copies after writes; one key melting one Redis shard",
    blocks: [
      {
        heading: "Architecture — two ways “working” cache still hurts",
        tone: "neutral",
        content: (
          <div className="flex flex-col gap-0">
            <FlowFork
              leftLabel="Stale read"
              leftContent={<FlowBox label="DB: new photo · Cache: old photo" sublabel="readers see yesterday until refresh" color="orange" />}
              rightLabel="Hot key"
              rightContent={<FlowBox label="user:celebrity → 1M req/s" sublabel="one shard at 100%, rest idle" color="red" />}
            />
            <FlowArrow label="both happen while hit rate looks great" />
            <FlowBox label="Fixes: invalidate on write · replicate / local-cache hot keys" color="green" />
          </div>
        ),
      },
      {
        heading: "How — pick a freshness strategy, spread the heat",
        tone: "blue",
        content: (<>
          <P><strong>Consistency:</strong> writes usually hit the DB first, leaving a window where the cache serves the old value. No perfect fix — choose by freshness need: <strong>invalidate on write</strong> (delete the key after updating the DB), <strong>short TTLs</strong> if slight staleness is fine, or <strong>accept eventual consistency</strong> for feeds/metrics/analytics. <strong>Hot keys:</strong> one key taking a huge share of traffic overloads the single Redis shard holding it, even at a 99% hit rate. Fixes: <strong>replicate</strong> the key across nodes and balance reads, add an <strong>in-process local cache</strong> for the hottest values, or <strong>rate-limit</strong> abusive per-key traffic. See both in the <Link href="/system-design/caching/simulator/#writes-staleness">staleness</Link> and <Link href="/system-design/caching/simulator/#hot-key-layers">hot-key</Link> simulators.</P>
          <CodeBlock>{`// invalidate on write
await db.updateUser(id, { photo });
await redis.del("user:" + id +
  ":profile");
// hot key: local copy, 5s TTL
local.set("user:celebrity", v, 5_000);`}</CodeBlock>
        </>),
      },
      {
        heading: "Real example — celebrity profile, viral post",
        tone: "orange",
        content: <P>🌟 Everyone opens the same celebrity profile at once: millions of reads for one key, one Redis node melting while its siblings idle. Caching “worked” — distribution did not. Viral content breaks the assumption that load spreads evenly.</P>,
      },
      {
        heading: "Why it matters",
        tone: "green",
        content: (<>
          <WhyRow icon="🪞" lead="Two copies, one truth" detail="every cache is a consistency decision, stated or not." />
          <WhyRow icon="🔥" lead="Averages lie" detail="hit rate can be perfect while one shard is the bottleneck." />
          <WhyRow icon="🎯" lead="Senior signal" detail="naming these unprompted separates “add Redis” from real design." />
        </>),
      },
      {
        heading: "✗ Not good — update DB, forget the cache",
        tone: "red",
        content: (<>
          <P>❌ Profile photo updated in Postgres, old photo served from Redis for the full TTL. User re-uploads, support ticket, “your app is broken.”</P>
          <CodeBlock>{`// ✗ write path ignores the cache
await db.updateUser(id, { photo });
// redis still serves the old photo`}</CodeBlock>
        </>),
      },
      {
        heading: "✓ Good — delete on write, layer the hot keys",
        tone: "green",
        content: (<>
          <P>✅ Invalidate (delete, do not update — the next read refills one consistent copy), keep TTLs as the backstop, and give proven hot keys a local/replicated layer.</P>
          <CodeBlock>{`// ✓ delete beats update: fewer races
// (two writers cannot set stale values
// over each other). One remains: a slow
// refill can re-cache the old value
// after the delete — the TTL backstop
// is what bounds that window.
await db.updateUser(id, patch);
await redis.del(key);  // refill on read`}</CodeBlock>
          <TipPill>On writes I delete the cache entry so the next read refills fresh; for hot keys, a short-TTL in-process layer keeps one shard from melting.</TipPill>
          <SelfCheck question="Your hit rate is 99% but latency is spiking. Cache-related suspect?"
            answer="A hot key: one entry (celebrity profile, viral post) concentrating traffic on a single Redis shard. Replicate the key, add an in-process layer, or rate-limit per key." />
        </>),
      },
    ],
  },

  // ── 12 · Interview playbook ──────────────────────────────────
  {
    id: "interview-playbook",
    number: "12",
    title: "Interview playbook: when & how to bring it up",
    subtitle: "Quantify the bottleneck first, then the 5-step introduction",
    blocks: [
      {
        heading: "Architecture — the 5-step introduction, in order",
        tone: "neutral",
        content: (
          <div className="flex flex-col gap-0">
            <FlowBox label="1 · Bottleneck: profile reads 500/s × 30ms" sublabel="specific, quantified, DB-bound" color="red" />
            <FlowArrow />
            <FlowBox label="2 · What: user:123:profile, trending:posts:global" sublabel="frequent, slow-changing, expensive" color="blue" />
            <FlowArrow />
            <FlowBox label="3 · Pattern: cache-aside on Redis (+CDN for media)" color="green" />
            <FlowArrow />
            <FlowBox label="4 · Eviction: LRU + 10-min TTL, invalidate on edit" color="green" />
            <FlowArrow />
            <FlowBox label="5 · Downsides: staleness, Redis down, stampede" sublabel="pick the 1–2 that matter here" color="orange" />
          </div>
        ),
      },
      {
        heading: "How — triggers that justify caching",
        tone: "blue",
        content: (<>
          <P>Do not open with caching; earn it. Bring it up when you can point at one of these, with rough numbers: <strong>read-heavy load</strong> (10M users × 20 reads/day = 200M DB reads at 20–50ms each; cache serves in ~1–2ms), <strong>expensive queries</strong> (a 200ms multi-join feed, cached 60s, served in 1ms), <strong>high DB CPU</strong> (80% at peak on repeated reads; caching the hot queries cuts DB load by roughly 70–80%), or <strong>latency requirements</strong> (sub-10ms API vs 30–50ms queries — caching is forced). Pattern: identify the problem, quantify it, then show the cache solving it.</P>
          <CodeBlock>{`// the sentence shape that works
"Profile reads: 500/s, 30ms each —
 that is the bottleneck. Cache-aside
 in Redis, key user:{id}:profile,
 LRU + 10-min TTL, delete on edit.
 If Redis dies we fall back to
 Postgres behind a circuit breaker."`}</CodeBlock>
        </>),
      },
      {
        heading: "Real example — downsides, chosen not listed",
        tone: "orange",
        content: <P>🎤 Strong candidates do not recite every failure mode. They pick the one or two relevant to <em>this</em> system — invalidation for profiles, stampede for the feed, Redis-down fallback with circuit breakers so the DB is not crushed — and handle those concretely. Staff-level: focus on the non-obvious ones.</P>,
      },
      {
        heading: "Why it matters",
        tone: "green",
        content: (<>
          <WhyRow icon="🧮" lead="Numbers first" detail="quantified bottleneck = engineering; “add Redis” = guessing." />
          <WhyRow icon="🗂️" lead="Keys are design" detail="naming user:123:profile shows you thought about lookups." />
          <WhyRow icon="🚫" lead="Do not cache everything" detail="showing restraint — a good index may suffice — is itself a signal." />
        </>),
      },
      {
        heading: "✗ Not good — cache as the opening move",
        tone: "red",
        content: (<>
          <P>❌ “First, Redis in front of everything” before requirements, scale, or a single number. The interviewer now probes consistency and failure modes you have not set up — on a system that may not need a cache at all.</P>
          <CodeBlock>{`// ✗ solution before problem
"Add Redis + CDN + local cache"
// for 100 users/day? why?`}</CodeBlock>
        </>),
      },
      {
        heading: "✓ Good — bottleneck → what → pattern → eviction → downsides",
        tone: "green",
        content: (<>
          <P>✅ Walk the five steps in order, layer CDN only for media and in-process only for proven hot keys, and close with the failure plan: fallback to DB behind a circuit breaker, a small in-process cache as a last-resort layer, coalescing for popular keys.</P>
          <MiniTable title="closing checklist" cols={["question", "your answer ready?"]} rows={[
            ["what is slow, how much?", "500/s × 30ms profiles"],
            ["what exactly is cached?", "keys named, TTL set"],
            ["which pattern, why?", "cache-aside default"],
            ["memory bounded how?", "LRU eviction"],
            ["stale / down / stampede?", "invalidate · breaker · coalesce"],
          ]} />
          <TipPill>Caching after the bottleneck, not before: what, keys, pattern, eviction, then what breaks.</TipPill>
          <SelfCheck question="Recite the 5-step caching introduction."
            answer="1) Identify the bottleneck with numbers. 2) Decide what to cache and name the keys. 3) Choose the architecture/pattern. 4) Set eviction + TTL. 5) Address the relevant downsides: invalidation, cache failure, stampede." />
        </>),
      },
    ],
  },
];
