/* eslint-disable @typescript-eslint/no-require-imports -- Node loads the TypeScript module without a separate runner. */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
require.extensions[".ts"] = (module, filename) => {
  module._compile(
    ts.transpileModule(fs.readFileSync(filename, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    }).outputText,
    filename,
  );
};
const sim = require("./simulator.ts");

test("db-indexing sim: table/page math is consistent", () => {
  assert.equal(sim.USERS_HEAP_PAGES, 10_000);
  assert.equal(sim.USERS_LEAF_PAGES, 5_000);
  assert.equal(sim.USERS_INTERNAL_PAGES, 25);
  assert.equal(sim.EVENTS_HEAP_PAGES, 12_000);
  assert.equal(sim.EVENTS_PER_CITY * sim.EVENTS_CITIES, sim.EVENTS_ROWS);
});

test("db-indexing sim: seq scan reads every page, B-tree reads depth + heap", () => {
  const off = sim.runLookup("email", false);
  assert.equal(off.totalPages, sim.USERS_HEAP_PAGES);
  assert.equal(off.rowsExamined, sim.USERS_ROWS);
  assert.equal(off.rowsReturned, 1);

  const on = sim.runLookup("email", true);
  assert.equal(on.indexPages, sim.BTREE_DEPTH);
  assert.equal(on.heapTrips, 1);
  assert.equal(on.totalPages, 4);
  assert.ok(on.totalPages < off.totalPages / 1000);
});

test("db-indexing sim: range walk reads linked leaves plus one heap fetch per row", () => {
  const range = sim.runLookup("range", true);
  assert.equal(range.rowsReturned, sim.RANGE_ROWS);
  assert.equal(range.heapTrips, sim.RANGE_ROWS);
  assert.equal(range.indexPages, 2 + Math.ceil(sim.RANGE_ROWS / sim.ENTRIES_PER_LEAF_PAGE));
  assert.equal(range.totalPages, range.indexPages + range.heapTrips);
  assert.ok(range.totalPages < sim.USERS_HEAP_PAGES);
});

test("db-indexing sim: composite leftmost-prefix verdicts and counters", () => {
  const byId = Object.fromEntries(sim.COMPOSITE_QUERIES.map((q) => [q.id, q]));
  assert.equal(byId["city"].verdict, "full-seek");
  assert.equal(byId["city-date"].verdict, "full-seek");
  assert.equal(byId["city-status"].verdict, "partial-seek");
  assert.equal(byId["date"].verdict, "no-seek");
  assert.equal(byId["status"].verdict, "no-seek");

  // City+date is the tightest seek; date-only scans the whole table.
  assert.equal(byId["city-date"].rowsScanned, sim.EVENTS_PER_CITY_DAY);
  assert.equal(byId["date"].rowsScanned, sim.EVENTS_ROWS);
  assert.equal(byId["date"].rowsReturned, sim.EVENTS_CITIES * sim.EVENTS_PER_CITY_DAY);
  assert.equal(byId["date"].totalPages, sim.EVENTS_HEAP_PAGES);

  // Partial seek scans the city block, returns only matching status.
  assert.equal(byId["city-status"].rowsScanned, sim.EVENTS_PER_CITY);
  assert.equal(byId["city-status"].rowsReturned, sim.EVENTS_PER_CITY / sim.EVENTS_STATUSES);

  // A seek must actually beat the sequential scan it replaces.
  for (const id of ["city", "city-date", "city-status"]) {
    assert.ok(byId[id].totalPages < sim.EVENTS_HEAP_PAGES, id);
  }
  for (const q of sim.COMPOSITE_QUERIES) {
    assert.equal(q.totalPages, q.indexPages + q.heapTrips, q.id);
    assert.ok(q.rowsReturned <= q.rowsScanned, q.id);
  }
});

test("db-indexing sim: sample visual marks scattered date matches", () => {
  const dateMatches = sim.COMPOSITE_SAMPLE.filter(
    (row) => sim.compositeSampleMatch("date", row) === "returned",
  );
  // Dec 20 rows appear in LA, NYC and SF blocks — scattered, not contiguous.
  assert.deepEqual(
    [...new Set(dateMatches.map((r) => r.city))].sort(),
    ["LA", "NYC", "SF"],
  );
  const cityDate = sim.COMPOSITE_SAMPLE.filter(
    (row) => sim.compositeSampleMatch("city-date", row) === "returned",
  );
  assert.ok(cityDate.every((r) => r.city === "SF"));
  // city+date seek touches nothing outside its block; seq scans touch
  // no index entries at all (scanned set is empty).
  for (const id of ["city-date", "date", "status"]) {
    const scanned = sim.COMPOSITE_SAMPLE.filter(
      (row) => sim.compositeSampleMatch(id, row) === "scanned",
    );
    assert.equal(scanned.length, 0, id);
  }
  const cityStatusScanned = sim.COMPOSITE_SAMPLE.filter(
    (row) => sim.compositeSampleMatch("city-status", row) === "scanned",
  );
  assert.ok(cityStatusScanned.length > 0 && cityStatusScanned.every((r) => r.city === "SF"));
});

test("db-indexing sim: covering index-only scan has zero heap trips", () => {
  const covering = sim.runCovering({ includeId: true, selectDescription: false });
  assert.equal(covering.plan, "Index-only scan");
  assert.equal(covering.heapTrips, 0);
  assert.equal(covering.totalPages, covering.indexPages);

  const noInclude = sim.runCovering({ includeId: false, selectDescription: false });
  assert.deepEqual(noInclude.missing, ["id"]);
  assert.equal(noInclude.heapTrips, sim.EVENTS_PER_CITY_DAY);

  const withDescription = sim.runCovering({ includeId: true, selectDescription: true });
  assert.deepEqual(withDescription.missing, ["description"]);
  assert.equal(withDescription.heapTrips, sim.EVENTS_PER_CITY_DAY);
  assert.equal(withDescription.totalPages, withDescription.indexPages + withDescription.heapTrips);

  const bothMissing = sim.runCovering({ includeId: false, selectDescription: true });
  assert.deepEqual(bothMissing.missing, ["id", "description"]);
  assert.equal(bothMissing.heapTrips, sim.EVENTS_PER_CITY_DAY);
});

test("db-indexing sim: write cost fans out per index", () => {
  for (const n of sim.INDEX_COUNT_OPTIONS) {
    const r = sim.runWriteCost(n);
    assert.equal(r.writesPerInsert, 1 + n);
    assert.equal(r.bulkWrites, sim.BULK_INSERT_ROWS * (1 + n));
  }
  assert.ok(sim.runWriteCost(6).insertMs > sim.runWriteCost(0).insertMs);
  assert.ok(sim.runWriteCost(6).maxInsertsPerSec < sim.runWriteCost(0).maxInsertsPerSec);
  // Logging demand outruns a single writer once indexes pile up; OLTP never does.
  assert.equal(sim.writeVerdict("logging", 6).keepsUp, false);
  assert.equal(sim.writeVerdict("oltp", 6).keepsUp, true);
  // Boundary: logging with zero indexes exactly meets demand.
  assert.equal(sim.writeVerdict("logging", 0).keepsUp, true);
  assert.equal(sim.writeVerdict("logging", 1).keepsUp, false);
  // LSM appends: one sequential write regardless of index count.
  const lsm = sim.runLsmWriteCost();
  assert.equal(lsm.writesPerInsert, 1);
  assert.ok(lsm.maxInsertsPerSec > sim.WORKLOADS.logging.writesPerSec);
});

test("db-indexing sim: index picker matrix teaches fit", () => {
  assert.equal(sim.runPicker("email", "btree").verdict, "great");
  assert.equal(sim.runPicker("email", "hash").verdict, "great");
  assert.equal(sim.runPicker("range", "btree").verdict, "great");
  assert.equal(sim.runPicker("range", "hash").verdict, "cannot");
  assert.equal(sim.runPicker("nearby", "geo").verdict, "great");
  assert.equal(sim.runPicker("nearby", "btree").verdict, "poor");
  assert.equal(sim.runPicker("text", "inverted").verdict, "great");
  assert.equal(sim.runPicker("text", "btree").verdict, "cannot");
  assert.equal(sim.runPicker("email", "inverted").verdict, "poor");

  const expected = {
    email: { btree: "great", hash: "great", geo: "cannot", inverted: "poor" },
    range: { btree: "great", hash: "cannot", geo: "cannot", inverted: "cannot" },
    nearby: { btree: "poor", hash: "cannot", geo: "great", inverted: "cannot" },
    text: { btree: "cannot", hash: "cannot", geo: "cannot", inverted: "great" },
  };
  for (const [query, byIndex] of Object.entries(expected)) {
    for (const [index, verdict] of Object.entries(byIndex)) {
      assert.equal(sim.runPicker(query, index).verdict, verdict, `${query}+${index}`);
    }
  }
  // Every query has at least one great index; "cannot" means full scan.
  for (const query of Object.keys(sim.PICKER_QUERIES)) {
    const results = Object.keys(sim.PICKER_INDEXES).map((index) =>
      sim.runPicker(query, index),
    );
    assert.ok(results.some((r) => r.verdict === "great"), query);
    for (const r of results) {
      if (r.verdict === "cannot") {
        assert.equal(r.rowsScanned, sim.PICKER_QUERIES[query].tableRows, query);
      }
      assert.ok(r.rowsScanned <= sim.PICKER_QUERIES[query].tableRows, query);
    }
  }
  // 20 days at the range scenario's daily rate.
  assert.equal(sim.runPicker("range", "btree").rowsScanned, 20 * sim.RANGE_ROWS);
});
