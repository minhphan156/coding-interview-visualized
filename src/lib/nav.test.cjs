/* eslint-disable @typescript-eslint/no-require-imports -- Node loads the TypeScript module without a separate runner. */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
require.extensions[".ts"] = (module, filename) => {
  module._compile(
    ts.transpileModule(fs.readFileSync(filename, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    }).outputText,
    filename,
  );
};
const { NAV_GROUPS, NAV_ORDER, activeNavId, breadcrumbsFor, prevNextFor } = require("./nav.ts");

test("nav registry: unique ids and hrefs, every href is a real route", () => {
  assert.equal(new Set(NAV_ORDER.map((i) => i.id)).size, NAV_ORDER.length);
  assert.equal(new Set(NAV_ORDER.map((i) => i.href)).size, NAV_ORDER.length);
  for (const item of NAV_ORDER) {
    const route = item.href === "/" ? "src/app/page.tsx" : `src/app${item.href}/page.tsx`;
    assert.ok(fs.existsSync(path.join(__dirname, "../..", route)), `${item.id} -> ${route}`);
    assert.ok(item.label.trim() && item.blurb.trim(), item.id);
  }
  for (const group of NAV_GROUPS) assert.ok(group.items.length > 0, group.id);
});

test("nav registry: Data Modeling is the sibling right after API Design", () => {
  const ids = NAV_ORDER.map((i) => i.id);
  assert.equal(ids[ids.indexOf("api-design") + 1], "data-modeling");
  assert.equal(prevNextFor("/system-design/api-design/").next.id, "data-modeling");
  assert.equal(prevNextFor("/system-design/data-modeling/").prev.id, "api-design");
  assert.equal(activeNavId("/system-design/data-modeling/"), "data-modeling");
  assert.equal(activeNavId("/system-design/api-design/"), "api-design");
  assert.deepEqual(
    breadcrumbsFor("/system-design/data-modeling/").map((c) => c.label),
    ["Home", "System Design", "Data Modeling"],
  );
});

test("nav registry: Database Indexing is the sibling right after Data Modeling", () => {
  const ids = NAV_ORDER.map((i) => i.id);
  assert.equal(ids[ids.indexOf("data-modeling") + 1], "db-indexing");
  assert.equal(prevNextFor("/system-design/data-modeling/").next.id, "db-indexing");
  assert.equal(prevNextFor("/system-design/db-indexing/").prev.id, "data-modeling");
  assert.equal(prevNextFor("/system-design/db-indexing/").next.id, "db-indexing-simulator");
  assert.equal(activeNavId("/system-design/db-indexing/"), "db-indexing");
  assert.equal(activeNavId("/system-design/db-indexing"), "db-indexing");
  assert.deepEqual(
    breadcrumbsFor("/system-design/db-indexing/").map((c) => c.label),
    ["Home", "System Design", "Database Indexing"],
  );
});

test("nav registry: DB Indexing simulator sits right after Database Indexing", () => {
  const ids = NAV_ORDER.map((i) => i.id);
  assert.equal(ids[ids.indexOf("db-indexing") + 1], "db-indexing-simulator");
  assert.equal(prevNextFor("/system-design/db-indexing/simulator/").prev.id, "db-indexing");
  assert.equal(activeNavId("/system-design/db-indexing/simulator/"), "db-indexing-simulator");
  assert.equal(activeNavId("/system-design/db-indexing/simulator"), "db-indexing-simulator");
  assert.deepEqual(
    breadcrumbsFor("/system-design/db-indexing/simulator/").map((c) => c.label),
    ["Home", "System Design", "Database Indexing", "Simulator"],
  );
  assert.equal(prevNextFor("/system-design/db-indexing/simulator/").next.id, "sharding");
});

test("nav registry: Caching + simulator follow Sharding", () => {
  const ids = NAV_ORDER.map((i) => i.id);
  assert.equal(ids[ids.indexOf("sharding-simulator") + 1], "caching");
  assert.equal(ids[ids.indexOf("caching") + 1], "caching-simulator");
  assert.equal(prevNextFor("/system-design/caching/").prev.id, "sharding-simulator");
  assert.equal(prevNextFor("/system-design/caching/").next.id, "caching-simulator");
  assert.equal(prevNextFor("/system-design/caching/simulator/").prev.id, "caching");
  assert.equal(activeNavId("/system-design/caching/"), "caching");
  assert.equal(activeNavId("/system-design/caching/simulator"), "caching-simulator");
  assert.deepEqual(
    breadcrumbsFor("/system-design/caching/").map((c) => c.label),
    ["Home", "System Design", "Caching"],
  );
  assert.deepEqual(
    breadcrumbsFor("/system-design/caching/simulator/").map((c) => c.label),
    ["Home", "System Design", "Caching", "Simulator"],
  );
});

test("nav registry: Sharding follows the DB Indexing simulator", () => {
  const ids = NAV_ORDER.map((i) => i.id);
  assert.equal(ids[ids.indexOf("db-indexing-simulator") + 1], "sharding");
  assert.equal(prevNextFor("/system-design/db-indexing/simulator/").next.id, "sharding");
  assert.equal(prevNextFor("/system-design/sharding/").prev.id, "db-indexing-simulator");
  assert.equal(prevNextFor("/system-design/sharding/").next.id, "sharding-simulator");
  assert.equal(activeNavId("/system-design/sharding/"), "sharding");
  assert.equal(activeNavId("/system-design/sharding"), "sharding");
  assert.deepEqual(
    breadcrumbsFor("/system-design/sharding/").map((c) => c.label),
    ["Home", "System Design", "Sharding"],
  );
});

test("nav registry: Sharding simulator sits right after Sharding", () => {
  const ids = NAV_ORDER.map((i) => i.id);
  assert.equal(ids[ids.indexOf("sharding") + 1], "sharding-simulator");
  assert.equal(prevNextFor("/system-design/sharding/simulator/").prev.id, "sharding");
  assert.equal(prevNextFor("/system-design/sharding/simulator/").next.id, "caching");
  assert.equal(activeNavId("/system-design/sharding/simulator/"), "sharding-simulator");
  assert.deepEqual(
    breadcrumbsFor("/system-design/sharding/simulator/").map((c) => c.label),
    ["Home", "System Design", "Sharding", "Simulator"],
  );
});
