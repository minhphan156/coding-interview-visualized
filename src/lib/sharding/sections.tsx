// Sharding study page — original study notes.
// Reference lesson: https://www.hellointerview.com/learn/courses/system-design/lesson/thinking-in-scale/sharding
// Same block pattern as API Design / Data Modeling / Database Indexing:
// each card answers ONE question (What/How → visual → code → real example
// → why → Bad → Good → tip → self-check). All wording and visuals here
// are original; the reference lesson is linked on the page, not copied.

import type { ReactNode } from "react";
import {
  CodeBlock, WhyRow, TipPill, SelfCheck, FlowBox, FlowArrow, FlowFork,
  type ApiDesignSection,
} from "@/lib/api-design/sections";
import {
  AddShardAnimation, CeilingAnimation, DirectoryAnimation, HashAnimation,
  HotSpotAnimation, PartitionAnimation, RangeAnimation, SagaAnimation,
  ScatterAnimation, ShardKeyAnimation,
} from "@/components/sharding-animations";

export type ShardingSection = ApiDesignSection;

const basePath = process.env.NEXT_PUBLIC_GALLERY_BASE_PATH ?? "";

function P({ children }: { children: ReactNode }) {
  return <p className="text-[15px] leading-relaxed mb-2 last:mb-0">{children}</p>;
}
function Muted({ children }: { children: ReactNode }) {
  return <p className="text-[14px] text-[#aaaaaa] leading-relaxed mb-2 last:mb-0">{children}</p>;
}
function Link({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={`${basePath}${href}`} style={{ color: "#a78bfa", textDecoration: "underline", textUnderlineOffset: 3, display: "inline-flex", alignItems: "center", minHeight: 44 }}>
      {children}
    </a>
  );
}

/** One shard box with a load bar — the building block of the diagrams. */
function ShardBox({ label, sub, load, hot = false }: {
  label: string; sub: string; load: number; hot?: boolean;
}) {
  const color = hot ? "#e57373" : "#66bb6a";
  return (
    <div style={{
      flex: "1 1 0", minWidth: 0, border: `1.5px solid ${color}`,
      background: hot ? "#2a1515" : "#0f2a14", borderRadius: 10, padding: "8px 8px 10px",
    }}>
      <div style={{ fontFamily: "monospace", fontSize: 13, fontWeight: 800, color, textAlign: "center" }}>{label}</div>
      <div style={{ fontSize: 12, color: "#aaaaaa", textAlign: "center", lineHeight: 1.35, margin: "2px 0 8px" }}>{sub}</div>
      <div aria-hidden style={{ height: 8, borderRadius: 4, background: "#2a2a2a", overflow: "hidden" }}>
        <div style={{ height: "100%", width: `${load}%`, background: color, borderRadius: 4 }} />
      </div>
      <div style={{ fontSize: 11, color: "#888", textAlign: "center", marginTop: 3 }}>load {load}%</div>
    </div>
  );
}

function ShardRow({ children }: { children: ReactNode }) {
  return <div style={{ display: "flex", gap: 8, width: "100%", minWidth: 0 }}>{children}</div>;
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

export const shardingSections: ShardingSection[] = [

  // ── 00 · Don't shard early ───────────────────────────────────
  {
    id: "dont-shard-early",
    number: "00",
    title: "Don’t shard early",
    subtitle: "Prove the single database is the bottleneck first — then split",
    blocks: [
      {
        heading: "What — one machine has a ceiling",
        tone: "neutral",
        content: (<>
          <div className="flex flex-col gap-0">
            <FlowBox label="App growing: more users, more rows" color="blue" />
            <FlowArrow label="first move: bigger instance" />
            <FlowBox label="One database, scaled up" sublabel="more CPU · more RAM · more disk" color="neutral" />
            <FlowArrow label="eventually" />
            <FlowBox label="Ceiling: storage, writes, or reads saturate" sublabel="even big cloud DBs top out — Aurora ≈ 256 TiB" color="red" />
          </div>
          <Muted>Sharding = splitting the data across several machines. It is the answer to a <em>proven</em> ceiling, not a starting move.</Muted>
          <CeilingAnimation />
        </>),
      },
      {
        heading: "How — do the math before you propose it",
        tone: "blue",
        content: (<>
          <P>Three ceilings can force the split. Name the one you hit, with numbers:</P>
          <CodeBlock>{`storage:  500M users × 5 KB
          ≈ 2.5 TB  → fits today,
          10× growth → shard
writes:   50K writes/sec peak
          → one DB struggles
reads:    100M daily users,
          many queries each
          → replicas not enough`}</CodeBlock>
        </>),
      },
      {
        heading: "Real example — a well-tuned single DB goes far",
        tone: "orange",
        content: <P>🚀 Plenty of real products run for years on one Postgres with good indexes (see <Link href="/system-design/db-indexing/">Database Indexing</Link>) and a read replica or two. The split only earns its complexity when the numbers say the box itself is full.</P>,
      },
      {
        heading: "Why it matters",
        tone: "green",
        content: (<>
          <WhyRow icon="🧮" lead="Math first" detail="“we shard” without a bottleneck reads as guessing, not engineering." />
          <WhyRow icon="💸" lead="Sharding is expensive" detail="routing, hot spots, cross-shard queries, weaker transactions — topics 07–09." />
          <WhyRow icon="🎯" lead="The interview formula" detail="bottleneck → why one DB fails → then propose sharding." />
        </>),
      },
      {
        heading: "✗ Not good — sharding in minute two",
        tone: "red",
        content: (<>
          <P>❌ “We’ll shard the users table across 64 databases” before anyone asked how many users there are. You just bought every distributed-systems problem for a dataset that fits on a laptop.</P>
          <CodeBlock>{`// ✗ no numbers, straight to shards
shard(users, 64)`}</CodeBlock>
        </>),
      },
      {
        heading: "✓ Good — bottleneck, then split",
        tone: "green",
        content: (<>
          <P>✅ “Peak is ~50K writes/sec and storage grows ~1 TB/month, so one instance saturates within a year. That’s when I’d shard.”</P>
          <TipPill>First the bottleneck and the math — sharding is my answer to that ceiling, not my opening move.</TipPill>
          <SelfCheck question="What three ceilings can justify sharding?"
            answer="Storage (data outgrows one instance), write throughput (writes/sec saturate one machine), and read throughput (even replicas can't spread the read load enough)." />
        </>),
      },
    ],
  },

  // ── 01 · Partitioning vs sharding ────────────────────────────
  {
    id: "partitioning-vs-sharding",
    number: "01",
    title: "Partitioning vs sharding",
    subtitle: "Same idea, different address: inside one instance vs across machines",
    blocks: [
      {
        heading: "What — where do the pieces live?",
        tone: "neutral",
        content: (<>
          <FlowFork
            leftLabel="Partitioning — one machine"
            leftContent={<FlowBox label="1 DB instance" sublabel="orders_2024 · orders_2025 · orders_2026 inside it" color="blue" />}
            rightLabel="Sharding — many machines"
            rightContent={<FlowBox label="N DB instances" sublabel="each machine holds a slice of the rows" color="green" />}
          />
          <PartitionAnimation />
        </>),
      },
      {
        heading: "How — why partition a table at all?",
        tone: "blue",
        content: (<>
          <P>Picture an <code>orders</code> table: 500M rows, 2 TB. “Last month’s orders” scans everything; indexes are enormous; vacuum and index rebuilds drag on the whole table.</P>
          <P>Split it into monthly partitions inside the same instance and that query touches only one piece — <strong>partition pruning</strong>. Maintenance also shrinks to one partition at a time. No new machines involved.</P>
          <CodeBlock>{`orders (500M rows, 2 TB)
 ├─ orders_2026_10
 ├─ orders_2026_11
 └─ orders_2026_12  ← query hits
                      only this one`}</CodeBlock>
        </>),
      },
      {
        heading: "Real example — rows vs columns",
        tone: "orange",
        content: (<>
          <P>🗂️ <strong>Horizontal</strong> partitioning splits <em>rows</em>: one partition per year, same columns, fewer rows each. <strong>Vertical</strong> splits <em>columns</em>: hot columns in one place, big rarely-read blobs in another — same rows, fewer columns each.</P>
          <P>Sharding is the horizontal idea carried across machines.</P>
        </>),
      },
      {
        heading: "Why it matters",
        tone: "green",
        content: (<>
          <WhyRow icon="🗣️" lead="Terms are used loosely" detail="engineers say both words for both things — don't fight over vocabulary." />
          <WhyRow icon="📍" lead="Be clear on the address" detail="the one fact that matters: does the data live on one machine or many?" />
          <WhyRow icon="🪜" lead="Partition first" detail="it fixes scan/maintenance pain without distributed-systems costs." />
        </>),
      },
      {
        heading: "✗ Not good — vague splitting talk",
        tone: "red",
        content: <P>❌ “We’ll partition the database to scale writes.” Partitioning inside one instance adds no write capacity — same CPU, same disk. The sentence hides the only question that matters.</P>,
      },
      {
        heading: "✓ Good — name the machine count",
        tone: "green",
        content: (<>
          <P>✅ “First, monthly partitions inside Postgres for pruning and cheaper vacuum. If writes still saturate the box, then shard across machines.”</P>
          <TipPill>Partitioning reorganizes one machine; sharding spreads across many — I’ll say which one I mean.</TipPill>
          <SelfCheck question="A 2 TB orders table gets monthly partitions. What got faster, and what didn't change?"
            answer="Queries for a month prune to one partition and maintenance (vacuum, index rebuilds) shrinks to one piece. Total capacity and write throughput didn't change — it's still one machine." />
        </>),
      },
    ],
  },

  // ── 02 · What a shard is ─────────────────────────────────────
  {
    id: "what-is-a-shard",
    number: "02",
    title: "What a shard is",
    subtitle: "A standalone database holding one slice — add shards, add capacity",
    blocks: [
      {
        heading: "Architecture — orders split by id",
        tone: "neutral",
        content: (<>
          <div className="flex flex-col gap-0">
            <FlowBox label="App / router" sublabel="decides which shard owns each row" color="blue" />
            <FlowArrow label="route by order id" />
          </div>
          <ShardRow>
            <ShardBox label="Shard A" sub="orders 1–1M" load={45} />
            <ShardBox label="Shard B" sub="orders 1M–2M" load={50} />
            <ShardBox label="Shard C" sub="orders 2M–3M" load={42} />
          </ShardRow>
          <Muted>Together the shards hold the full dataset; no single machine holds all of it or takes all the traffic.</Muted>
          <AddShardAnimation />
        </>),
      },
      {
        heading: "How — each shard is a whole database",
        tone: "blue",
        content: (<>
          <P>A shard is not a file or a table — it is a complete database with its own CPU, memory, storage, and connection pool. That independence is the point: total storage and read/write throughput grow as you add shards.</P>
          <CodeBlock>{`shard = standalone DB
  own CPU · RAM · disk
  own connection pool
  holds only its slice

more shards
  → more total capacity
  → more total throughput`}</CodeBlock>
        </>),
      },
      {
        heading: "Real example — growth becomes “add a box”",
        tone: "orange",
        content: <P>📦 An orders system outgrowing 3 shards adds a 4th and moves a slice of ids onto it. Capacity went up without buying one giant machine — that horizontal growth is what you’re paying for.</P>,
      },
      {
        heading: "Why it matters — and what it costs",
        tone: "green",
        content: (<>
          <WhyRow icon="📈" lead="Scales out, not just up" detail="capacity and throughput add up across machines." />
          <WhyRow icon="🧭" lead="New job: routing" detail="every query must find the shard that owns its rows." />
          <WhyRow icon="⚖️" lead="New jobs: balance + rebalance" detail="pick a shard key, avoid hot spots, move data as shards grow." />
        </>),
      },
      {
        heading: "✗ Not good — shards as mere folders",
        tone: "red",
        content: <P>❌ Treating shards like partitions on one box: “we sharded, so queries just work.” Across machines there is no free join, no free transaction, no free “search everything” — the app/router now owns those problems.</P>,
      },
      {
        heading: "✓ Good — name the trade in one breath",
        tone: "green",
        content: (<>
          <P>✅ “Each shard is a standalone DB, so capacity scales by adding machines — in exchange we own routing, hot spots, and rebalancing.”</P>
          <TipPill>A shard is a full database holding one slice; I gain scale-out and take on routing and balance.</TipPill>
          <SelfCheck question="What does a shard own that a partition doesn't?"
            answer="Its own machine resources — CPU, memory, storage, connection pool. A partition shares all of those with the rest of its instance." />
        </>),
      },
    ],
  },

  // ── 03 · Choosing the shard key ──────────────────────────────
  {
    id: "choosing-shard-key",
    number: "03",
    title: "Choosing the shard key",
    subtitle: "The field you split by decides balance and query cost",
    blocks: [
      {
        heading: "What — two decisions, key first",
        tone: "neutral",
        content: (<>
          <div className="flex flex-col gap-0">
            <FlowBox label="1 · Shard key: what to split by" sublabel="e.g. user_id — defines the groups" color="blue" />
            <FlowArrow label="then" />
            <FlowBox label="2 · Distribution: how groups map to shards" sublabel="range / hash / directory — topics 04–06" color="green" />
          </div>
          <Muted>“I’ll shard by ___” is the sentence interviewers listen for. The blank needs a reason.</Muted>
          <ShardKeyAnimation />
        </>),
      },
      {
        heading: "How — three tests for a good key",
        tone: "blue",
        content: (<>
          <P><strong>High cardinality</strong> — many distinct values, so data can spread. <strong>Even distribution</strong> — no value dominates. <strong>Aligns with queries</strong> — common queries hit one shard.</P>
          <MiniTable title="candidate keys" cols={["key", "verdict", "why"]} rows={[
            ["user_id", "✓ good", "millions of values, queries are per-user"],
            ["order_id", "✓ good", "millions of orders, lookup by order"],
            ["is_premium", "✗ bad", "boolean: only 2 groups ever"],
            ["created_at", "✗ bad", "all new writes pile on latest"],
            ["country", "✗ risky", "90% US → one giant shard"],
          ]} />
        </>),
      },
      {
        heading: "Real example — user-centric app",
        tone: "orange",
        content: <P>👤 Profile, orders, likes, settings — nearly every query already says “for this user.” Shard by <code>user_id</code> and those queries land on exactly one shard, fast and simple. The key matches the access pattern you designed in <Link href="/system-design/data-modeling/">Data Modeling</Link>.</P>,
      },
      {
        heading: "Why it matters",
        tone: "green",
        content: (<>
          <WhyRow icon="⚖️" lead="Bad key, lopsided shards" detail="one shard drowns while others idle — topic 07." />
          <WhyRow icon="🔀" lead="Bad key, expensive queries" detail="queries that don't match the key hit every shard — topic 08." />
          <WhyRow icon="🔒" lead="Hard to change later" detail="re-keying means moving most of your data." />
        </>),
      },
      {
        heading: "✗ Not good — sharding by a boolean",
        tone: "red",
        content: (<>
          <P>❌ <code>is_premium</code> gives two groups, so at most two shards — and if most users are free, one shard holds almost everything. Same failure shape as <code>country</code> with 90% US users.</P>
          <CodeBlock>{`// ✗ two values = two piles
shard_by(is_premium)
// free shard: 95% of data`}</CodeBlock>
        </>),
      },
      {
        heading: "✓ Good — key follows the queries",
        tone: "green",
        content: (<>
          <P>✅ “Most queries are scoped to one user, so <code>user_id</code>: high cardinality, even spread, single-shard reads.” Try every candidate key on 1,000 users in the <Link href="/system-design/sharding/simulator/#shard-key">simulator: pick the shard key</Link>.</P>
          <TipPill>I pick the shard key from access patterns: many values, even spread, common queries on one shard.</TipPill>
          <SelfCheck question="Why is created_at a weak shard key for a growing table?"
            answer="Every new write has the newest timestamp, so writes all land on the latest shard — a permanent write hot spot while old shards idle." />
        </>),
      },
    ],
  },

  // ── 04 · Range-based ─────────────────────────────────────────
  {
    id: "range-based",
    number: "04",
    title: "Range-based sharding",
    subtitle: "Contiguous value ranges per shard — simple, great for scans",
    blocks: [
      {
        heading: "Architecture — ranges of user_id",
        tone: "neutral",
        content: (<>
          <ShardRow>
            <ShardBox label="Shard 1" sub="users 1–1M" load={40} />
            <ShardBox label="Shard 2" sub="users 1M–2M" load={55} />
            <ShardBox label="Shard 3" sub="users 2M–3M" load={88} />
          </ShardRow>
          <Muted>New signups land in the last range — watch that load bar.</Muted>
          <RangeAnimation />
        </>),
      },
      {
        heading: "How — assign ranges, route by value",
        tone: "blue",
        content: (<>
          <P>Pick a key like <code>user_id</code> or <code>created_at</code>, cut its value space into ranges, give each range a shard. Routing is a range check — no hashing, easy to reason about.</P>
          <CodeBlock>{`shard1 → user_id 1 .. 1M
shard2 → user_id 1M .. 2M
shard3 → user_id 2M .. 3M

scan users 500K..600K
  → shard1 only ✓`}</CodeBlock>
          <P>The win: <strong>range scans stay efficient</strong> — a contiguous slice of keys usually lives on one shard.</P>
        </>),
      },
      {
        heading: "Real example — multi-tenant SaaS",
        tone: "orange",
        content: <P>🏢 Each company tenant gets its own id range. Company A’s users only query A’s range, B’s only B’s — traffic naturally spreads across shards, and “all of tenant A’s data” is one place. Ranges fit when different groups query different ranges.</P>,
      },
      {
        heading: "Why it matters",
        tone: "green",
        content: (<>
          <WhyRow icon="🧩" lead="Simplest to explain + operate" detail="ranges are visible, debuggable, predictable." />
          <WhyRow icon="📏" lead="Range queries stay cheap" detail="neighbors in key space are neighbors on disk." />
          <WhyRow icon="🔥" lead="Real traffic is uneven" detail="recent/active ranges run hot; old ranges idle." />
        </>),
      },
      {
        heading: "✗ Not good — ranges over time for writes",
        tone: "red",
        content: (<>
          <P>❌ Shard orders by <code>created_at</code> ranges: every new order writes to the newest shard, and most reads want recent orders too. One shard takes nearly all traffic; the rest are archives.</P>
          <CodeBlock>{`// ✗ latest range = hot spot
shard_by(created_at range)
// writes today → 1 shard`}</CodeBlock>
        </>),
      },
      {
        heading: "✓ Good — ranges where ranges are queried",
        tone: "green",
        content: (<>
          <P>✅ “Tenants query only their own id range, so range sharding spreads load and keeps tenant scans on one shard.” Compare routing rules in the <Link href="/system-design/sharding/simulator/#routing">simulator: range vs hash vs directory</Link>.</P>
          <TipPill>Range sharding when access naturally splits by range — and I watch the newest range for heat.</TipPill>
          <SelfCheck question="When does range sharding beat hashing?"
            answer="When queries scan contiguous ranges (or tenants own ranges): the scan hits one shard instead of scattering, and routing stays trivially explainable." />
        </>),
      },
    ],
  },

  // ── 05 · Hash-based ──────────────────────────────────────────
  {
    id: "hash-based",
    number: "05",
    title: "Hash-based sharding (the default)",
    subtitle: "Hash the key, spread evenly — plan how you reshard",
    blocks: [
      {
        heading: "Architecture — hash decides the shard",
        tone: "neutral",
        content: (<>
          <div className="flex flex-col gap-0">
            <FlowBox label="user_id 42 → hash → bucket" color="blue" />
            <FlowArrow label="same user, same shard, every time" />
          </div>
          <ShardRow>
            <ShardBox label="Shard 0" sub="hash % 4 = 0" load={48} />
            <ShardBox label="Shard 1" sub="hash % 4 = 1" load={52} />
            <ShardBox label="Shard 2" sub="hash % 4 = 2" load={46} />
            <ShardBox label="Shard 3" sub="hash % 4 = 3" load={50} />
          </ShardRow>
          <Muted>The hash scrambles ids, so neighbors in id space land on different shards — load evens out.</Muted>
          <HashAnimation />
        </>),
      },
      {
        heading: "How — modulo routing, and its trap",
        tone: "blue",
        content: (<>
          <CodeBlock>{`shard = hash(user_id) % 4

user 7   → shard 3
user 58  → shard 0
user 913 → shard 2

// grow 4 → 5 shards?
shard = hash(user_id) % 5
// almost EVERY user remaps
// → move most of the data`}</CodeBlock>
          <P><strong>Consistent hashing</strong> fixes the growth story: adding a shard remaps only a fraction of keys instead of nearly all. Either way, you need a resharding plan before you need it.</P>
        </>),
      },
      {
        heading: "Real example — signups spread themselves",
        tone: "orange",
        content: <P>🎲 A launch-day signup spike hashes across all shards evenly — no “newest shard” problem like ranges over time. That even spread is why hash is the default assumption interviewers make unless you say otherwise.</P>,
      },
      {
        heading: "Why it matters",
        tone: "green",
        content: (<>
          <WhyRow icon="⚖️" lead="Even by construction" detail="the hash does the balancing work for ordinary keys." />
          <WhyRow icon="📏" lead="Range scans scatter" detail="contiguous ids live everywhere — scans hit all shards." />
          <WhyRow icon="🔄" lead="Growth needs a plan" detail="plain modulo remaps everything; consistent hashing moves a fraction." />
        </>),
      },
      {
        heading: "✗ Not good — modulo with no exit plan",
        tone: "red",
        content: <P>❌ “<code>hash(user_id) % 4</code>, done.” The day you need shard 5, nearly every row changes address — a giant, risky data migration under load.</P>,
      },
      {
        heading: "✓ Good — hash + consistent hashing",
        tone: "green",
        content: (<>
          <P>✅ “Hash <code>user_id</code> with consistent hashing: even spread now, and adding shards later moves only a fraction of the data.” Count the moved keys in the <Link href="/system-design/sharding/simulator/#resharding">simulator: resharding</Link>.</P>
          <TipPill>Hash-based by default, consistent hashing so growth moves a fraction — not everything.</TipPill>
          <SelfCheck question="Why does % 4 → % 5 hurt, and what softens it?"
            answer="The modulo result changes for almost every key, so almost every row must move. Consistent hashing maps keys onto a ring so a new shard only claims a slice of the key space." />
        </>),
      },
    ],
  },

  // ── 06 · Directory-based ─────────────────────────────────────
  {
    id: "directory-based",
    number: "06",
    title: "Directory-based sharding",
    subtitle: "A lookup table decides — maximum flexibility, extra hop",
    blocks: [
      {
        heading: "Architecture — ask the directory first",
        tone: "neutral",
        content: (<>
          <div className="flex flex-col gap-0">
            <FlowBox label="Request for user 64" color="blue" />
            <FlowArrow label="1 · look up" />
            <FlowBox label="Directory: user_to_shard" sublabel="user 64 → shard 0" color="orange" />
            <FlowArrow label="2 · then query" />
            <FlowBox label="Shard 0" sublabel="the actual data" color="green" />
          </div>
          <DirectoryAnimation />
        </>),
      },
      {
        heading: "How — assignments are data, not a formula",
        tone: "blue",
        content: (<>
          <MiniTable title="user_to_shard" cols={["user", "shard"]} rows={[
            ["31", "shard 2"], ["64", "shard 0"], ["517", "shard 3"],
          ]} />
          <P>No hash, no ranges — a mapping table or service stores where each key lives. Moving a user = updating one row.</P>
        </>),
      },
      {
        heading: "Real example — rescuing a hot tenant",
        tone: "orange",
        content: <P>🚑 One enterprise tenant outgrows its shard. With a directory you move just that tenant to a dedicated shard and flip its mapping — no rehashing the world. That surgical flexibility is the whole appeal.</P>,
      },
      {
        heading: "Why it matters",
        tone: "green",
        content: (<>
          <WhyRow icon="🎛️" lead="Total placement control" detail="hot keys, rebalancing, custom rules — all just mapping edits." />
          <WhyRow icon="⏱️" lead="Every request pays a lookup" detail="extra latency on the hot path, forever." />
          <WhyRow icon="💥" lead="Critical dependency" detail="directory down = system down, even with healthy shards." />
        </>),
      },
      {
        heading: "✗ Not good — directory as the opening answer",
        tone: "red",
        content: <P>❌ Leading with a directory in an interview invites a detour: How is it replicated? Cached? What if it’s stale? You’ll spend the session defending the lookup instead of designing the system. It’s rarely the expected answer.</P>,
      },
      {
        heading: "✓ Good — hash first, directory for exceptions",
        tone: "green",
        content: (<>
          <P>✅ “Hash by <code>user_id</code> normally; if a tenant gets hot, a directory-style override moves just them.” Flexibility where needed, no lookup tax everywhere. Kill the directory in the <Link href="/system-design/sharding/simulator/#routing">simulator: routing</Link>.</P>
          <TipPill>Directory only when placement flexibility is the requirement — otherwise the lookup is pure cost.</TipPill>
          <SelfCheck question="What two costs does directory sharding add to every request?"
            answer="A lookup before the real query (latency), and dependence on the directory service being up and correct (a single point of failure if not carefully replicated)." />
        </>),
      },
    ],
  },

  // ── 07 · Hot spots ───────────────────────────────────────────
  {
    id: "hot-spots",
    number: "07",
    title: "Hot spots & load imbalance",
    subtitle: "One shard drowns while others idle — hashing can’t fix a hot key",
    blocks: [
      {
        heading: "Architecture — the celebrity shard",
        tone: "neutral",
        content: (<>
          <ShardRow>
            <ShardBox label="Shard A" sub="ordinary users" load={35} />
            <ShardBox label="Shard B" sub="⭐ celebrity account" load={98} hot />
            <ShardBox label="Shard C" sub="ordinary users" load={30} />
          </ShardRow>
          <Muted>Profile views, likes, messages for one famous account all route to the same shard.</Muted>
          <HotSpotAnimation />
        </>),
      },
      {
        heading: "How — two ways a shard gets hot",
        tone: "blue",
        content: (<>
          <P><strong>Inherently hot key:</strong> one account draws 1000× a normal user’s traffic. Hashing spread the <em>keys</em> evenly — it cannot split one key’s traffic. <strong>Time-based writes:</strong> shard by date and today’s shard takes every write.</P>
          <CodeBlock>{`detect: per-shard
  latency ↑  CPU ↑
  request volume ↑
one shard ≫ the rest
  → hot spot`}</CodeBlock>
        </>),
      },
      {
        heading: "Real example — fixes that exist in production",
        tone: "orange",
        content: (<>
          <P>🧯 <strong>Isolate hot keys</strong> onto dedicated shards (directory-style move). <strong>Compound key</strong>: <code>hash(user_id + date)</code> spreads one user’s data across shards <em>over time</em>; to split <em>today’s</em> traffic you salt with a bucket — <code>hash(user_id + bucket)</code>. <strong>Dynamic splitting:</strong> MongoDB’s balancer automatically splits and migrates chunks; Vitess resharding is online but operator-driven, not automatic.</P>
        </>),
      },
      {
        heading: "Why it matters",
        tone: "green",
        content: (<>
          <WhyRow icon="🐢" lead="The hot shard is the system" detail="its latency becomes everyone’s latency for that data." />
          <WhyRow icon="🎲" lead="Hashing has a blind spot" detail="even key spread ≠ even traffic when keys differ in fame." />
          <WhyRow icon="📊" lead="You need per-shard metrics" detail="latency, CPU, volume per shard — averages hide the fire." />
        </>),
      },
      {
        heading: "✗ Not good — “hashing balances everything”",
        tone: "red",
        content: <P>❌ Assuming an even hash means even load. One celebrity, one viral post, one giant tenant — the key is balanced, the traffic is not.</P>,
      },
      {
        heading: "✓ Good — name the hot key plan",
        tone: "green",
        content: (<>
          <P>✅ “Hashing spreads ordinary users; for celebrity-scale accounts we isolate hot keys to dedicated shards and watch per-shard CPU/latency.” Feel the 1000× in the <Link href="/system-design/sharding/simulator/#hot-spot">simulator: celebrity hot spot</Link>.</P>
          <TipPill>Hashing spreads keys, not fame — hot keys get isolated, and I monitor per shard.</TipPill>
          <SelfCheck question="Why doesn't a better hash function fix the celebrity problem?"
            answer="All of that account's traffic shares one key value, so any deterministic routing sends it to one shard. The fix is placement (dedicated shard) or splitting the key (compound key), not hashing harder." />
        </>),
      },
    ],
  },

  // ── 08 · Cross-shard operations ──────────────────────────────
  {
    id: "cross-shard-operations",
    number: "08",
    title: "Cross-shard operations",
    subtitle: "Scatter-gather: ask every shard, wait, merge — pay 64×",
    blocks: [
      {
        heading: "Architecture — scatter, then gather",
        tone: "neutral",
        content: (<>
          <div className="flex flex-col gap-0">
            <FlowBox label="“Top 10 posts globally”" sublabel="posts live on every user shard" color="orange" />
            <FlowArrow label="scatter: query all 64 shards" />
          </div>
          <ShardRow>
            <ShardBox label="Shard 1" sub="its top 10" load={60} />
            <ShardBox label="Shard 2" sub="its top 10" load={58} />
            <ShardBox label="… 62 more" sub="each its top 10" load={62} />
          </ShardRow>
          <div className="flex flex-col gap-0">
            <FlowArrow label="gather: wait for all, merge, re-rank" />
            <FlowBox label="Global top 10" sublabel="64× the calls, slowest shard sets latency" color="red" />
          </div>
          <ScatterAnimation />
        </>),
      },
      {
        heading: "How — alignment decides the cost",
        tone: "blue",
        content: (<>
          <CodeBlock>{`// ✓ aligned with shard key
getProfile(user 12345)
  → 1 shard, fast

// ✗ not aligned
topPostsGlobally()
  → 64 shards, wait, merge
  → 64× calls + tail latency`}</CodeBlock>
          <P>Queries matching the shard key are cheap. Global questions — leaderboards, trending, totals — scatter by construction.</P>
        </>),
      },
      {
        heading: "Real example — trending doesn’t need to be live",
        tone: "orange",
        content: <P>🔥 Cache the trending list for a few minutes: one expensive scatter serves thousands of reads. Leaderboards and aggregate stats tolerate slight staleness — eventual consistency is fine there. Denormalizing related data onto the user’s shard, or precomputing with a background job, removes the scatter entirely.</P>,
      },
      {
        heading: "Why it matters",
        tone: "green",
        content: (<>
          <WhyRow icon="📡" lead="Cost multiplies by shard count" detail="64 shards = 64 calls, and you wait for the slowest." />
          <WhyRow icon="🚦" lead="Common-path scatter = redesign signal" detail="cache it, denormalize it, or precompute it." />
          <WhyRow icon="🛠️" lead="Rare is fine" detail="an admin total loaded twice a day can afford to scatter." />
        </>),
      },
      {
        heading: "✗ Not good — scatter on every request",
        tone: "red",
        content: <P>❌ “The home feed queries all shards and merges.” On the hottest path in the product, that’s 64× load plus tail latency on every single load.</P>,
      },
      {
        heading: "✓ Good — precompute the global stuff",
        tone: "green",
        content: (<>
          <P>✅ “Per-user queries hit one shard. Trending is precomputed by a background job and cached — no scatter on the request path.” Watch 64 shards merge in the <Link href="/system-design/sharding/simulator/#cross-shard">simulator: scatter-gather vs cache</Link>.</P>
          <TipPill>Single-shard for the common path; global answers get cached or precomputed, never scattered live.</TipPill>
          <SelfCheck question="Your design scatters for a query that runs on every page load. What's the interviewer hearing?"
            answer="That the shard key or data layout doesn't match the access pattern. The expected move: denormalize, cache, or precompute so the common path stays on one shard." />
        </>),
      },
    ],
  },

  // ── 09 · Consistency ─────────────────────────────────────────
  {
    id: "consistency",
    number: "09",
    title: "Consistency across shards",
    subtitle: "Transactions stop at the shard boundary — design around it",
    blocks: [
      {
        heading: "What — one DB transacts, many coordinate",
        tone: "neutral",
        content: (<>
          <FlowFork
            leftLabel="✓ Single shard"
            leftContent={<FlowBox label="BEGIN … COMMIT" sublabel="deduct + record, both or neither" color="green" />}
            rightLabel="✗ Across shards"
            rightContent={<FlowBox label="Two DBs, no shared transaction" sublabel="account on shard 1, record on shard 2" color="red" />}
          />
          <SagaAnimation />
        </>),
      },
      {
        heading: "How — 2PC, sagas, and designing away",
        tone: "blue",
        content: (<>
          <P><strong>Two-phase commit:</strong> a coordinator asks every shard to prepare, then tells all to commit. Correct, but slow and fragile — a failure mid-way can wedge the system. Production systems mostly avoid it.</P>
          <P><strong>Best:</strong> keep one user’s data on their shard so transactions stay single-shard. <strong>When you must span:</strong> a saga — steps with compensating actions.</P>
          <CodeBlock>{`transfer A → B (saga)
1. deduct from A   (shard 1)
2. add to B        (shard 2)
   step 2 fails?
3. refund A  ← compensating`}</CodeBlock>
        </>),
      },
      {
        heading: "Real example — counts can lag, money can’t vanish",
        tone: "orange",
        content: <P>❤️ A follower count denormalized across shards may disagree for a few seconds — harmless, eventually consistent. A money transfer may not lose funds — hence the saga’s refund step. Match the consistency to what the data means.</P>,
      },
      {
        heading: "Why it matters",
        tone: "green",
        content: (<>
          <WhyRow icon="🧱" lead="Shard boundary = transaction boundary" detail="inside: atomic. Across: you coordinate by hand." />
          <WhyRow icon="🩹" lead="Sagas trade atomicity for availability" detail="eventual consistency with undo steps, no fragile coordinator." />
          <WhyRow icon="🚦" lead="Constant cross-shard txns = wrong key" detail="redesign boundaries instead of coordinating harder." />
        </>),
      },
      {
        heading: "✗ Not good — 2PC everywhere",
        tone: "red",
        content: <P>❌ “We’ll two-phase-commit every cross-shard write.” Slow, fragile, and a coordinator failure stalls writes system-wide — the textbook answer production avoids.</P>,
      },
      {
        heading: "✓ Good — single-shard by design",
        tone: "green",
        content: (<>
          <P>✅ “All of a user’s data lives on their shard, so transactions stay local. The rare cross-user transfer is a saga with a refund compensation.” Fail step 2 yourself in the <Link href="/system-design/sharding/simulator/#saga">simulator: money transfer saga</Link>.</P>
          <TipPill>Design so transactions stay on one shard; sagas for the rest, eventual where it’s harmless.</TipPill>
          <SelfCheck question="In the transfer saga, what happens if adding to B fails after deducting from A?"
            answer="The compensating action runs: refund A. Each saga step has an undo, giving eventual consistency without a distributed transaction." />
        </>),
      },
    ],
  },

  // ── 10 · Modern databases ────────────────────────────────────
  {
    id: "modern-databases",
    number: "10",
    title: "Sharding in modern databases",
    subtitle: "You name the partition key — they run the mechanics, differently",
    blocks: [
      {
        heading: "What — specify the key, skip the internals",
        tone: "neutral",
        content: (<>
          <div className="flex flex-col gap-0">
            <FlowBox label="You choose: partition / shard key" sublabel="e.g. user_id — the design decision" color="blue" />
            <FlowArrow label="database handles" />
            <FlowBox label="Routing · balancing · resharding" sublabel="mechanics differ per system — see below" color="green" />
          </div>
          <Muted>You almost never implement sharding from scratch. But “they all use consistent hashing” is wrong.</Muted>
        </>),
      },
      {
        heading: "How — same promise, different machinery",
        tone: "blue",
        content: (
          <MiniTable title="who does what" cols={["system", "mechanism"]} rows={[
            ["Cassandra", "Murmur3Partitioner + virtual nodes"],
            ["", "token ranges — consistent-hashing-like"],
            ["DynamoDB", "hashes key → internal partitions"],
            ["", "splits/merges; no user-visible ring"],
            ["MongoDB", "range chunks on shard key"],
            ["", "hashed key = ranges over hash space"],
            ["", "balancer splits + migrates chunks"],
            ["Vitess/Citus", "sharding layer over MySQL/Postgres"],
            ["Aurora Limitless", "sharded Aurora PostgreSQL"],
            ["Spanner", "distributed SQL, built-in sharding"],
          ]} />
        ),
      },
      {
        heading: "Real example — the interview-sized claim",
        tone: "orange",
        content: <P>🗄️ “DynamoDB with <code>user_id</code> as partition key” or “Vitess on <code>user_id</code>, operator-driven online resharding when we grow.” Database + key + growth story — that’s the depth expected unless internals are explicitly probed.</P>,
      },
      {
        heading: "Why it matters",
        tone: "green",
        content: (<>
          <WhyRow icon="🎯" lead="Your job is the key" detail="hot partitions still happen with a bad key, managed DB or not." />
          <WhyRow icon="🔍" lead="Mechanics differ" detail="ring vs internal partitions vs chunks — don't blur them." />
          <WhyRow icon="🧰" lead="SQL has layers now" detail="Vitess/Citus add routing + resharding; plain Aurora is single-writer — Limitless is the sharded one." />
        </>),
      },
      {
        heading: "✗ Not good — hand-waving the machinery",
        tone: "red",
        content: <P>❌ “MongoDB uses consistent hashing” (it uses range chunks + a balancer) or “DynamoDB exposes a hash ring” (partitions are internal). Wrong internals undermine a right design.</P>,
      },
      {
        heading: "✓ Good — name DB + key, stop there",
        tone: "green",
        content: (<>
          <P>✅ “Cassandra, partition key <code>user_id</code> — virtual nodes spread token ranges; I’d watch for hot partitions on celebrity keys.”</P>
          <TipPill>I name the database and partition key; internals only if asked — and then accurately.</TipPill>
          <SelfCheck question="Which of Cassandra, DynamoDB, MongoDB is closest to classic consistent hashing?"
            answer="Cassandra — its partitioner maps keys to token ranges with virtual nodes. DynamoDB hides internal partitions; MongoDB balances range chunks (over hash space if the key is hashed)." />
        </>),
      },
    ],
  },

  // ── 11 · Interview script ────────────────────────────────────
  {
    id: "interview-script",
    number: "11",
    title: "Interview script: social app",
    subtitle: "Key → distribution → trade-off → growth, in four moves",
    blocks: [
      {
        heading: "Architecture — the whole design in one picture",
        tone: "neutral",
        content: (<>
          <div className="flex flex-col gap-0">
            <FlowBox label="Queries are user-centric" sublabel="feed · profile · likes — scoped to one user" color="blue" />
            <FlowArrow label="shard by user_id, hash + consistent hashing" />
          </div>
          <ShardRow>
            <ShardBox label="Shard 1" sub="slice of users" load={50} />
            <ShardBox label="Shard 2" sub="slice of users" load={48} />
            <ShardBox label="… 64 total" sub="room to grow" load={52} />
          </ShardRow>
          <div className="flex flex-col gap-0">
            <FlowArrow label="global trending: background job + cache" />
            <FlowBox label="No scatter on the request path" color="green" />
          </div>
        </>),
      },
      {
        heading: "How — say it in four moves",
        tone: "blue",
        content: (<>
          <P><strong>1. Key from access patterns:</strong> “Queries are scoped to one user, so shard by <code>user_id</code>.”</P>
          <P><strong>2. Distribution:</strong> “Hash-based with consistent hashing — even spread.”</P>
          <P><strong>3. Trade-off, named:</strong> “Global/trending would scatter-gather, so we precompute and cache it.”</P>
          <P><strong>4. Growth:</strong> “Start ~64 shards; add more later, only a fraction of data moves.”</P>
          <CodeBlock>{`key:      user_id (access pattern)
distribute: hash + consistent hash
trade-off: trending → cache/precompute
growth:   64 shards → add, fraction moves`}</CodeBlock>
        </>),
      },
      {
        heading: "Real example — where this sits in the course",
        tone: "orange",
        content: <P>🧭 Endpoints first (<Link href="/system-design/api-design/">API Design</Link>), then tables and access patterns (<Link href="/system-design/data-modeling/">Data Modeling</Link>), indexes for the hot queries (<Link href="/system-design/db-indexing/">Database Indexing</Link>) — and sharding only when one machine’s ceiling is proven. Each layer answers the previous layer’s question.</P>,
      },
      {
        heading: "Why it matters",
        tone: "green",
        content: (<>
          <WhyRow icon="🎤" lead="Reasoning, not fact-listing" detail="each move follows from the previous one." />
          <WhyRow icon="⚖️" lead="Two decisions carry it" detail="key aligned to queries + distribution spreading load." />
          <WhyRow icon="⏳" lead="Timing is the tell" detail="sharding after the bottleneck = senior signal." />
        </>),
      },
      {
        heading: "✗ Not good — the fact dump",
        tone: "red",
        content: <P>❌ Reciting range/hash/directory definitions with no key choice, no trade-off, no growth plan. Knowledge without a decision doesn’t design anything.</P>,
      },
      {
        heading: "✓ Good — the four-move close",
        tone: "green",
        content: (<>
          <P>✅ Key from queries, hash for spread, cache the global stuff, grow by adding shards. And only after the math says one DB isn’t enough. Rehearse all of it in the <Link href="/system-design/sharding/simulator/">Sharding simulator</Link>.</P>
          <TipPill>Shard key from access patterns, hash to spread, precompute the global queries, grow by adding shards.</TipPill>
          <SelfCheck question="What are the two decisions that make or break a sharding design?"
            answer="The shard key (aligned with query patterns, high cardinality, even distribution) and the distribution strategy (spreads load, with a resharding plan). Get either wrong: hot spots and scatter-gather everywhere." />
        </>),
      },
    ],
  },
];
