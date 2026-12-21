/* eslint-disable @typescript-eslint/no-require-imports -- Node test file, same pattern as nav.test.cjs. */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "../../..");
const sections = fs.readFileSync(path.join(__dirname, "sections.tsx"), "utf8");
const shell = fs.readFileSync(
  path.join(root, "src/app/system-design/sharding/shell.tsx"), "utf8");

test("sharding: 12 topics numbered 00-11 with unique ids", () => {
  const numbers = [...sections.matchAll(/number: "(\d\d)"/g)].map((m) => m[1]);
  assert.deepEqual(numbers,
    ["00","01","02","03","04","05","06","07","08","09","10","11"]);
  const ids = [...sections.matchAll(/^    id: "([^"]+)",$/gm)].map((m) => m[1]);
  assert.equal(ids.length, 12);
  assert.equal(new Set(ids).size, 12);
});

test("sharding: every topic has Bad vs Good, a tip, and a self-check", () => {
  assert.equal((sections.match(/✗ Not good/g) || []).length, 12);
  assert.equal((sections.match(/✓ Good/g) || []).length, 12);
  assert.equal((sections.match(/<TipPill>/g) || []).length, 12);
  assert.equal((sections.match(/<SelfCheck /g) || []).length, 12);
});

test("sharding: covers the lesson's load-bearing facts", () => {
  for (const needle of [
    "256 TiB", "partition pruning", "user_id", "is_premium",
    "consistent hashing", "celebrity", "scatter", "64",
    "Two-phase commit", "saga", "Murmur3Partitioner",
    "DynamoDB", "MongoDB", "Vitess", "Citus", "Spanner",
  ]) assert.ok(sections.includes(needle), needle);
});

test("sharding: shell links source + both sibling directions", () => {
  assert.ok(shell.includes(
    "https://www.hellointerview.com/learn/courses/system-design/lesson/thinking-in-scale/sharding"));
  assert.ok(shell.includes('href="/system-design/db-indexing/"'));
  assert.ok(shell.includes('href="/system-design/sharding/simulator/"'));
  const prev = fs.readFileSync(
    path.join(root, "src/app/system-design/db-indexing/shell.tsx"), "utf8");
  assert.ok(prev.includes('href="/system-design/sharding/"'),
    "db-indexing links forward to sharding");
});

test("sharding: topics deep-link into simulator scenarios", () => {
  for (const hash of ["#shard-key", "#routing", "#hot-spot", "#cross-shard", "#resharding", "#saga"]) {
    assert.ok(sections.includes(`/system-design/sharding/simulator/${hash}`), hash);
  }
});
