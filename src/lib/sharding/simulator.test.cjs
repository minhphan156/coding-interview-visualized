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
  hash32, distributeUsers, routeQuery, hotSpotLoads,
  crossShardQuery, moduloMovedKeys, consistentHashMovedKeys, runTransfer,
} = require("./simulator.ts");

test("hash32 is deterministic", () => {
  assert.equal(hash32("user:42"), hash32("user:42"));
  assert.notEqual(hash32("user:42"), hash32("user:43"));
});

test("shard key: skew for bad keys, even for user_id, totals conserved", () => {
  for (const key of ["is_premium", "created_at", "country", "user_id"]) {
    const counts = distributeUsers(key, 1000, 4);
    assert.equal(counts.reduce((a, b) => a + b, 0), 1000, key);
  }
  assert.deepEqual(distributeUsers("is_premium", 1000, 4), [900, 100, 0, 0]);
  assert.deepEqual(distributeUsers("created_at", 1000, 4), [0, 0, 0, 1000]);
  assert.equal(distributeUsers("country", 1000, 4)[0], 900);
  const even = distributeUsers("user_id", 1000, 4);
  for (const c of even) assert.ok(c > 180 && c < 320, `even-ish: ${even}`);
});

test("routing: point=1 shard, range scan depends on strategy, directory can fail", () => {
  for (const s of ["range", "hash", "directory"]) {
    assert.equal(routeQuery(s, "point").shardsTouched, 1, s);
  }
  assert.equal(routeQuery("range", "range").shardsTouched, 1);
  assert.equal(routeQuery("hash", "range").shardsTouched, 4);
  assert.equal(routeQuery("directory", "range").shardsTouched, 4);
  assert.equal(routeQuery("directory", "point").lookupSteps, 1);
  assert.equal(routeQuery("directory", "range").lookupSteps, 101);
  assert.equal(routeQuery("hash", "point").lookupSteps, 0);
  const down = routeQuery("directory", "point", 4, true);
  assert.equal(down.shardsTouched, 0);
  assert.ok(down.error);
  // Directory-down must not break other strategies.
  assert.equal(routeQuery("hash", "point", 4, true).shardsTouched, 1);
});

test("hot spot: celebrity overloads one shard; both fixes rebalance", () => {
  assert.deepEqual(hotSpotLoads("normal"), [100, 100, 100, 100]);
  const hot = hotSpotLoads("celebrity");
  assert.equal(hot[1], 100100);
  assert.ok(hot[1] > 1000 * 100, "celebrity shard is 1000x a normal user");
  const isolated = hotSpotLoads("isolated");
  assert.equal(isolated.length, 5);
  assert.deepEqual(isolated.slice(0, 4), [100, 100, 100, 100]);
  assert.equal(isolated[4], 100000);
  const compound = hotSpotLoads("compound");
  assert.deepEqual(compound, [25100, 25100, 25100, 25100]);
  // Total traffic conserved across fixes.
  const total = (a) => a.reduce((x, y) => x + y, 0);
  assert.equal(total(hot), total(isolated));
  assert.equal(total(hot), total(compound));
});

test("cross-shard: profile 1 shard, top-10 scatters 64, cache touches 0", () => {
  assert.equal(crossShardQuery("profile", false).shardsTouched, 1);
  const scatter = crossShardQuery("top10", false);
  assert.equal(scatter.shardsTouched, 64);
  assert.equal(scatter.networkCalls, 64);
  assert.equal(scatter.candidateRows, 640);
  const cached = crossShardQuery("top10", true);
  assert.equal(cached.shardsTouched, 0);
  assert.equal(cached.source, "cache");
  assert.ok(cached.latencyMs < scatter.latencyMs);
});

test("resharding: modulo moves almost everything, consistent hashing a fraction", () => {
  const modulo = moduloMovedKeys(10000, 4, 5);
  const consistent = consistentHashMovedKeys(10000, 4, 5);
  assert.ok(modulo > 7000, `modulo moved ${modulo}/10000`);
  assert.ok(consistent > 500 && consistent < 3500, `consistent moved ${consistent}/10000`);
  assert.ok(consistent < modulo / 2);
});

test("saga: balances correct and money conserved in every path", () => {
  const ok = runTransfer({ sameShard: false });
  assert.deepEqual([ok.balanceA, ok.balanceB], [70, 80]);
  assert.equal(ok.compensated, false);

  const failed = runTransfer({ sameShard: false, failStep2: true });
  assert.deepEqual([failed.balanceA, failed.balanceB], [100, 50]);
  assert.equal(failed.compensated, true);
  assert.ok(failed.steps.some((s) => /refund/i.test(s)));

  const local = runTransfer({ sameShard: true });
  assert.deepEqual([local.balanceA, local.balanceB], [70, 80]);

  const rolledBack = runTransfer({ sameShard: true, failStep2: true });
  assert.deepEqual([rolledBack.balanceA, rolledBack.balanceB], [100, 50]);
  assert.ok(rolledBack.steps.some((s) => /ROLLBACK/.test(s)));

  for (const r of [ok, failed, local, rolledBack]) {
    assert.equal(r.balanceA + r.balanceB, 150, "money conserved");
  }
});
