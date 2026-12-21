// Database Indexing study page — original study notes.
// Reference lesson: https://www.hellointerview.com/learn/courses/system-design/lesson/foundations/db-indexing
// Same block pattern as API Design / Data Modeling: each card answers ONE
// question (What/How → schema/code → real example → why → Bad → Good →
// tip → self-check). Visuals are original in-page boxes/tables, not
// copied artwork. Note: the reference lesson’s later sections sit behind
// its paywall; those topics here are written from general database
// knowledge, following the lesson’s published table of contents.

import type { ReactNode } from "react";
import {
  CodeBlock, WhyRow, TipPill, SelfCheck, FlowBox, FlowArrow, FlowFork,
  type ApiDesignSection,
} from "@/lib/api-design/sections";

export type DbIndexingSection = ApiDesignSection;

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

/** Row of key chips, e.g. one B-tree node / page. */
function KeyRow({ label, keys, accent = "#64a0e8", highlight }: {
  label: string; keys: string[]; accent?: string; highlight?: string;
}) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginTop: 6 }}>
      <span style={{ fontFamily: "monospace", fontSize: 12, color: "#aaaaaa", minWidth: 86 }}>{label}</span>
      <span style={{ display: "inline-flex", gap: 4, flexWrap: "wrap", border: `1.5px solid ${accent}`, borderRadius: 8, padding: 4 }}>
        {keys.map((k) => (
          <span key={k} style={{
            fontFamily: "monospace", fontSize: 13, fontWeight: 700, borderRadius: 6, padding: "3px 8px",
            background: k === highlight ? "#2a2000" : "#2a2a2a",
            color: k === highlight ? "#ffd54f" : "#f0f0f0",
            border: k === highlight ? "1px solid #ffd54f" : "1px solid #3a3a3a",
          }}>{k}</span>
        ))}
      </span>
    </div>
  );
}

export const dbIndexingSections: DbIndexingSection[] = [

  // ── 00 · Where it fits ───────────────────────────────────────
  {
    id: "where-indexing-fits",
    number: "00",
    title: "Where indexing fits",
    subtitle: "The lookup shortcut behind every hot query — expected depth grows with seniority",
    blocks: [
      {
        heading: "What — a second structure, built for searching",
        tone: "neutral",
        content: (
          <div className="flex flex-col gap-0">
            <FlowBox label="Table: rows in arrival order (the heap)" sublabel="great for storing, bad for finding one row" color="neutral" />
            <FlowArrow label="add an index on email" />
            <FlowBox label="Index: sorted email → row location" sublabel="a separate structure the DB maintains for you" color="green" />
            <FlowArrow label="query by email" />
            <FlowBox label="Jump straight to the matching row" sublabel="instead of checking millions of rows one by one" color="blue" />
          </div>
        ),
      },
      {
        heading: "Schema / code — the question it answers",
        tone: "blue",
        content: (
          <CodeBlock>{`-- login lookup, millions of users
SELECT * FROM users
WHERE email = 'minh@example.com';
-- no index: scan every row
-- index on email: jump to the match`}</CodeBlock>
        ),
      },
      {
        heading: "Real example — catalogs and profiles",
        tone: "orange",
        content: <P>🛍️ Finding one product in a huge catalog, loading one profile in a social app, fetching one order by id — all feel instant because an index turns “search everything” into “go directly there.”</P>,
      },
      {
        heading: "Why it matters",
        tone: "green",
        content: (<>
          <WhyRow icon="🎯" lead="Which columns, which type" detail="that choice is a named focus in system design interviews, not an afterthought." />
          <WhyRow icon="🪜" lead="Depth scales with level" detail="mid-level: basic strategy. Staff: index types and their trade-offs, fluently." />
          <WhyRow icon="🏭" lead="Infra loops go deeper" detail="product/full-stack loops usually need the basics; storage-heavy loops probe internals." />
        </>),
      },
      {
        heading: "✗ Not good — “the database will handle it”",
        tone: "red",
        content: <P>❌ Drawing a database box, naming tables, and never saying how the hot query finds its rows. At scale that silence reads as a full scan.</P>,
      },
      {
        heading: "✓ Good — index named with the query",
        tone: "green",
        content: (<>
          <P>✅ “Login looks users up by email, so <code>users.email</code> gets a unique index.” One sentence, query + structure together. This page is the deep dive behind topic 08 of <Link href="/system-design/data-modeling/#indexing-access-patterns">Data Modeling</Link>.</P>
          <TipPill>For each hot query I’ll name the index that serves it — starting with a B-tree unless the access pattern says otherwise.</TipPill>
          <SelfCheck question="What is an index, in one sentence?"
            answer="A separate data structure, maintained by the database, that maps column values to row locations so lookups jump instead of scan." />
        </>),
      },
    ],
  },

  // ── 01 · How indexes work ────────────────────────────────────
  {
    id: "how-indexes-work",
    number: "01",
    title: "How indexes work: pages, heap, scans",
    subtitle: "Data lives on disk in pages — an index minimizes pages read",
    blocks: [
      {
        heading: "Architecture — heap file vs indexed jump",
        tone: "neutral",
        content: (
          <FlowFork
            leftLabel="✗ Sequential scan"
            leftContent={<FlowBox label="Read page 1, 2, 3 … N" sublabel="every page loaded into RAM and checked" color="red" />}
            rightLabel="✓ Index lookup"
            rightContent={<FlowBox label="Follow the index to 2–3 pages" sublabel="only pages that can contain the match" color="green" />}
          />
        ),
      },
      {
        heading: "How — the physical picture",
        tone: "blue",
        content: (<>
          <P>Rows sit in a <strong>heap file</strong>: appended in no particular order, like entries in a notebook. Disk is read in fixed-size <strong>pages</strong> (often 8&nbsp;KB), and a page must be in RAM before the CPU can check it.</P>
          <P>Without an index, finding one row can mean loading <em>every</em> page. An index is a structured path that says which few pages to load.</P>
          <CodeBlock>{`heap pages:  [p1][p2][p3] ... [p1,000,000]
seq scan:    read all, check each row
index:       root → branch → leaf → row
             ~3 page reads, done`}</CodeBlock>
        </>),
      },
      {
        heading: "Real example — SSDs help, they don’t erase it",
        tone: "orange",
        content: <P>💾 A common myth: “SSDs are fast, so scans are fine.” Random access is still notably slower than sequential access even on SSDs — the gap is smaller than on spinning disks, not gone. Caching and prefetching soften it; they don’t repeal it.</P>,
      },
      {
        heading: "Why it matters",
        tone: "green",
        content: (<>
          <WhyRow icon="📄" lead="Pages are the currency" detail="query cost ≈ pages touched. Indexes win by touching almost none." />
          <WhyRow icon="🧭" lead="Internals rarely asked directly" detail="but this picture is why every index type below is shaped the way it is." />
        </>),
      },
      {
        heading: "✗ Not good — counting rows, not pages",
        tone: "red",
        content: <P>❌ “It’s only a million rows, scanning is fine.” A million rows is thousands of page reads <em>per query</em> — multiplied by every login, every second.</P>,
      },
      {
        heading: "✓ Good — reason in page reads",
        tone: "green",
        content: (<>
          <P>✅ “That lookup reads ~3 pages through the index instead of scanning the heap.”</P>
          <TipPill>Without an index this is a sequential scan over every page; the index turns it into a handful of page reads.</TipPill>
          <P>⚡ <Link href="/system-design/db-indexing/simulator/#btree-lookup">Try it: seq scan vs B-tree seek, page counter live →</Link></P>
          <SelfCheck question="Why does the heap make unindexed search slow?"
            answer="Rows are stored unordered, so the only way to find a match is to load page after page into memory and check each row until it turns up." />
        </>),
      },
    ],
  },

  // ── 02 · Cost ────────────────────────────────────────────────
  {
    id: "index-cost",
    number: "02",
    title: "The cost: space and slower writes",
    subtitle: "Every index is maintained on every write — sometimes it hurts",
    blocks: [
      {
        heading: "What — reads get faster, writes pay",
        tone: "neutral",
        content: (
          <div className="flex flex-col gap-0">
            <FlowBox label="INSERT one row" color="blue" />
            <FlowArrow label="database updates…" />
            <FlowBox label="the heap + index A + index B + index C" sublabel="one logical write, several physical writes" color="orange" />
            <FlowArrow label="plus" />
            <FlowBox label="Extra disk space per index" sublabel="sometimes approaching the table’s own size" color="red" />
          </div>
        ),
      },
      {
        heading: "Schema / code — count your indexes",
        tone: "blue",
        content: (
          <CodeBlock>{`-- each line below taxes every INSERT/UPDATE
CREATE INDEX ON orders (user_id);
CREATE INDEX ON orders (status);
CREATE INDEX ON orders (created_at);
CREATE INDEX ON orders (total_cents);
-- 4 indexes = 5 structures to maintain`}</CodeBlock>
        ),
      },
      {
        heading: "Real example — the logging table",
        tone: "orange",
        content: <P>🪵 A logs table ingests constantly and is almost never queried by anything but time. Five “just in case” indexes there mostly slow ingestion. Same story for a tiny lookup table with a few hundred rows: scanning it is already trivial, so index upkeep buys nothing.</P>,
      },
      {
        heading: "Why it matters",
        tone: "green",
        content: (<>
          <WhyRow icon="⚖️" lead="It’s a trade, not a free win" detail="read speed now, paid in write speed and storage forever." />
          <WhyRow icon="🧠" lead="Don’t over-fear memory" detail="modern buffer-pool management softens the RAM cost; the real discipline is deleting unused indexes." />
          <WhyRow icon="🔍" lead="Monitor, don’t guess" detail="check which indexes queries actually use; drop the ones nobody touches." />
        </>),
      },
      {
        heading: "✗ Not good — index every column",
        tone: "red",
        content: <P>❌ “Add indexes everywhere, reads might need them.” Writes crawl, storage balloons, and most of those indexes never serve a query.</P>,
      },
      {
        heading: "✓ Good — index the queries you have",
        tone: "green",
        content: (<>
          <P>✅ Index columns that real, frequent queries filter, join, or sort on — and be ready to say what each index costs.</P>
          <TipPill>Indexes speed reads but tax every write and take space, so I’ll add them per hot query, not per column.</TipPill>
          <P>⚡ <Link href="/system-design/db-indexing/simulator/#write-cost">Try it: watch one insert fan out per index →</Link></P>
          <SelfCheck question="Name two cases where an index can hurt more than help."
            answer="Write-heavy/read-rare tables (e.g. logs) and tiny tables where a sequential scan is already cheap." />
        </>),
      },
    ],
  },

  // ── 03 · B-tree structure ────────────────────────────────────
  {
    id: "b-tree-structure",
    number: "03",
    title: "B-trees: the default index",
    subtitle: "Wide, shallow, sorted — one node per disk page",
    blocks: [
      {
        heading: "Architecture — walk down 2–3 pages",
        tone: "neutral",
        content: (<>
          <Muted>Original sketch: find key <strong>67</strong>. Each box is one node = one disk page.</Muted>
          <KeyRow label="root page" keys={["20", "50", "90"]} highlight="50" />
          <div style={{ textAlign: "center", color: "#9a9a9a", fontSize: 18, lineHeight: 1.2 }}>↓ 67 is between 50 and 90 → follow that pointer</div>
          <KeyRow label="leaf page" keys={["55", "67", "71"]} highlight="67" accent="#66bb6a" />
          <Muted>Leaf entries pair each key with a pointer to the actual row in the heap.</Muted>
        </>),
      },
      {
        heading: "How — the rules that keep it shallow",
        tone: "blue",
        content: (<>
          <P>Unlike a binary tree (2 children), a B-tree node holds <strong>hundreds of sorted keys</strong>, sized to fill one page (~8&nbsp;KB). A node with <em>k</em> keys has <em>k+1</em> children; nodes stay between half-full and full; all leaves sit at the same depth. The tree rebalances itself on insert/delete, so depth grows very slowly — millions of rows, still ~3 page reads.</P>
          <CodeBlock>{`node = [k1 | k2 | k3 | ... | k200]
       ↓     ↓     ↓           ↓
     child child child       child
-- keys sorted → binary search in-page
-- fan-out huge → tree stays shallow`}</CodeBlock>
        </>),
      },
      {
        heading: "Real example — id = 350 in Postgres",
        tone: "orange",
        content: <P>🐘 Looking up <code>id = 350</code> reads the root page, maybe one internal page, then the leaf — 2–3 page reads total, whether the table has ten thousand rows or ten million. Depth barely moves as data grows.</P>,
      },
      {
        heading: "Why it matters",
        tone: "green",
        content: (<>
          <WhyRow icon="📐" lead="Shaped like the disk" detail="node = page means one node read = one disk read, no waste." />
          <WhyRow icon="⚖️" lead="Predictable" detail="self-balancing keeps every lookup the same short walk — no degenerate worst case." />
        </>),
      },
      {
        heading: "✗ Not good — picturing a binary tree",
        tone: "red",
        content: <P>❌ “A tree over a million rows is ~20 levels deep.” That’s a binary tree. B-tree fan-out in the hundreds collapses it to ~3 levels — that’s the whole point.</P>,
      },
      {
        heading: "✓ Good — say “wide and shallow”",
        tone: "green",
        content: (<>
          <P>✅ “Each node is one page holding hundreds of sorted keys, so lookups touch 2–3 pages.”</P>
          <TipPill>A B-tree is wide and shallow — hundreds of keys per page-sized node — so any lookup is a few page reads.</TipPill>
          <P>⚡ <Link href="/system-design/db-indexing/simulator/#btree-lookup">Try it: walk root → internal → leaf → heap →</Link></P>
          <SelfCheck question="Why do all leaves sit at the same depth?"
            answer="Self-balancing keeps the tree even, so every key costs the same short walk — no unlucky deep branch." />
        </>),
      },
    ],
  },

  // ── 04 · B-trees in real databases ───────────────────────────
  {
    id: "b-tree-real-world",
    number: "04",
    title: "B-trees in the wild — why they’re the default",
    subtitle: "Postgres, MongoDB, and every range query you own",
    blocks: [
      {
        heading: "What — you already create them",
        tone: "neutral",
        content: (
          <div className="flex flex-col gap-0">
            <FlowBox label="PRIMARY KEY / UNIQUE constraint" sublabel="database builds a B-tree behind it" color="blue" />
            <FlowArrow />
            <FlowBox label="Sorted keys, always" sublabel="equality, ranges, ORDER BY" color="green" />
          </div>
        ),
      },
      {
        heading: "Schema / code — two indexes you didn’t write",
        tone: "blue",
        content: (
          <CodeBlock>{`CREATE TABLE users (
  id    SERIAL PRIMARY KEY,  -- B-tree #1
  email VARCHAR(255) UNIQUE  -- B-tree #2
);
-- MongoDB, same idea:
db.users.createIndex({ email: 1 });`}</CodeBlock>
        ),
      },
      {
        heading: "Real example — where the variants live",
        tone: "orange",
        content: (<>
          <P>🐘 <strong>Postgres:</strong> B-trees for primary keys, unique constraints, and most indexes. 🍃 <strong>MongoDB:</strong> B-tree indexes mapping field values to documents. ⚡ <strong>DynamoDB:</strong> sort-key order inside a partition gives range queries within that partition (its storage internals aren’t publicly documented).</P>
        </>),
      },
      {
        heading: "Why it matters — the default’s résumé",
        tone: "green",
        content: (<>
          <WhyRow icon="↕️" lead="Sorted order" detail="range queries (age &gt; 25) and ORDER BY read a contiguous slice, no extra sort." />
          <WhyRow icon="🎯" lead="Equality too" detail="email = 'x' is the same short walk." />
          <WhyRow icon="🛡️" lead="No performance cliffs" detail="balanced under random inserts and deletes alike." />
        </>),
      },
      {
        heading: "✗ Not good — reaching for exotic first",
        tone: "red",
        content: <P>❌ Proposing a hash or custom structure for an ordinary filter/sort query. You give up ranges and ordering for nothing.</P>,
      },
      {
        heading: "✓ Good — B-tree unless pattern says otherwise",
        tone: "green",
        content: (<>
          <P>✅ Unsure in an interview? B-tree is the safe, defensible answer; deviate only when the access pattern demands it (writes, geo, text — next topics).</P>
          <TipPill>Default to a B-tree — it handles equality, ranges, and sorting, and stays balanced as data grows.</TipPill>
          <SelfCheck question="Which two B-trees exist after creating the users table above?"
            answer="One for the id primary key and one for the unique email constraint — both created automatically." />
        </>),
      },
    ],
  },

  // ── 05 · LSM trees ───────────────────────────────────────────
  {
    id: "lsm-trees",
    number: "05",
    title: "LSM trees: built for write floods",
    subtitle: "Buffer in memory, flush sorted files, merge in the background",
    blocks: [
      {
        heading: "Architecture — memtable → SSTables → compaction",
        tone: "neutral",
        content: (
          <div className="flex flex-col gap-0">
            <FlowBox label="Write → WAL (durability) + memtable (RAM, sorted)" sublabel="no random disk writes — just append + insert in memory" color="blue" />
            <FlowArrow label="memtable fills up" />
            <FlowBox label="Flush → immutable sorted file (SSTable)" sublabel="one sequential write of a whole sorted batch" color="green" />
            <FlowArrow label="background" />
            <FlowBox label="Compaction merges SSTables" sublabel="newer wins; overwritten/deleted values dropped" color="orange" />
          </div>
        ),
      },
      {
        heading: "How — never update in place",
        tone: "blue",
        content: (<>
          <P>A B-tree insert edits a page wherever it lives — random writes scattered over the disk. An LSM tree (log-structured merge tree) only ever <strong>appends</strong>: writes collect in memory, flush as sorted runs, and get merged later. Sequential writes are the fastest thing a disk does, so ingest throughput soars.</P>
          <CodeBlock>{`put(k, v):
  wal.append(k, v)      -- survive crashes
  memtable[k] = v       -- sorted, in RAM
  if memtable full:
    flush -> sstable-N  -- sorted, immutable
-- update/delete = write a newer version
-- (delete = a tombstone marker)`}</CodeBlock>
        </>),
      },
      {
        heading: "Real example — metrics ingestion",
        tone: "orange",
        content: <P>📈 A monitoring system swallowing CPU/memory/error metrics from thousands of servers, millions of points a second: writes dwarf reads, and every point must land now. That’s the LSM home turf — Cassandra, RocksDB/LevelDB, HBase-style stores are built this way.</P>,
      },
      {
        heading: "Why it matters — and the read bill",
        tone: "green",
        content: (<>
          <WhyRow icon="🚀" lead="Write-optimized" detail="sequential flushes beat random page edits at high ingest rates." />
          <WhyRow icon="🐢" lead="Reads check more places" detail="a key may live in the memtable or any of several SSTables — bloom filters + compaction keep this bounded, not free." />
          <WhyRow icon="♻️" lead="Compaction costs" detail="background merging burns disk I/O and CPU and needs spare space; that’s the trade you accept." />
        </>),
      },
      {
        heading: "✗ Not good — LSM for a read-heavy app",
        tone: "red",
        content: <P>❌ Picking a write-optimized store for ordinary CRUD with heavy point reads and range scans. You pay read amplification and compaction for write throughput you never use.</P>,
      },
      {
        heading: "✓ Good — match engine to workload",
        tone: "green",
        content: (<>
          <P>✅ “Ingest is write-dominated, so an LSM-based store; reads are mostly point lookups by key, which bloom filters keep cheap.”</P>
          <TipPill>B-trees update pages in place; LSM trees append and merge later — pick LSM when writes flood in.</TipPill>
          <SelfCheck question="Where does a write go first in an LSM tree, and why two places?"
            answer="The write-ahead log (durability if the process crashes) and the in-memory memtable (sorted, ready to flush as an SSTable)." />
        </>),
      },
    ],
  },

  // ── 06 · Hash indexes ────────────────────────────────────────
  {
    id: "hash-indexes",
    number: "06",
    title: "Hash indexes: equality only",
    subtitle: "Hash the key, land in a bucket — no ranges, no sorting",
    blocks: [
      {
        heading: "Architecture — key → hash → bucket",
        tone: "neutral",
        content: (<>
          <KeyRow label="hash(email)" keys={["→ bucket 7"]} highlight="→ bucket 7" />
          <MiniTable title="buckets" cols={["bucket", "entries (key → row)"]} rows={[
            ["3", "a@x.com → row 41"],
            ["7", "minh@x.com → row 9 · lee@x.com → row 88"],
            ["12", "sam@x.com → row 5"],
          ]} accent="#ffb74d" />
          <Muted>Collisions share a bucket; the exact key is checked inside it.</Muted>
        </>),
      },
      {
        heading: "How — one jump, zero order",
        tone: "blue",
        content: (<>
          <P>Hashing scrambles keys on purpose: neighbors in value land in unrelated buckets. Exact-match lookup is one hash + one bucket read. But “greater than”, “between”, “sorted”, and “starts with” are meaningless — there’s no order to walk.</P>
          <CodeBlock>{`WHERE email = 'minh@x.com'   -- ✓ hash works
WHERE age > 25               -- ✗ no order
ORDER BY created_at          -- ✗ no order
WHERE email LIKE 'min%'      -- ✗ scrambled`}</CodeBlock>
        </>),
      },
      {
        heading: "Real example — key-value stores",
        tone: "orange",
        content: <P>🗝️ In-memory stores and caches live on exact-key gets: session id → session, token → user. Hash tables are the natural engine there. On disk, Postgres offers hash indexes too — but they can’t enforce uniqueness, and a B-tree usually matches equality speed while keeping ranges, so hash rarely wins the argument.</P>,
      },
      {
        heading: "Why it matters",
        tone: "green",
        content: (<>
          <WhyRow icon="⚡" lead="Fastest exact match" detail="no tree walk — hash, bucket, done." />
          <WhyRow icon="🚫" lead="One-trick structure" detail="the moment a query needs a range or a sort, it’s useless." />
        </>),
      },
      {
        heading: "✗ Not good — hash index, range query",
        tone: "red",
        content: <P>❌ Hash-indexing <code>created_at</code>, then asking for “last 7 days, newest first.” The database falls back to scanning and sorting.</P>,
      },
      {
        heading: "✓ Good — hash only for pure equality",
        tone: "green",
        content: (<>
          <P>✅ Reach for hash when the access pattern is <em>only</em> exact-key lookup (cache/session style); otherwise the B-tree’s order is worth more.</P>
          <TipPill>Hash indexes answer equality only — no ranges, no sorting — so they fit key-value lookups, not general queries.</TipPill>
          <SelfCheck question="Why can’t a hash index serve ORDER BY?"
            answer="Hashing deliberately destroys value order; bucket neighbors are unrelated keys, so there’s no sorted sequence to read." />
        </>),
      },
    ],
  },

  // ── 07 · Geospatial ──────────────────────────────────────────
  {
    id: "geospatial-indexes",
    number: "07",
    title: "Geospatial indexes: “near me” queries",
    subtitle: "Geohash cells, quadtrees, R-trees — 2D breaks 1D sorting",
    blocks: [
      {
        heading: "What — location is two-dimensional",
        tone: "neutral",
        content: (<>
          <P>A B-tree sorts one value. “Restaurants within 2&nbsp;km” constrains latitude <em>and</em> longitude together — sorting by latitude alone still leaves a whole band of the planet to scan. Geo indexes group nearby points so a radius query reads only nearby groups.</P>
          <MiniTable title="map cells (original sketch)" cols={["", "west", "center", "east"]} rows={[
            ["north", "cell A", "cell B", "cell C"],
            ["mid", "cell D", "★ you · cell E", "cell F"],
            ["south", "cell G", "cell H", "cell I"],
          ]} accent="#66bb6a" />
          <Muted>Search your cell + neighbors, then exact-distance-filter the candidates.</Muted>
        </>),
      },
      {
        heading: "How — three classic approaches",
        tone: "blue",
        content: (<>
          <P>🧭 <strong>Geohash:</strong> encode (lat, lng) into one string whose shared prefix means “nearby” — turns 2D into a sortable 1D key a B-tree can range-scan. 🌳 <strong>Quadtree:</strong> recursively split the map into 4 quadrants; dense areas split deeper. 📦 <strong>R-tree:</strong> group nearby points/shapes into nested bounding boxes (PostGIS GiST); skip boxes that don’t intersect the search area.</P>
          <CodeBlock>{`-- geohash prefix = neighborhood
geohash(37.338, -121.886) = '9q9k6m...'
-- same '9q9k' prefix -> nearby points
-- query: prefix range scan + distance check`}</CodeBlock>
        </>),
      },
      {
        heading: "Real example — drivers near a rider",
        tone: "orange",
        content: <P>🚕 Ride-hailing and delivery constantly ask “who’s near this point, right now?” Drivers report locations into geo cells; a pickup query reads the rider’s cell and its ring of neighbors instead of every driver in the city.</P>,
      },
      {
        heading: "Why it matters",
        tone: "green",
        content: (<>
          <WhyRow icon="🗺️" lead="Locality is the index" detail="nearby things must be stored/indexed near each other, whatever the encoding." />
          <WhyRow icon="🧱" lead="Edges bite" detail="a point near a cell border needs neighbor cells too — always search the ring, then filter exactly." />
        </>),
      },
      {
        heading: "✗ Not good — B-tree on latitude, hope for the best",
        tone: "red",
        content: <P>❌ <code>WHERE lat BETWEEN … AND lng BETWEEN …</code> with separate single-column indexes: each matches a planet-wide band; intersecting them is the expensive part.</P>,
      },
      {
        heading: "✓ Good — name the geo structure",
        tone: "green",
        content: (<>
          <P>✅ “Nearby search → geohash cells (or PostGIS/R-tree for shapes); query my cell plus neighbors, then filter by true distance.”</P>
          <TipPill>Location is 2D, so I’d use geohash cells or an R-tree — search nearby cells, then exact-filter.</TipPill>
          <SelfCheck question="Why search neighbor cells, not just your own?"
            answer="The closest point may sit just across a cell border; the neighbor ring guarantees you don’t miss it, and the exact distance filter removes false positives." />
        </>),
      },
    ],
  },

  // ── 08 · Inverted indexes ────────────────────────────────────
  {
    id: "inverted-indexes",
    number: "08",
    title: "Inverted indexes: full-text search",
    subtitle: "Word → documents containing it — the search-engine core",
    blocks: [
      {
        heading: "Architecture — flip the mapping",
        tone: "neutral",
        content: (<>
          <MiniTable title="documents (forward)" cols={["doc", "text"]} rows={[
            ["1", "“pho broth recipe”"],
            ["2", "“broth for ramen”"],
            ["3", "“pho near me”"],
          ]} />
          <div style={{ textAlign: "center", color: "#9a9a9a", fontSize: 18, lineHeight: 1.2 }}>↓ invert ↓</div>
          <MiniTable title="inverted index (word → docs)" cols={["word", "doc ids"]} rows={[
            ["pho", "1, 3"],
            ["broth", "1, 2"],
            ["ramen", "2"],
          ]} accent="#66bb6a" />
        </>),
      },
      {
        heading: "How — posting lists do the work",
        tone: "blue",
        content: (<>
          <P>Each term maps to a <strong>posting list</strong> of documents containing it (often with positions/frequency for ranking). “pho broth” = intersect lists <code>[1,3] ∩ [1,2] = [1]</code>. No document is read until it’s already a candidate.</P>
          <CodeBlock>{`search("pho broth"):
  pho   -> [1, 3]
  broth -> [1, 2]
  intersect -> [1]   -- rank, then fetch`}</CodeBlock>
        </>),
      },
      {
        heading: "Real example — search engines & tags",
        tone: "orange",
        content: <P>🔎 Elasticsearch/OpenSearch (Lucene underneath) are inverted indexes at heart. Same shape serves “posts tagged #travel”, array-contains, and JSON-key lookups — Postgres GIN indexes cover those inside the database.</P>,
      },
      {
        heading: "Why it matters",
        tone: "green",
        content: (<>
          <WhyRow icon="📚" lead="Contains ≠ equals" detail="a B-tree finds values that equal/start-with; it can’t find a word buried mid-text." />
          <WhyRow icon="✍️" lead="Updates cost" detail="editing a document rewrites its terms' posting lists — heavy churn on huge docs is the weak spot." />
        </>),
      },
      {
        heading: "✗ Not good — LIKE '%word%' on a big table",
        tone: "red",
        content: <P>❌ Leading-wildcard <code>LIKE</code> can’t use a B-tree prefix, so every search scans every row’s text. Fine for a demo, dead at scale.</P>,
      },
      {
        heading: "✓ Good — inverted index for text/tags",
        tone: "green",
        content: (<>
          <P>✅ “Text search → inverted index (GIN in Postgres, or a search engine when ranking/scale demands it).”</P>
          <TipPill>For “which documents contain this word”, an inverted index maps each term to its document list.</TipPill>
          <SelfCheck question="How does “pho broth” resolve without reading documents?"
            answer="Intersect the two posting lists ([1,3] ∩ [1,2] = [1]); only surviving docs get fetched and ranked." />
        </>),
      },
    ],
  },

  // ── 09 · Composite indexes ───────────────────────────────────
  {
    id: "composite-indexes",
    number: "09",
    title: "Composite indexes: column order matters",
    subtitle: "Leftmost-prefix rule — equality first, range/sort last",
    blocks: [
      {
        heading: "What — sorted by first column, then second",
        tone: "neutral",
        content: (<>
          <Muted>Index on <code>(user_id, created_at)</code> — like a phone book: last name, then first name.</Muted>
          <MiniTable title="index entries in order" cols={["user_id", "created_at"]} rows={[
            ["7", "Jan 3"], ["7", "Jan 9"], ["7", "Feb 1"],
            ["9", "Jan 5"], ["9", "Mar 2"],
          ]} accent="#ffb74d" />
          <Muted>One user’s rows are contiguous <em>and</em> time-ordered.</Muted>
        </>),
      },
      {
        heading: "How — the leftmost-prefix rule",
        tone: "blue",
        content: (
          <CodeBlock>{`-- index (user_id, created_at)
WHERE user_id = 7                 -- ✓ prefix
WHERE user_id = 7
  AND created_at > '2026-01-01'   -- ✓ eq + range
WHERE created_at > '2026-01-01'   -- ✗ no efficient seek
-- rule: equality columns first,
-- range / ORDER BY column last`}</CodeBlock>
        ),
      },
      {
        heading: "Real example — “my recent posts”",
        tone: "orange",
        content: <P>📰 <code>GET /users/{"{id}"}/posts</code> newest-first is exactly <code>(user_id, created_at)</code>: narrow to the user, rows already sorted. This is the index topic 08 of <Link href="/system-design/data-modeling/#indexing-access-patterns">Data Modeling</Link> prescribes — now you know why the order works.</P>,
      },
      {
        heading: "Why it matters",
        tone: "green",
        content: (<>
          <WhyRow icon="🧩" lead="One index, filter + sort" detail="a composite can replace two single-column indexes for the combined query." />
          <WhyRow icon="🔀" lead="Order is the design" detail="(created_at, user_id) serves different queries — swapping columns is a different index." />
        </>),
      },
      {
        heading: "✗ Not good — range column first",
        tone: "red",
        content: <P>❌ <code>(created_at, user_id)</code> for “user 7’s recent posts”: time-first order scatters user 7 across the whole index. And a query on the second column alone gets no efficient seek — at best a full index scan.</P>,
      },
      {
        heading: "✓ Good — equality, then range/sort",
        tone: "green",
        content: (<>
          <P>✅ “Filter columns first, then the range/sort column — <code>(status, created_at)</code> for ‘paid orders, newest first’.”</P>
          <TipPill>Composite indexes follow the leftmost-prefix rule: equality columns first, range or sort column last.</TipPill>
          <P>⚡ <Link href="/system-design/db-indexing/simulator/#composite-prefix">Try it: five filters, one composite index — which seek? →</Link></P>
          <SelfCheck question="Index (city, age): which query can’t use it efficiently — city='SJ', or age > 25 alone?"
            answer="age > 25 alone. Entries are sorted by city first, so ages are only ordered inside each city — no usable prefix for a seek." />
        </>),
      },
    ],
  },

  // ── 10 · Covering indexes ────────────────────────────────────
  {
    id: "covering-indexes",
    number: "10",
    title: "Covering indexes: skip the heap",
    subtitle: "Store the answer in the index — index-only scans",
    blocks: [
      {
        heading: "Architecture — two trips vs one",
        tone: "neutral",
        content: (
          <FlowFork
            leftLabel="Plain index"
            leftContent={<FlowBox label="Index finds row → fetch heap row" sublabel="second lookup per matching row" color="orange" />}
            rightLabel="Covering index"
            rightContent={<FlowBox label="Answer read from the index itself" sublabel="index-only scan (heap skipped when visibility allows)" color="green" />}
          />
        ),
      },
      {
        heading: "Schema / code — INCLUDE the payload",
        tone: "blue",
        content: (
          <CodeBlock>{`-- query: a user’s recent post titles
SELECT created_at, title FROM posts
WHERE user_id = 7
ORDER BY created_at DESC LIMIT 20;

CREATE INDEX ON posts (user_id, created_at)
  INCLUDE (title);
-- every needed column is in the index`}</CodeBlock>
        ),
      },
      {
        heading: "Real example — hot feed read",
        tone: "orange",
        content: <P>⚡ A feed endpoint reading <code>(user_id, created_at, post_id)</code> millions of times a day: covering that exact column set turns each read into a pure index walk — no heap fetches, less I/O, happier cache.</P>,
      },
      {
        heading: "Why it matters",
        tone: "green",
        content: (<>
          <WhyRow icon="✂️" lead="Half the trips" detail="removing the per-row heap fetch is often the single biggest read win left." />
          <WhyRow icon="📦" lead="Bigger index" detail="included columns fatten every entry — cover hot queries, not every query." />
        </>),
      },
      {
        heading: "✗ Not good — covering everything",
        tone: "red",
        content: <P>❌ <code>INCLUDE</code>-ing ten wide columns “just in case”: the index bloats toward a second copy of the table, and writes pay for it (topic 02).</P>,
      },
      {
        heading: "✓ Good — cover the proven hot path",
        tone: "green",
        content: (<>
          <P>✅ Identify the hottest read, include exactly the columns it selects, verify with <code>EXPLAIN</code> that the planner does an index-only scan.</P>
          <TipPill>A covering index stores every column the query needs, so the database answers from the index alone.</TipPill>
          <P>⚡ <Link href="/system-design/db-indexing/simulator/#covering">Try it: INCLUDE (id) and watch heap trips hit zero →</Link></P>
          <SelfCheck question="What makes an index “covering” for a query?"
            answer="It contains every column the query filters, sorts, and selects — so no heap row fetch is needed — in Postgres, once the visibility map marks those pages all-visible (vacuum keeps it current)." />
        </>),
      },
    ],
  },

  // ── 11 · Wrapping up ─────────────────────────────────────────
  {
    id: "wrapping-up",
    number: "11",
    title: "Wrapping up: choosing in an interview",
    subtitle: "One index per hot query — say the pattern, name the structure",
    blocks: [
      {
        heading: "What — the decision table",
        tone: "neutral",
        content: (
          <MiniTable title="access pattern → index" cols={["pattern", "reach for"]} rows={[
            ["equality / range / sort", "B-tree (default)"],
            ["write flood, append-mostly", "LSM-based store"],
            ["exact key only (cache-like)", "hash"],
            ["near this point / area", "geohash · quadtree · R-tree"],
            ["contains word / tag", "inverted (GIN / search)"],
            ["filter + sort together", "composite, eq → range"],
            ["hot read, few columns", "covering (INCLUDE)"],
          ]} accent="#66bb6a" />
        ),
      },
      {
        heading: "How — the 30-second routine",
        tone: "blue",
        content: (
          <CodeBlock>{`1. list hot queries (from endpoints)
2. per query: filter? sort? range?
3. name index: columns + type + why
4. state the cost you accept
   (write tax, space, compaction…)`}</CodeBlock>
        ),
      },
      {
        heading: "Real example — one design, four indexes",
        tone: "orange",
        content: <P>🍜 A restaurant app: <code>users(email)</code> unique B-tree for login, <code>orders(user_id, created_at)</code> composite for history, geo cells for “near me”, inverted index for menu search. Each index answers to a named query — that’s the whole performance story.</P>,
      },
      {
        heading: "Why it matters",
        tone: "green",
        content: (<>
          <WhyRow icon="🎤" lead="It’s a speaking skill" detail="interviewers score the sentence “this query needs this index because…”, not silent schema." />
          <WhyRow icon="🔁" lead="Verify in real life" detail="EXPLAIN / EXPLAIN ANALYZE confirms the planner actually uses the index you designed." />
        </>),
      },
      {
        heading: "✗ Not good — index soup",
        tone: "red",
        content: <P>❌ Listing five index types with no query attached, or indexing every column “for scale.” Unattached structures read as memorized trivia.</P>,
      },
      {
        heading: "✓ Good — pattern first, structure second",
        tone: "green",
        content: (<>
          <P>✅ Walk the hot queries, attach one justified index to each, name the trade-off. Back to <Link href="/system-design/data-modeling/">Data Modeling</Link> to place these indexes in the schema sketch.</P>
          <TipPill>For every important query I’ll name its index and the trade-off — B-tree by default, specialized only when the pattern demands it.</TipPill>
          <P>⚡ <Link href="/system-design/db-indexing/simulator/#index-picker">Try it: match each query to its index type →</Link></P>
          <SelfCheck question="A query filters status='paid' and sorts by created_at. Index?"
            answer="Composite (status, created_at) — equality column first, sort/range column last (leftmost-prefix rule)." />
        </>),
      },
    ],
  },
];
