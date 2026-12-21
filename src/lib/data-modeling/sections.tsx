// Data Modeling study page — original study notes.
// Reference lesson: https://www.hellointerview.com/learn/courses/system-design/lesson/foundations/data-modeling
// Same block pattern as API Design: each card answers ONE question
// (What/How → schema/code → real example → why → Bad → Good → tip → self-check).
// Diagrams are original in-page visuals (boxes/arrows/tables), not copied artwork.

import type { ReactNode } from "react";
import {
  CodeBlock, WhyRow, TipPill, SelfCheck, FlowBox, FlowArrow, FlowFork,
  type ApiDesignSection,
} from "@/lib/api-design/sections";

export type DataModelingSection = ApiDesignSection;

const basePath = process.env.NEXT_PUBLIC_GALLERY_BASE_PATH ?? "";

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

function P({ children }: { children: ReactNode }) {
  return <p className="text-[15px] leading-relaxed mb-2 last:mb-0">{children}</p>;
}
function Muted({ children }: { children: ReactNode }) {
  return <p className="text-[14px] text-[#aaaaaa] leading-relaxed mb-2 last:mb-0">{children}</p>;
}

export const dataModelingSections: DataModelingSection[] = [

  // ── 00 · Where it fits ───────────────────────────────────────
  {
    id: "where-it-fits",
    number: "00",
    title: "Where data modeling fits",
    subtitle: "Entities in requirements, schema in high-level design — “good enough” beats perfect",
    blocks: [
      {
        heading: "What / How — you touch it twice",
        tone: "neutral",
        content: (
          <div className="flex flex-col gap-0">
            <FlowBox label="1 · Requirements: name the core entities" sublabel="User, Post, Comment, Like — nouns from the prompt" color="blue" />
            <FlowArrow label="later, in high-level design" />
            <FlowBox label="2 · Sketch the schema next to the DB box" sublabel="key fields · relationships · index / partition notes" color="green" />
            <FlowArrow label="then move on" />
            <FlowBox label="Scale, consistency, growth questions" sublabel="a sane schema lets these stay easy" color="orange" />
          </div>
        ),
      },
      {
        heading: "Why it matters",
        tone: "green",
        content: (<>
          <WhyRow icon="🎯" lead="The bar is lower than you fear" detail="this is not a data-engineering loop — nobody needs a fully normalized ER diagram." />
          <WhyRow icon="🧱" lead="It sets up everything after" detail="read/write scaling, consistency, and audit questions all lean on this sketch." />
          <WhyRow icon="🕳️" lead="Sloppy here = pain later" detail="a model that fights your main query forces backtracking mid-interview." />
        </>),
      },
      {
        heading: "✗ Not good — gold-plating the schema",
        tone: "red",
        content: (<>
          <P>❌ Spending 15 minutes normalizing every attribute and debating column types before drawing a single box.</P>
          <Muted>The interviewer wanted to see the system. Schema detail beyond keys + relationships + indexes earns nothing.</Muted>
        </>),
      },
      {
        heading: "✓ Good — clear, functional, aligned",
        tone: "green",
        content: (<>
          <P>✅ Name entities early, sketch tables with PK/FK + the indexes your endpoints need, say one sentence tying it to requirements, move on.</P>
          <CodeBlock>{`users:    id (PK), name, email (unique)
posts:    id (PK), user_id (FK, index),
          content, created_at (index)
comments: id (PK), post_id (FK, index),
          user_id (FK), content`}</CodeBlock>
        </>),
      },
      {
        heading: "Interview tip",
        tone: "yellow",
        content: (<>
          <P>Signal the “good enough” bar out loud, then deliver exactly that.</P>
          <TipPill>Here are the core entities; when I draw the database I’ll sketch keys and indexes for the main queries.</TipPill>
          <SelfCheck question="When do entities appear vs when does the schema appear?"
            answer="Entities during requirements (they map ~1:1 to tables/collections). The schema sketch comes in high-level design, beside the database component." />
        </>),
      },
    ],
  },

  // ── 01 · Start with requirements ─────────────────────────────
  {
    id: "start-with-requirements",
    number: "01",
    title: "Start with requirements",
    subtitle: "Volume, access patterns, consistency — access patterns come from your API endpoints",
    blocks: [
      {
        heading: "What — three questions drive every choice",
        tone: "neutral",
        content: (
          <div className="flex flex-col gap-0">
            <FlowBox label="📦 Volume — how much data, how fast does it grow?" sublabel="one machine, or spread across stores?" color="blue" />
            <FlowArrow />
            <FlowBox label="🔎 Access patterns — what queries, how often?" sublabel="the most important factor — drives indexes + denormalization" color="green" />
            <FlowArrow />
            <FlowBox label="🔒 Consistency — what must never be wrong?" sublabel="payments: strong · like counts: eventual is fine" color="orange" />
          </div>
        ),
      },
      {
        heading: "How — read patterns off your endpoints",
        tone: "blue",
        content: (<>
          <Muted>From the sibling <a href={`${basePath}/system-design/api-design/`} style={{ color: "#a78bfa", textDecoration: "underline", display: "inline-flex", alignItems: "center", minHeight: 44 }}>API Design page</a>: every endpoint implies a query. List them before choosing tables.</Muted>
          <CodeBlock>{`GET /users/{id}/posts
  → posts WHERE user_id = ? ORDER BY created_at
GET /feed
  → recent posts by followed users
POST /posts/{id}/likes
  → insert like + bump count (eventual OK)`}</CodeBlock>
        </>),
      },
      {
        heading: "Real example — feed vs checkout",
        tone: "orange",
        content: (<>
          <P>📰 <strong>Feed:</strong> read-heavy, a like showing up seconds late is invisible → denormalize / cache freely.</P>
          <P>🧾 <strong>Checkout:</strong> a double charge or oversold seat is a real-money bug → keep order + payment in one ACID database.</P>
        </>),
      },
      {
        heading: "Why it matters",
        tone: "green",
        content: (<>
          <WhyRow icon="🧭" lead="Reasoning, not memorized patterns" detail="tie each schema choice back to volume / access / consistency and the interviewer hears engineering judgment." />
          <WhyRow icon="🛠️" lead="Everything else is a tool" detail="entities, keys, indexes, normalization, sharding — all just answers to these three questions." />
        </>),
      },
      {
        heading: "✗ Not good — schema first, queries later",
        tone: "red",
        content: (<>
          <P>❌ “I’ll use MongoDB, it scales” before naming a single query the system must answer.</P>
          <Muted>Database choice without access patterns is a guess wearing a logo.</Muted>
        </>),
      },
      {
        heading: "✓ Good — query list first, then shape",
        tone: "green",
        content: (<>
          <P>✅ “The hot query is a user’s recent posts and likes can be eventual, so I’ll index (user_id, created_at) and denormalize like_count onto posts.”</P>
          <TipPill>Access patterns drive the model — let me list the queries each endpoint needs first.</TipPill>
          <SelfCheck question="Which of the three factors matters most, and where does it come from?"
            answer="Access patterns. They fall out of your API endpoints: ask what query each endpoint needs to run." />
        </>),
      },
    ],
  },

  // ── 02 · Relational / SQL ────────────────────────────────────
  {
    id: "relational-sql",
    number: "02",
    title: "Relational (SQL) — the default",
    subtitle: "Postgres unless requirements clearly signal otherwise — tables, FKs, ACID",
    blocks: [
      {
        heading: "Architecture — tables joined by foreign keys",
        tone: "neutral",
        content: (<>
          <MiniTable title="users" cols={["id (PK)", "username", "email"]} rows={[["1", "minh", "minh@…"], ["2", "linh", "linh@…"]]} />
          <div style={{ textAlign: "center", color: "#777", fontSize: 18, lineHeight: 1.2 }}>↑ posts.user_id → users.id</div>
          <MiniTable title="posts" cols={["id (PK)", "user_id (FK)", "content"]} rows={[["10", "1", "hello"], ["11", "1", "again"], ["12", "2", "hi"]]} accent="#ffb74d" />
          <div style={{ textAlign: "center", color: "#777", fontSize: 18, lineHeight: 1.2 }}>↑ likes.post_id → posts.id · likes.user_id → users.id</div>
          <MiniTable title="likes" cols={["user_id (FK)", "post_id (FK)"]} rows={[["2", "10"], ["1", "12"]]} accent="#66bb6a" />
        </>),
      },
      {
        heading: "Schema / code",
        tone: "blue",
        content: (
          <CodeBlock>{`-- feed-ish query: joins make it expressible
SELECT p.* FROM posts p
JOIN follows f ON f.followed_id = p.user_id
WHERE f.follower_id = $1
ORDER BY p.created_at DESC LIMIT 50;
-- ⚠ multi-table joins can bite at scale:
-- cache / denormalize / precompute if hot`}</CodeBlock>
        ),
      },
      {
        heading: "Real example — orders & payments",
        tone: "orange",
        content: <P>🛒 Users, products, orders, payments: clear entities, clear relationships, money that must not double-charge. Textbook relational — ACID transactions are the feature.</P>,
      },
      {
        heading: "Why it matters",
        tone: "green",
        content: (<>
          <WhyRow icon="🔐" lead="Integrity built in" detail="FKs + constraints stop orphaned rows; ACID stops partial charges." />
          <WhyRow icon="📈" lead="“SQL doesn’t scale” is exaggerated" detail="read replicas, connection pooling, caching, then sharding — huge products run on relational foundations." />
          <WhyRow icon="🎭" lead="Exotic picks read as showing off" detail="resist the specialized database unless a requirement names it." />
        </>),
      },
      {
        heading: "✗ Not good — exotic by default",
        tone: "red",
        content: <P>❌ “Social graph, so graph database” / “big data, so Cassandra” with no volume or query evidence.</P>,
      },
      {
        heading: "✓ Good — boring default, named exceptions",
        tone: "green",
        content: (<>
          <P>✅ “Postgres by default; I’ll call out the one place a cache or specialized store earns its keep.”</P>
          <TipPill>I’ll start with Postgres — relational is the default unless a requirement clearly signals a specialized model.</TipPill>
          <SelfCheck question="When does a join stop being a convenience and become a trap?"
            answer="When it’s a hot, multi-table, reporting-style query at scale — then reach for denormalized views, caching, or precomputed results." />
        </>),
      },
    ],
  },

  // ── 03 · Document ────────────────────────────────────────────
  {
    id: "document-databases",
    number: "03",
    title: "Document databases",
    subtitle: "Embed instead of join — only when the schema truly keeps changing",
    blocks: [
      {
        heading: "What — nesting replaces tables",
        tone: "neutral",
        content: (
          <div className="flex flex-col gap-0">
            <FlowFork
              leftLabel="SQL: separate tables"
              leftContent={<FlowBox label="users ⟷ posts (join on read)" color="blue" />}
              rightLabel="Document: embedded"
              rightContent={<FlowBox label="user { posts: [ … ] } (one fetch)" color="green" />}
            />
            <FlowArrow label="trade-off" />
            <FlowBox label="One fetch, no join — but the embedded array grows unbounded" color="orange" />
          </div>
        ),
      },
      {
        heading: "Schema / code",
        tone: "blue",
        content: (
          <CodeBlock>{`// users collection — one document per user
{
  "_id": "u1",
  "username": "minh",
  "posts": [
    { "content": "hello",
      "created_at": "2026-12-20T…" },
    { "content": "again",
      "created_at": "2026-12-20T…" }
  ]
}`}</CodeBlock>
        ),
      },
      {
        heading: "Real example — uneven profiles",
        tone: "orange",
        content: <P>👤 Profiles where one user has a long work history and the next has almost nothing: records with wildly different shapes fit documents naturally. (MongoDB, Firestore, CouchDB.)</P>,
      },
      {
        heading: "Why it matters",
        tone: "green",
        content: (<>
          <WhyRow icon="🧩" lead="When to consider" detail="schema changes often, deeply nested data, or records that barely resemble each other." />
          <WhyRow icon="💸" lead="Modeling impact" detail="denormalize aggressively and embed — storage duplication + document-size limits buy read speed." />
          <WhyRow icon="🎯" lead="Interview reality" detail="scoped requirements rarely evolve mid-interview, which removes the main reason to pick this." />
        </>),
      },
      {
        heading: "✗ Not good — document for a fixed schema",
        tone: "red",
        content: <P>❌ Embedding posts in users when you mostly query “one post by id” across users — cross-user queries and unbounded arrays fight you.</P>,
      },
      {
        heading: "✓ Good — signal-based pick",
        tone: "green",
        content: (<>
          <P>✅ Only reach for it when the interviewer signals rapidly changing structures — and say that’s why.</P>
          <TipPill>Requirements here are fixed, so SQL; a document store would earn its place if the schema kept changing.</TipPill>
          <SelfCheck question="What do you trade away when you embed?"
            answer="Single-copy truth and easy cross-entity queries — you gain one-fetch reads, you pay in duplication, size limits, and awkward cross-user lookups." />
        </>),
      },
    ],
  },

  // ── 04 · Key-value ───────────────────────────────────────────
  {
    id: "key-value-stores",
    number: "04",
    title: "Key-value stores",
    subtitle: "Exact-key lookup at full speed — usually a cache in front of SQL, not instead of it",
    blocks: [
      {
        heading: "Architecture — cache first, DB on miss",
        tone: "neutral",
        content: (
          <div className="flex flex-col gap-0">
            <FlowBox label="Server" color="neutral" />
            <FlowArrow label="1 · check cache by exact key" />
            <FlowBox label="Key-value store (Redis)" sublabel="value = flattened, query-shaped copy" color="blue" />
            <FlowArrow label="2 · miss → read source of truth, then fill cache" />
            <FlowBox label="Database (Postgres)" sublabel="users · posts · comments — normalized truth" color="green" />
          </div>
        ),
      },
      {
        heading: "Schema / code — flat keys, duplicated on purpose",
        tone: "blue",
        content: (
          <CodeBlock>{`GET session:{token}      → user session
GET post:{id}            → post + author name
GET user:{id}:recent     → flattened feed page
-- no joins, no queries — key in, value out
-- same data copied under several keys`}</CodeBlock>
        ),
      },
      {
        heading: "Real example — sessions & flags",
        tone: "orange",
        content: <P>🍪 Session storage, feature flags, hot-post cache: every read already knows the exact key. Perfect fit; a “search posts containing…” query is not.</P>,
      },
      {
        heading: "Why it matters",
        tone: "green",
        content: (<>
          <WhyRow icon="⚡" lead="When to consider" detail="caching, sessions, flags, single-identifier lookups, max-throughput writes without complex queries." />
          <WhyRow icon="🤝" lead="“Over SQL” is the wrong frame" detail="the normal design is both: SQL owns truth, key-value serves hot reads." />
          <WhyRow icon="🧨" lead="Modeling impact" detail="flat + heavily duplicated per access pattern — great reads, painful consistency when data changes." />
        </>),
      },
      {
        heading: "✗ Not good — key-value as the only store",
        tone: "red",
        content: <P>❌ Replacing the database with Redis, then needing “all comments by this user, newest first” — there’s no query engine to ask.</P>,
      },
      {
        heading: "✓ Good — cache in front, truth behind",
        tone: "green",
        content: (<>
          <P>✅ Postgres stays source of truth; Redis holds flattened, read-shaped copies you can throw away and rebuild.</P>
          <TipPill>SQL for truth, a key-value cache in front for hot data — fast reads without giving up durability.</TipPill>
          <SelfCheck question="Why is duplicating data across keys acceptable here but risky in your main schema?"
            answer="Cache copies are disposable and rebuildable from the source of truth; duplicated truth has no referee when copies disagree." />
        </>),
      },
    ],
  },

  // ── 05 · Wide-column ─────────────────────────────────────────
  {
    id: "wide-column-databases",
    number: "05",
    title: "Wide-column databases",
    subtitle: "Partition by key, append by time — built for enormous write volume",
    blocks: [
      {
        heading: "Architecture — one partition per user, time-ordered inside",
        tone: "neutral",
        content: (<>
          <MiniTable title="posts_by_user · partition user_id = 1" cols={["created_at (clustering)", "content"]}
            rows={[["2026-09-03", "“second post”"], ["2026-09-01", "“hello world”"]]} />
          <MiniTable title="posts_by_user · partition user_id = 2" cols={["created_at (clustering)", "content"]}
            rows={[["2026-07-03", "“another post”"]]} accent="#ffb74d" />
          <Muted>Same partition key = stored together: writes append, reads scan one contiguous, time-sorted range. (Bigtable/HBase call the grouping a column family; Cassandra models it as a table per query.)</Muted>
        </>),
      },
      {
        heading: "Schema / code — key design is the schema",
        tone: "blue",
        content: (
          <CodeBlock>{`-- primary key = (partition, clustering)
PRIMARY KEY (user_id, created_at)
-- write: append to the user’s partition
-- read:  scan that partition, newest first
-- new access pattern? new table, copy data`}</CodeBlock>
        ),
      },
      {
        heading: "Real example — telemetry & event logs",
        tone: "orange",
        content: <P>📡 IoT sensors, click events, audit streams: append-only, time-first, aggregated later. That’s the home turf — not a CRUD app with joins.</P>,
      },
      {
        heading: "Why it matters",
        tone: "green",
        content: (<>
          <WhyRow icon="🌊" lead="When to consider" detail="enormous write volume, time-series data, append + aggregate workloads." />
          <WhyRow icon="🗂️" lead="Modeling impact" detail="design around query patterns even harder than SQL; one table per query pattern, data duplicated across them; time is first-class." />
        </>),
      },
      {
        heading: "✗ Not good — wide-column for a normal app",
        tone: "red",
        content: <P>❌ Picking it for users/posts/comments at interview scale — you inherit partition-key rigidity and lose joins and transactions for nothing.</P>,
      },
      {
        heading: "✓ Good — volume earns it",
        tone: "green",
        content: (<>
          <P>✅ Name the write volume first; if it’s truly massive and append-shaped, partition by the main access key.</P>
          <TipPill>At this write volume I’d partition by user_id and cluster by time, so writes append and reads scan one partition.</TipPill>
          <SelfCheck question="Why does (user_id, timestamp) make both writes and “my recent posts” reads cheap?"
            answer="The partition key colocates a user’s rows; the clustering key keeps them time-sorted, so a read is one contiguous scan." />
        </>),
      },
    ],
  },

  // ── 06 · Graph ───────────────────────────────────────────────
  {
    id: "graph-databases",
    number: "06",
    title: "Graph databases",
    subtitle: "Nodes + edges for traversal — almost never the interview answer",
    blocks: [
      {
        heading: "Architecture — relationships as first-class edges",
        tone: "neutral",
        content: (
          <div className="flex flex-col gap-0">
            <FlowFork
              leftLabel="User 1"
              leftContent={<FlowBox label="—Posted→ “hello world”" color="blue" />}
              rightLabel="User 2"
              rightContent={<FlowBox label="—Posted→ “another post”" color="blue" />}
            />
            <FlowArrow label="edges carry the meaning" />
            <FlowBox label="User 1 —Liked→ “another post” · —Posted→ “second post”" color="green" />
          </div>
        ),
      },
      {
        heading: "Schema / code — traversal query",
        tone: "blue",
        content: (
          <CodeBlock>{`// friends-of-friends who liked this post
MATCH (me)-[:FOLLOWS]->(f)-[:FOLLOWS]->(g)
      -[:LIKED]->(p:Post {id: $id})
RETURN g
-- SQL equivalent: a few joins on follows/likes`}</CodeBlock>
        ),
      },
      {
        heading: "Real example — the social graph that isn’t",
        tone: "orange",
        content: <P>🕸️ Social networks and recommendations are the classic pitch — yet the biggest social graphs run core relationship data on SQL-backed stores (MySQL-style, sometimes with a graph layer on top). If that holds at their scale, it holds in your interview.</P>,
      },
      {
        heading: "Why it matters",
        tone: "green",
        content: (<>
          <WhyRow icon="🚫" lead="When to consider" detail="honestly, almost never in interviews — deep multi-hop traversal as the core product is the rare exception." />
          <WhyRow icon="🧰" lead="Cost" detail="a specialized system to operate, for query patterns joins already cover." />
        </>),
      },
      {
        heading: "✗ Not good — graph because “it’s a graph”",
        tone: "red",
        content: <P>❌ “Users follow users, that’s a graph, so graph database” — sophisticated-sounding, unjustified, and a known interview trap.</P>,
      },
      {
        heading: "✓ Good — joins first, graph on evidence",
        tone: "green",
        content: (<>
          <P>✅ Model follows/likes as tables with composite keys; mention graph only if traversal depth becomes the bottleneck.</P>
          <TipPill>Even graph-heavy products keep core relationships in SQL — joins cover our patterns without a specialized store.</TipPill>
          <SelfCheck question="What evidence would actually justify a graph database?"
            answer="Core queries that are deep, variable-length traversals (many hops) dominating the workload — not merely “entities are related.”" />
        </>),
      },
    ],
  },

  // ── 07 · Entities, keys & relationships ──────────────────────
  {
    id: "entities-keys-relationships",
    number: "07",
    title: "Entities, keys & relationships",
    subtitle: "System-generated PKs, FKs with arrows, constraints that guard correctness",
    blocks: [
      {
        heading: "Schema — say PK / FK out loud",
        tone: "blue",
        content: (
          <CodeBlock>{`users:    id (PK), username,
          email (UNIQUE, NOT NULL)
posts:    id (PK),
          user_id (FK → users.id),
          content, created_at
comments: id (PK),
          post_id (FK → posts.id),
          user_id (FK → users.id), content
likes:    user_id (FK), post_id (FK),
          PRIMARY KEY (user_id, post_id)`}</CodeBlock>
        ),
      },
      {
        heading: "What — the three relationship shapes",
        tone: "neutral",
        content: (
          <div className="flex flex-col gap-0">
            <FlowBox label="1 : N — one user, many posts · one post, many comments" sublabel="FK lives on the “many” side" color="blue" />
            <FlowArrow />
            <FlowBox label="N : M — users like many posts, posts liked by many users" sublabel="join table (likes) with two FKs" color="green" />
            <FlowArrow />
            <FlowBox label="1 : 1 — rare; often two tables that should just merge" color="orange" />
          </div>
        ),
      },
      {
        heading: "Real example — Twitter-shaped, not abstract",
        tone: "orange",
        content: <P>🐦 Model the domain in its own nouns — users, tweets, follows — not generic “entities” and “relationships.” The interviewer should hear the product in the schema.</P>,
      },
      {
        heading: "Why it matters",
        tone: "green",
        content: (<>
          <WhyRow icon="🆔" lead="System-generated IDs" detail="user_id / post_id stay stable; email-as-PK breaks the day someone changes email." />
          <WhyRow icon="🛡️" lead="FKs = referential integrity" detail="no post pointing at a deleted user, no comment on a missing post — at a validation cost per write." />
          <WhyRow icon="⚖️" lead="Constraints guard quality" detail="NOT NULL / UNIQUE / CHECK (price > 0) enforce correctness in the DB, with write overhead as the price." />
          <WhyRow icon="🏭" lead="Scale footnote" detail="very large systems sometimes drop FKs for write speed and enforce integrity in app code — naming the trade-off is the point." />
        </>),
      },
      {
        heading: "✗ Not good — business data as identity",
        tone: "red",
        content: <P>❌ <code>email</code> as primary key, copied into posts/comments/likes — one email change becomes a migration across every table.</P>,
      },
      {
        heading: "✓ Good — obvious PK, explained once",
        tone: "green",
        content: (<>
          <P>✅ “post_id is the PK so comments and likes can reference each post” — pick it, justify in one clause, move on. In NoSQL the same relationships are enforced by application logic instead.</P>
          <TipPill>System-generated IDs as primary keys, foreign keys for relationships, unique constraints where the domain demands them.</TipPill>
          <SelfCheck question="Where does the FK go in a 1:N relationship, and what table shape solves N:M?"
            answer="On the many side (posts.user_id). N:M gets a join table holding both FKs, often as a composite primary key." />
        </>),
      },
    ],
  },

  // ── 08 · Indexing ────────────────────────────────────────────
  {
    id: "indexing-access-patterns",
    number: "08",
    title: "Indexing for access patterns",
    subtitle: "One index per hot endpoint — composite (user_id, created_at) for “recent posts”",
    blocks: [
      {
        heading: "Architecture — lookup, not scan",
        tone: "neutral",
        content: (
          <div className="flex flex-col gap-0">
            <FlowBox label="GET /users/{id}/posts" sublabel="endpoint from API Design" color="blue" />
            <FlowArrow label="index on (user_id, created_at)" />
            <FlowBox label="Jump straight to that user’s rows, already time-ordered" sublabel="like a book index — no reading every page" color="green" />
            <FlowArrow label="without it" />
            <FlowBox label="Full table scan: read every post to find a few" color="red" />
          </div>
        ),
      },
      {
        heading: "Schema / code — index per query",
        tone: "blue",
        content: (
          <CodeBlock>{`-- all posts by a user
CREATE INDEX ON posts (user_id);
-- recent posts overall
CREATE INDEX ON posts (created_at);
-- a user’s recent posts (composite — best)
CREATE INDEX ON posts (user_id, created_at);`}</CodeBlock>
        ),
      },
      {
        heading: "Real example — name the endpoint",
        tone: "orange",
        content: <P>🔗 “<code>GET /users/{"{id}"}/posts</code> needs an index on <code>posts.user_id</code>” connects schema to API in one sentence — exactly what interviewers listen for. (Deeper: B-trees, hash indexes — the <a href={`${basePath}/system-design/db-indexing/`} style={{ color: "#a78bfa", textDecoration: "underline", display: "inline-flex", alignItems: "center", minHeight: 44 }}>Database Indexing</a> deep dive.)</P>,
      },
      {
        heading: "Why it matters",
        tone: "green",
        content: (<>
          <WhyRow icon="📚" lead="Call out columns + why" detail="in an interview, naming indexed columns and the query each serves is the whole move." />
          <WhyRow icon="🧮" lead="Composite beats two singles" detail="(user_id, created_at) filters and sorts in one structure for the recent-posts query." />
        </>),
      },
      {
        heading: "✗ Not good — index everything",
        tone: "red",
        content: <P>❌ An index on every column “for performance” — each one taxes every insert/update and storage, most never serve a query.</P>,
      },
      {
        heading: "✓ Good — indexes follow endpoints",
        tone: "green",
        content: (<>
          <P>✅ List hot endpoints, add the index each one needs, skip the rest.</P>
          <TipPill>Each index maps to an endpoint: user_id for profile posts, composite with created_at for recent-first.</TipPill>
          <SelfCheck question="Why is (user_id, created_at) better than separate indexes for “my recent posts”?"
            answer="One structure both narrows to the user and returns rows time-ordered; separate indexes still need merging/sorting." />
        </>),
      },
    ],
  },

  // ── 09 · Normalization vs denormalization ────────────────────
  {
    id: "normalization-denormalization",
    number: "09",
    title: "Normalization vs denormalization",
    subtitle: "One home per fact by default — duplicate only with a named reason, or cache it",
    blocks: [
      {
        heading: "What — same data, two shapes",
        tone: "neutral",
        content: (<>
          <MiniTable title="normalized: users" cols={["id", "username", "email"]} rows={[["1", "minh", "minh@…"], ["2", "linh", "linh@…"]]} />
          <MiniTable title="normalized: posts (user_id only)" cols={["id", "user_id (FK)", "content"]} rows={[["10", "1", "hello"], ["11", "1", "again"]]} accent="#66bb6a" />
          <MiniTable title="denormalized: posts (copies username)" cols={["id", "user_id", "username", "content"]} rows={[["10", "1", "minh", "hello"], ["11", "1", "minh", "again"]]} accent="#e57373" />
          <Muted>Username change: normalized = 1 row. Denormalized = every post ever written; miss one and data disagrees with itself.</Muted>
        </>),
      },
      {
        heading: "How — the cache escape hatch",
        tone: "blue",
        content: (
          <div className="flex flex-col gap-0">
            <FlowBox label="Source of truth: clean + normalized (Postgres)" color="green" />
            <FlowArrow label="precompute joins / aggregates into" />
            <FlowBox label="Cache: denormalized, read-shaped, disposable" color="blue" />
          </div>
        ),
      },
      {
        heading: "Real example — where duplication is right",
        tone: "orange",
        content: (<>
          <P>📊 <strong>Analytics/reporting</strong> over slow-changing data · 🧾 <strong>event logs / audit trails</strong> (a snapshot at a point in time is the point) · 🔍 <strong>search-style read optimization</strong> where speed beats strict consistency.</P>
        </>),
      },
      {
        heading: "Why it matters",
        tone: "green",
        content: (<>
          <WhyRow icon="🏠" lead="One home per fact" detail="normalization prevents update anomalies — change it once, it’s changed everywhere." />
          <WhyRow icon="🧯" lead="Consistency bugs > performance bugs" detail="repeated data creates correctness problems harder than the speed problem you were solving." />
        </>),
      },
      {
        heading: "✗ Not good — denormalize “for scale” up front",
        tone: "red",
        content: <P>❌ Copying username/email into every post on day one, before any measured read problem exists.</P>,
      },
      {
        heading: "✓ Good — normalize first, denormalize on evidence",
        tone: "green",
        content: (<>
          <P>✅ Start clean; denormalize a specific hot path (or cache a denormalized copy) when a query proves it needs it.</P>
          <TipPill>Normalized source of truth; if reads need it, the cache holds the denormalized shape.</TipPill>
          <SelfCheck question="Your feed needs author names on every post, fast. First move?"
            answer="Keep users/posts normalized; serve a precomputed/denormalized copy from cache. Denormalize the table itself only with evidence." />
        </>),
      },
    ],
  },

  // ── 10 · Scaling & sharding ──────────────────────────────────
  {
    id: "scaling-sharding",
    number: "10",
    title: "Scaling & sharding",
    subtitle: "Shard by the primary access pattern — beware the hot shard and cross-shard queries",
    blocks: [
      {
        heading: "Architecture — route by shard key",
        tone: "neutral",
        content: (
          <div className="flex flex-col gap-0">
            <FlowBox label="Server — hash(user_id) picks the shard" color="neutral" />
            <FlowFork
              leftLabel="hash bucket 0"
              leftContent={<FlowBox label="Shard 1 · their posts together" color="green" />}
              rightLabel="hash bucket 1"
              rightContent={<FlowBox label="Shard 2 · their posts together" color="green" />}
            />
            <FlowArrow label="“posts by user” = one shard, no merge" />
            <FlowBox label="Shard 3 · …growth room" color="blue" />
          </div>
        ),
      },
      {
        heading: "Schema / code — key choice is near-permanent",
        tone: "blue",
        content: (
          <CodeBlock>{`shard = hash(user_id) % num_shards
-- ✓ posts-by-user stays on one machine
-- ✗ feed (many followed users) must fan
--   out to many shards and merge results
-- ✗ shard by created_at: ALL of today’s
--   writes land on the newest shard 🔥`}</CodeBlock>
        ),
      },
      {
        heading: "Real example — timeline fan-out",
        tone: "orange",
        content: <P>📰 Sharded by user_id, a timeline of followed users’ posts touches many shards and merges — expensive and complex. That’s the trade you accept (or design around with precomputed feeds) when you pick the key.</P>,
      },
      {
        heading: "Why it matters",
        tone: "green",
        content: (<>
          <WhyRow icon="🔑" lead="Shard by the main access pattern" detail="related data together = single-shard queries for the hot path." />
          <WhyRow icon="🔥" lead="Time-range = hot shard" detail="all current writes hit the latest range — an anti-pattern for write-heavy systems; time partitioning suits archival/analytics instead." />
          <WhyRow icon="🌐" lead="Cross-shard is the tax" detail="fan-out + merge on every such query; choose the key to make your main query avoid it." />
        </>),
      },
      {
        heading: "✗ Not good — shard by date for a write-heavy app",
        tone: "red",
        content: <P>❌ “Recent posts are hot, so shard by month” — this month’s shard melts while old shards idle.</P>,
      },
      {
        heading: "✓ Good — key follows the query",
        tone: "green",
        content: (<>
          <P>✅ “Mostly posts-by-user, so shard by user_id; feed fan-out is the known cost I’ll handle with caching/precompute.” Think hard before choosing — the key is effectively permanent.</P>
          <TipPill>Shard key matches the primary access pattern: user_id, so a user’s posts live together.</TipPill>
          <SelfCheck question="Why is time-range sharding usually wrong for write-heavy systems?"
            answer="Every current write targets the newest time range, so one hot shard takes all load while the rest sit idle." />
        </>),
      },
    ],
  },

  // ── 11 · Whiteboard checklist ────────────────────────────────
  {
    id: "whiteboard-checklist",
    number: "11",
    title: "The whiteboard checklist",
    subtitle: "Six steps beside the DB box — then move on with the design",
    blocks: [
      {
        heading: "How — run the six steps in order",
        tone: "neutral",
        content: (
          <div className="flex flex-col gap-0">
            <FlowBox label="1 · Pick the database type" sublabel="Postgres by default" color="blue" />
            <FlowArrow />
            <FlowBox label="2 · Columns per entity" sublabel="only what the requirements need" color="neutral" />
            <FlowArrow />
            <FlowBox label="3 · Primary + foreign keys" sublabel="relationships with arrows" color="neutral" />
            <FlowArrow />
            <FlowBox label="4 · Indexes" sublabel="one per hot endpoint" color="green" />
            <FlowArrow />
            <FlowBox label="5 · Denormalize?" sublabel="only on evidence — or cache it" color="orange" />
            <FlowArrow />
            <FlowBox label="6 · Shard?" sublabel="only if needed; key = main access pattern" color="orange" />
          </div>
        ),
      },
      {
        heading: "Final whiteboard — what “done” looks like",
        tone: "blue",
        content: (
          <CodeBlock>{`Database (Postgres)
Users:    userId (pk), name,
          email (unique), createdAt
Posts:    postId (pk),
          userId (fk, index), content,
          mediaUrls, createdAt (index)
Comments: commentId (pk),
          postId (fk, index),
          userId (fk, index), content,
          createdAt (index)`}</CodeBlock>
        ),
      },
      {
        heading: "Real example — the 60-second version",
        tone: "orange",
        content: <P>⏱️ Entities named in requirements; at the DB box: “Postgres. Users, posts, comments with these keys. Index posts by (user_id, created_at) for the profile endpoint. No denormalization yet — cache the feed. No sharding at this volume.” Done; back to the system.</P>,
      },
      {
        heading: "Why it matters",
        tone: "green",
        content: (<>
          <WhyRow icon="✅" lead="Reasonable beats exhaustive" detail="the goal is a schema that supports requirements — shown, justified, and left behind." />
          <WhyRow icon="🔗" lead="Sibling loop closes" detail="endpoints (API Design) → queries → tables/indexes (here) → back to scaling the system." />
        </>),
      },
      {
        heading: "✗ Not good — schema as the whole interview",
        tone: "red",
        content: <P>❌ Perfecting column types while the high-level design stays undrawn. Data modeling supports the design; it isn’t the focus.</P>,
      },
      {
        heading: "✓ Good — checklist, then move on",
        tone: "green",
        content: (<>
          <P>✅ Six steps, one sentence of justification each, then continue. Previous lesson: <a href={`${basePath}/system-design/api-design/`} style={{ color: "#a78bfa", textDecoration: "underline", display: "inline-flex", alignItems: "center", minHeight: 44 }}>API Design</a> — endpoints are where your access patterns came from.</P>
          <TipPill>Database type, columns, keys, indexes, denormalization, sharding — that’s the model; now back to the design.</TipPill>
          <SelfCheck question="Recite the six steps without looking."
            answer="1 database type · 2 columns per entity · 3 PK/FK · 4 indexes · 5 denormalize? · 6 shard? (key = main access pattern)." />
        </>),
      },
    ],
  },
];
