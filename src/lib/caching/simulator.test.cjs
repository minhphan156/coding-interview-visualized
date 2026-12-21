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
const {
  simulateEviction,
  stampedeOutcome,
  hotKeyOutcome,
  hitRate,
  EVICTION_SEQUENCE,
} = require("./simulator.ts");

test("eviction: same sequence, LRU 3 hits / LFU 4 hits / FIFO 2 hits", () => {
  const lru = simulateEviction("LRU");
  const lfu = simulateEviction("LFU");
  const fifo = simulateEviction("FIFO");
  assert.equal(lru.hits, 3);
  assert.equal(lfu.hits, 4);
  assert.equal(fifo.hits, 2);
  for (const r of [lru, lfu, fifo]) {
    assert.equal(r.steps.length, EVICTION_SEQUENCE.length);
    assert.equal(r.hits + r.misses, EVICTION_SEQUENCE.length);
    assert.ok(r.steps.every((s) => s.cache.length <= 3));
  }
});

test("eviction: victim choice differs by policy at the D access", () => {
  // Sequence A B C A B D … — cache full at D.
  const at = (policy) => simulateEviction(policy).steps[5];
  assert.equal(at("LRU").evicted, "C"); // least recently used
  assert.equal(at("LFU").evicted, "C"); // only key used once
  assert.equal(at("FIFO").evicted, "A"); // oldest inserted, despite hits
});

test("eviction: empty sequence and oversized capacity", () => {
  assert.equal(simulateEviction("LRU", []).hitRate, 0);
  const roomy = simulateEviction("FIFO", ["A", "B", "A"], 10);
  assert.equal(roomy.hits, 1);
  assert.ok(roomy.steps.every((s) => s.evicted === null));
});

test("stampede: 100 concurrent misses = 100 queries, coalesced = 1", () => {
  const raw = stampedeOutcome(100, false);
  assert.equal(raw.dbQueries, 100);
  assert.equal(raw.dbMelted, true);
  const coalesced = stampedeOutcome(100, true);
  assert.equal(coalesced.dbQueries, 1);
  assert.equal(coalesced.waitersServedFromRefill, 99);
  assert.equal(coalesced.dbMelted, false);
  assert.equal(stampedeOutcome(0, true).dbQueries, 0);
});

test("hot key: no fix saturates one shard, fixes spread or absorb", () => {
  const none = hotKeyOutcome("none");
  assert.equal(Math.max(...none.shardCpu), 100);
  assert.equal(none.absorbedBeforeRedis, 0);
  for (const fix of ["in-process", "replicate", "cdn-client", "rate-limit"]) {
    const r = hotKeyOutcome(fix);
    assert.ok(Math.max(...r.shardCpu) < 50, fix);
    assert.ok(r.p99Ms < none.p99Ms, fix);
  }
  assert.ok(hotKeyOutcome("in-process").absorbedBeforeRedis > 0.9);
  assert.equal(hotKeyOutcome("replicate").absorbedBeforeRedis, 0);
});

test("hitRate guards divide-by-zero", () => {
  assert.equal(hitRate(0, 0), 0);
  assert.equal(hitRate(3, 4), 0.75);
});

test("eviction: zero capacity misses everything without crashing", () => {
  const r = simulateEviction("LRU", ["A", "A"], 0);
  assert.equal(r.hits, 0);
  assert.equal(r.misses, 2);
});
