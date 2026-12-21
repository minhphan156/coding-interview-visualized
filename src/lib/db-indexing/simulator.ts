// Database Indexing simulator — pure fake-database logic.
//
// Every number the UI shows comes from here so the math can be unit
// tested and stays internally consistent. Deterministic, in-browser,
// no backend. The model is deliberately simple and says so in the UI:
//
//   - Pages are 8 KB. A heap page holds ~100 rows; a B-tree leaf page
//     holds ~200 index entries (key + row pointer, smaller than a row).
//   - users: 1,000,000 rows -> 10,000 heap pages. A B-tree over it has
//     5,000 leaf pages, 25 internal pages, 1 root: depth 3.
//   - events: 1,200,000 rows -> 12,000 heap pages, 400 cities
//     (3,000 events each), ~100 events per city per day, 4 statuses.

export const ROWS_PER_HEAP_PAGE = 100;
export const ENTRIES_PER_LEAF_PAGE = 200;

export const USERS_ROWS = 1_000_000;
export const USERS_HEAP_PAGES = USERS_ROWS / ROWS_PER_HEAP_PAGE; // 10,000
export const USERS_LEAF_PAGES = USERS_ROWS / ENTRIES_PER_LEAF_PAGE; // 5,000
export const USERS_INTERNAL_PAGES = Math.ceil(
  USERS_LEAF_PAGES / ENTRIES_PER_LEAF_PAGE,
); // 25
export const BTREE_DEPTH = 3; // root -> internal -> leaf

export const EVENTS_ROWS = 1_200_000;
export const EVENTS_HEAP_PAGES = EVENTS_ROWS / ROWS_PER_HEAP_PAGE; // 12,000
export const EVENTS_CITIES = 400;
export const EVENTS_PER_CITY = EVENTS_ROWS / EVENTS_CITIES; // 30,000
export const EVENTS_PER_CITY_DAY = 100;
export const EVENTS_STATUSES = 4;

// ------------------------------------------------------------------ 1
// Seq scan vs B-tree lookup / range walk.

export type LookupMode = "email" | "range";

export type LookupResult = {
  plan: string;
  indexPages: number;
  /** Trips to the heap (one per row fetched; may revisit a page). */
  heapTrips: number;
  /** Index pages + heap trips — page touches, not distinct pages. */
  totalPages: number;
  rowsExamined: number;
  rowsReturned: number;
  path: string[];
};

/** Rows matching one day of signups in the range variant. */
export const RANGE_ROWS = 1_400;

export function runLookup(mode: LookupMode, indexOn: boolean): LookupResult {
  if (!indexOn) {
    return {
      plan: "Sequential scan",
      indexPages: 0,
      heapTrips: USERS_HEAP_PAGES,
      totalPages: USERS_HEAP_PAGES,
      rowsExamined: USERS_ROWS,
      rowsReturned: mode === "email" ? 1 : RANGE_ROWS,
      path: [
        `read heap page 1, check its ${ROWS_PER_HEAP_PAGE} rows`,
        "…no shortcut: keep going page by page…",
        `read heap page ${USERS_HEAP_PAGES.toLocaleString()} — done`,
      ],
    };
  }
  if (mode === "email") {
    return {
      plan: "Index scan (B-tree seek)",
      indexPages: BTREE_DEPTH,
      heapTrips: 1,
      totalPages: BTREE_DEPTH + 1,
      rowsExamined: 1,
      rowsReturned: 1,
      path: [
        "root page: pick the child whose key range holds the email",
        "internal page: narrow to one of 25 ranges",
        "leaf page: exact entry → row location",
        "1 heap page: fetch the full row",
      ],
    };
  }
  const leafPages = Math.ceil(RANGE_ROWS / ENTRIES_PER_LEAF_PAGE); // 7
  return {
    plan: "Index range scan (leaf walk)",
    indexPages: BTREE_DEPTH - 1 + leafPages,
    heapTrips: RANGE_ROWS,
    totalPages: BTREE_DEPTH - 1 + leafPages + RANGE_ROWS,
    rowsExamined: RANGE_ROWS,
    rowsReturned: RANGE_ROWS,
    path: [
      "root + internal page: descend to the first day in range",
      `walk ${leafPages} linked leaf pages in sorted order`,
      `${RANGE_ROWS.toLocaleString()} heap fetches — one per matching row`,
      "rows come back already sorted by created_at",
    ],
  };
}

// ------------------------------------------------------------------ 2
// Composite index (city, event_date, status) — leftmost-prefix rule.

export type CompositeQueryId =
  | "city"
  | "city-date"
  | "date"
  | "status"
  | "city-status";

export type CompositeResult = {
  id: CompositeQueryId;
  label: string;
  sql: string;
  verdict: "full-seek" | "partial-seek" | "no-seek";
  plan: string;
  indexPages: number;
  heapTrips: number;
  totalPages: number;
  rowsScanned: number;
  rowsReturned: number;
  why: string;
};

function composite(
  partial: Omit<CompositeResult, "totalPages" | "indexPages" | "heapTrips"> & {
    indexEntriesScanned: number;
    heapFetches: number;
  },
): CompositeResult {
  const indexPages =
    partial.indexEntriesScanned === 0
      ? 0
      : BTREE_DEPTH -
        1 +
        Math.ceil(partial.indexEntriesScanned / ENTRIES_PER_LEAF_PAGE);
  return {
    id: partial.id,
    label: partial.label,
    sql: partial.sql,
    verdict: partial.verdict,
    plan: partial.plan,
    rowsScanned: partial.rowsScanned,
    rowsReturned: partial.rowsReturned,
    why: partial.why,
    indexPages,
    heapTrips: partial.heapFetches,
    totalPages: indexPages + partial.heapFetches,
  };
}

export const COMPOSITE_QUERIES: CompositeResult[] = [
  composite({
    id: "city",
    label: "city only",
    sql: "WHERE city = 'SF'",
    verdict: "full-seek",
    plan: "Index scan — seek on city",
    indexEntriesScanned: EVENTS_PER_CITY,
    heapFetches: EVENTS_PER_CITY,
    rowsScanned: EVENTS_PER_CITY,
    rowsReturned: EVENTS_PER_CITY,
    why: "city is the leftmost column, so all SF entries sit together in one sorted block.",
  }),
  composite({
    id: "city-date",
    label: "city + date",
    sql: "WHERE city = 'SF'\n  AND event_date = '2026-12-20'",
    verdict: "full-seek",
    plan: "Index scan — seek on city + date",
    indexEntriesScanned: EVENTS_PER_CITY_DAY,
    heapFetches: EVENTS_PER_CITY_DAY,
    rowsScanned: EVENTS_PER_CITY_DAY,
    rowsReturned: EVENTS_PER_CITY_DAY,
    why: "Both filters follow the index order: jump straight to SF's block for that one day.",
  }),
  composite({
    id: "date",
    label: "date only",
    sql: "WHERE event_date = '2026-12-20'",
    verdict: "no-seek",
    plan: "Sequential scan — index cannot seek",
    indexEntriesScanned: 0,
    heapFetches: EVENTS_HEAP_PAGES,
    rowsScanned: EVENTS_ROWS,
    rowsReturned: EVENTS_CITIES * EVENTS_PER_CITY_DAY,
    why: "Entries are sorted by city first, so one date is scattered across all 400 city blocks. No single jump exists.",
  }),
  composite({
    id: "status",
    label: "status only",
    sql: "WHERE status = 'live'",
    verdict: "no-seek",
    plan: "Sequential scan — index cannot seek",
    indexEntriesScanned: 0,
    heapFetches: EVENTS_HEAP_PAGES,
    rowsScanned: EVENTS_ROWS,
    rowsReturned: EVENTS_ROWS / EVENTS_STATUSES,
    why: "status is third in the index and only has 4 values — matches are everywhere, so scanning the table wins.",
  }),
  composite({
    id: "city-status",
    label: "city + status",
    sql: "WHERE city = 'SF'\n  AND status = 'live'",
    verdict: "partial-seek",
    plan: "Index scan — seek city, filter status",
    indexEntriesScanned: EVENTS_PER_CITY,
    heapFetches: EVENTS_PER_CITY / EVENTS_STATUSES,
    rowsScanned: EVENTS_PER_CITY,
    rowsReturned: EVENTS_PER_CITY / EVENTS_STATUSES,
    why: "The seek uses city, then status is checked entry by entry inside SF's block — the date column in between blocks a direct status jump.",
  }),
];

/** Sample of the sorted index, for the visual. Sorted city → date → status. */
export type CompositeSampleRow = {
  city: string;
  date: string;
  status: string;
};

export const COMPOSITE_SAMPLE: CompositeSampleRow[] = [
  { city: "LA", date: "2026-12-19", status: "live" },
  { city: "LA", date: "2026-12-20", status: "live" },
  { city: "LA", date: "2026-12-20", status: "sold-out" },
  { city: "LA", date: "2026-12-21", status: "draft" },
  { city: "NYC", date: "2026-12-19", status: "draft" },
  { city: "NYC", date: "2026-12-20", status: "live" },
  { city: "NYC", date: "2026-12-21", status: "live" },
  { city: "SF", date: "2026-12-19", status: "live" },
  { city: "SF", date: "2026-12-20", status: "live" },
  { city: "SF", date: "2026-12-20", status: "sold-out" },
  { city: "SF", date: "2026-12-21", status: "draft" },
];

/** Which sample rows a query touches (seek block) vs returns. */
export function compositeSampleMatch(
  id: CompositeQueryId,
  row: CompositeSampleRow,
): "returned" | "scanned" | "untouched" {
  const returned =
    (id === "city" && row.city === "SF") ||
    (id === "city-date" && row.city === "SF" && row.date === "2026-12-20") ||
    (id === "date" && row.date === "2026-12-20") ||
    (id === "status" && row.status === "live") ||
    (id === "city-status" && row.city === "SF" && row.status === "live");
  if (returned) return "returned";
  // Scanned-but-not-returned only happens inside a seek block the
  // planner actually walks: the whole SF block for city / city+status.
  // city+date seeks straight to its rows; date/status seq-scan the
  // heap and never touch this index at all.
  if (id === "city" || id === "city-status") {
    return row.city === "SF" ? "scanned" : "untouched";
  }
  return "untouched";
}

// ------------------------------------------------------------------ 3
// Covering index vs heap fetches. Same city+date query (100 rows).

export type CoveringResult = {
  plan: string;
  indexPages: number;
  heapTrips: number;
  totalPages: number;
  rowsReturned: number;
  missing: string[];
  why: string;
};

export function runCovering(options: {
  includeId: boolean;
  selectDescription: boolean;
}): CoveringResult {
  const rows = EVENTS_PER_CITY_DAY;
  const indexPages =
    BTREE_DEPTH - 1 + Math.ceil(rows / ENTRIES_PER_LEAF_PAGE); // 3
  const missing: string[] = [];
  if (!options.includeId) missing.push("id");
  if (options.selectDescription) missing.push("description");
  if (missing.length === 0) {
    return {
      plan: "Index-only scan",
      indexPages,
      heapTrips: 0,
      totalPages: indexPages,
      rowsReturned: rows,
      missing,
      why: "Every selected column (id, city, event_date) lives in the index, so the heap is never touched. Real Postgres may still check the visibility map to confirm rows are visible to your transaction — after VACUUM marks pages all-visible that check is an in-memory bitmap lookup; pages not yet vacuumed still cause heap fetches.",
    };
  }
  return {
    plan: "Index scan + heap fetches",
    indexPages,
    heapTrips: rows,
    totalPages: indexPages + rows,
    rowsReturned: rows,
    missing,
    why: `${missing.join(" and ")} ${missing.length > 1 ? "are" : "is"} not in the index, so each of the ${rows} matches makes a separate trip to the heap page holding the full row.`,
  };
}

// ------------------------------------------------------------------ 4
// Indexes tax writes.

export const INDEX_COUNT_OPTIONS = [0, 1, 3, 6] as const;
export const BULK_INSERT_ROWS = 10_000;

/** Toy latency model, stated in the UI: heap append + one random
 *  page update per index. */
export const HEAP_WRITE_MS = 0.2;
export const PER_INDEX_WRITE_MS = 0.15;

export type WriteResult = {
  indexCount: number;
  writesPerInsert: number;
  bulkWrites: number;
  insertMs: number;
  maxInsertsPerSec: number;
};

export function runWriteCost(indexCount: number): WriteResult {
  const writesPerInsert = 1 + indexCount;
  const insertMs = HEAP_WRITE_MS + indexCount * PER_INDEX_WRITE_MS;
  return {
    indexCount,
    writesPerInsert,
    bulkWrites: BULK_INSERT_ROWS * writesPerInsert,
    insertMs: Math.round(insertMs * 100) / 100,
    maxInsertsPerSec: Math.floor(1000 / insertMs),
  };
}

/** LSM insert: append to memtable + WAL; merge cost paid later. */
export const LSM_APPEND_MS = 0.05;

export function runLsmWriteCost(): WriteResult {
  return {
    indexCount: 0,
    writesPerInsert: 1,
    bulkWrites: BULK_INSERT_ROWS,
    insertMs: LSM_APPEND_MS,
    maxInsertsPerSec: Math.floor(1000 / LSM_APPEND_MS),
  };
}

export type WorkloadId = "oltp" | "logging";

export const WORKLOADS: Record<
  WorkloadId,
  { label: string; readsPerSec: number; writesPerSec: number; note: string }
> = {
  oltp: {
    label: "Read-heavy OLTP (app backend)",
    readsPerSec: 5_000,
    writesPerSec: 100,
    note: "Reads dominate: each index serves thousands of lookups per second and is maintained by only 100 writes/s. Indexes pay for themselves many times over.",
  },
  logging: {
    label: "Write-heavy logging (metrics/events)",
    readsPerSec: 50,
    writesPerSec: 5_000,
    note: "Writes dominate: every index is updated 5,000 times a second to serve 50 reads/s. Keep only indexes a real query needs — or use an LSM store that appends instead of updating pages in place.",
  },
};

/** Does one writer thread keep up with the workload at this index count? */
export function writeVerdict(
  workload: WorkloadId,
  indexCount: number,
): { keepsUp: boolean; text: string } {
  const { maxInsertsPerSec } = runWriteCost(indexCount);
  const demand = WORKLOADS[workload].writesPerSec;
  const keepsUp = maxInsertsPerSec >= demand;
  return {
    keepsUp,
    text: keepsUp
      ? `One writer thread sustains ~${maxInsertsPerSec.toLocaleString()} inserts/s ≥ ${demand.toLocaleString()}/s demand.`
      : `One writer thread sustains ~${maxInsertsPerSec.toLocaleString()} inserts/s < ${demand.toLocaleString()}/s demand — you now need parallel writers, batching, fewer indexes, or an LSM store.`,
  };
}

// ------------------------------------------------------------------ 5
// Right index for the query.

export type PickerQueryId = "email" | "range" | "nearby" | "text";
export type PickerIndexId = "btree" | "hash" | "geo" | "inverted";
export type PickerVerdict = "great" | "poor" | "cannot";

export const PICKER_QUERIES: Record<
  PickerQueryId,
  { label: string; sql: string; table: string; tableRows: number }
> = {
  email: {
    label: "Exact email lookup",
    sql: "WHERE email = 'minh@example.com'",
    table: "users",
    tableRows: USERS_ROWS,
  },
  range: {
    label: "Date range",
    sql: "WHERE created_at\n  BETWEEN '2026-12-01'\n      AND '2026-12-20'",
    table: "users",
    tableRows: USERS_ROWS,
  },
  nearby: {
    label: "Nearby restaurants",
    sql: "WHERE distance(lat, lng,\n  37.33, -121.88) < 2 km",
    table: "restaurants",
    tableRows: 200_000,
  },
  text: {
    label: "Full-text search “pho ga”",
    sql: "WHERE body LIKE '%pho%'\n  AND body LIKE '%ga%'",
    table: "docs",
    tableRows: 500_000,
  },
};

export const PICKER_INDEXES: Record<PickerIndexId, { label: string }> = {
  btree: { label: "B-tree" },
  hash: { label: "Hash" },
  geo: { label: "Geospatial (geohash)" },
  inverted: { label: "Inverted (full-text)" },
};

export type PickerResult = {
  verdict: PickerVerdict;
  rowsScanned: number;
  plan: string;
  why: string;
};

const PICKER_MATRIX: Record<PickerQueryId, Record<PickerIndexId, PickerResult>> =
  {
    email: {
      btree: {
        verdict: "great",
        rowsScanned: 1,
        plan: "B-tree seek: root → internal → leaf",
        why: "Equality is the B-tree's home turf — and it also keeps email sorted for ranges if you ever need them.",
      },
      hash: {
        verdict: "great",
        rowsScanned: 1,
        plan: "Hash the email → one bucket",
        why: "Pure equality is exactly what a hash index does. It just can't do anything else — no ranges, no sorting, and Postgres hash indexes can't enforce uniqueness, so B-tree usually wins anyway.",
      },
      geo: {
        verdict: "cannot",
        rowsScanned: USERS_ROWS,
        plan: "No usable index → sequential scan",
        why: "Geohash cells organize locations, not email strings. The planner ignores it and scans.",
      },
      inverted: {
        verdict: "poor",
        rowsScanned: 50,
        plan: "Keyword term lookup in a search index",
        why: "A keyword inverted index (Elasticsearch-style) can exact-match a term — but that's a search engine doing a key-value job, with no uniqueness guarantee. In Postgres, B-tree/hash is the right tool.",
      },
    },
    range: {
      btree: {
        verdict: "great",
        rowsScanned: 28_000,
        plan: "Seek to Dec 1, walk leaves to Dec 20",
        why: "Sorted order makes a range one contiguous leaf walk — the reason B-trees are the default.",
      },
      hash: {
        verdict: "cannot",
        rowsScanned: USERS_ROWS,
        plan: "No usable index → sequential scan",
        why: "Hashing scrambles order on purpose: Dec 1 and Dec 2 land in unrelated buckets, so “between” has no shortcut.",
      },
      geo: {
        verdict: "cannot",
        rowsScanned: USERS_ROWS,
        plan: "No usable index → sequential scan",
        why: "Spatial cells say nothing about dates.",
      },
      inverted: {
        verdict: "cannot",
        rowsScanned: USERS_ROWS,
        plan: "No usable index → sequential scan",
        why: "Word → document lists can't answer a date range.",
      },
    },
    nearby: {
      btree: {
        verdict: "poor",
        rowsScanned: 40_000,
        plan: "B-tree on latitude only, then filter",
        why: "A 1-D index can bound latitude, but that strip wraps the whole planet — 40,000 candidates to distance-check for ~300 true matches. Location is 2-D; sorting breaks.",
      },
      hash: {
        verdict: "cannot",
        rowsScanned: 200_000,
        plan: "No usable index → sequential scan",
        why: "Nearby points hash to unrelated buckets. Equality-only structure, proximity question.",
      },
      geo: {
        verdict: "great",
        rowsScanned: 300,
        plan: "Geohash cells around the point → exact filter",
        why: "Nearby places share a cell prefix, so the index returns a few hundred candidates and exact distance finishes the job.",
      },
      inverted: {
        verdict: "cannot",
        rowsScanned: 200_000,
        plan: "No usable index → sequential scan",
        why: "Word lists don't know where anything is.",
      },
    },
    text: {
      btree: {
        verdict: "cannot",
        rowsScanned: 500_000,
        plan: "No usable index → sequential scan",
        why: "A B-tree only helps with a known prefix of the whole column ('pho%' at the very start). Words buried mid-document have no sorted block to jump to.",
      },
      hash: {
        verdict: "cannot",
        rowsScanned: 500_000,
        plan: "No usable index → sequential scan",
        why: "Hashing whole documents can't find words inside them.",
      },
      geo: {
        verdict: "cannot",
        rowsScanned: 500_000,
        plan: "No usable index → sequential scan",
        why: "Spatial cells don't index words.",
      },
      inverted: {
        verdict: "great",
        rowsScanned: 120,
        plan: "Posting lists: pho ∩ ga → 120 docs",
        why: "Each word maps to the documents containing it; intersecting two short lists answers the search without reading the corpus.",
      },
    },
  };

export function runPicker(
  query: PickerQueryId,
  index: PickerIndexId,
): PickerResult {
  return PICKER_MATRIX[query][index];
}
