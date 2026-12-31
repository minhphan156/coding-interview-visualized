/* eslint-disable @typescript-eslint/no-require-imports -- Browser storage adapter is exercised with an isolated in-memory storage shim. */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
require.extensions[".ts"] = (module, filename) => {
  const source = fs.readFileSync(filename, "utf8");
  module._compile(ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
  }).outputText, filename);
};

const { DAILY_NOTES_STORAGE_KEY, LAST_VISIT_STORAGE_KEY } = require("./daily-notes.ts");
const { createBackup, restoreBackup, synchronizeProgressSnapshot } = require("./progress-store.ts");
const values = new Map();
global.window = {
  localStorage: {
    get length() { return values.size; },
    key(index) { return [...values.keys()][index] ?? null; },
    getItem(key) { return values.get(key) ?? null; },
    setItem(key, value) { values.set(key, String(value)); },
    removeItem(key) { values.delete(key); },
  },
  dispatchEvent() { return true; },
};
global.CustomEvent = class CustomEvent { constructor(type) { this.type = type; } };

const note = (id, body, updatedAt) => ({
  id,
  body_md: body,
  created_at: "2025-01-01T00:00:00.000Z",
  updated_at: updatedAt,
  deleted_at: null,
});

function fakeIndexedDb(store) {
  const db = {
    objectStoreNames: { contains: () => true },
    close() {},
    transaction() {
      const transaction = {};
      transaction.objectStore = () => ({
        get(key) {
          const request = {};
          queueMicrotask(() => { request.result = store.get(key); request.onsuccess?.(); });
          return request;
        },
        put(value, key) {
          store.set(key, value);
          queueMicrotask(() => transaction.oncomplete?.());
        },
      });
      return transaction;
    },
  };
  return {
    open() {
      const request = {};
      queueMicrotask(() => { request.result = db; request.onsuccess?.(); });
      return request;
    },
  };
}

test("progress sync re-merges a local edit made while a PUT is in flight", async () => {
  const key = "coding-interview-visualized:problem-sort";
  let local = { [key]: { value: "before", updatedAt: 10 } };
  const result = await synchronizeProgressSnapshot({}, () => local, async () => {
    local = { [key]: { value: "newest local edit", updatedAt: 20 } };
  });
  assert.deepEqual(result.published[key], { value: "before", updatedAt: 10 });
  assert.deepEqual(result.snapshot[key], { value: "newest local edit", updatedAt: 20 });
});

test("progress sync publishes the fresh local value instead of an older loop snapshot", async () => {
  const firstKey = "coding-interview-visualized:problem-sort";
  const secondKey = "coding-interview-visualized:sidebar-collapsed:v1";
  let local = {
    [firstKey]: { value: "number", updatedAt: 10 },
    [secondKey]: { value: false, updatedAt: 10 },
  };
  const sent = {};
  await synchronizeProgressSnapshot({}, () => local, async (key, entry) => {
    sent[key] = entry;
    if (key === firstKey) {
      local = { ...local, [secondKey]: { value: true, updatedAt: 20 } };
    }
  });
  assert.deepEqual(sent[secondKey], { value: true, updatedAt: 20 });
});

test("problem-note progress values that look like JSON remain raw strings", async () => {
  values.clear();
  const key = "coding-interview-visualized:notes:two-sum";
  for (const body of ['{"example":1}', '"quoted"', "[1,2]"]) {
    values.set(key, body);
    const backup = await createBackup();
    assert.equal(backup.entries[key].value, body);
  }
});

test("offline restore merges local browser data before reporting the ledger backend requirement", async () => {
  values.clear();
  const existing = note("88888888-8888-4888-8888-888888888888", "Browser note", "2025-01-02T00:00:00.000Z");
  values.set(DAILY_NOTES_STORAGE_KEY, JSON.stringify([existing]));
  values.set(LAST_VISIT_STORAGE_KEY, JSON.stringify({ last_visit_at: "2025-01-03T00:00:00.000Z" }));
  values.set("coding-interview-visualized:problem-sort", JSON.stringify("number"));
  values.set("coding-interview-visualized:sync-meta:v1", JSON.stringify({ "coding-interview-visualized:problem-sort": 10 }));
  const strideStore = new Map([[
    "plan",
    { data: { first: "2025-01-01", days: { "2025-01-01": { reviewed: 1, logs: { 0: "local" } } }, cards: [{ q: "local card", a: "A", next: "2025-01-02", level: 2 }] } },
  ]]);
  window.indexedDB = fakeIndexedDb(strideStore);

  const backup = await createBackup();
  assert.deepEqual(backup.notes, [existing]);
  assert.equal(backup.lastVisitAt, "2025-01-03T00:00:00.000Z");

  const imported = note("99999999-9999-4999-8999-999999999999", "Restored note", "2025-01-04T00:00:00.000Z");
  const originalFetch = global.fetch;
  global.fetch = async () => { throw new Error("simulated offline backend"); };
  try {
    await assert.rejects(restoreBackup({
      format: "coding-interview-visualized-backup",
      version: 1,
      exportedAt: Date.now(),
      entries: {
        "coding-interview-visualized:problem-sort": { value: "learned", updatedAt: 20 },
        "coding-interview-visualized:notes:two-sum": { value: '{"example":1}', updatedAt: 20 },
      },
      stride: { stride: 1, data: {
        first: "2025-01-01",
        days: { "2025-01-01": { reviewed: 3, logs: { 1: "backup" } }, "2025-01-02": { reviewed: 1 } },
        cards: [{ q: "backup card", a: "B", next: "2025-01-03", level: 1 }],
      } },
      learning: { concepts: [], events: [] },
      notes: [imported],
      lastVisitAt: "2025-01-05T00:00:00.000Z",
    }), /Start the local backend before restoring a backup that includes the learning ledger/);
  } finally {
    global.fetch = originalFetch;
    delete window.indexedDB;
  }

  const restored = JSON.parse(values.get(DAILY_NOTES_STORAGE_KEY));
  assert.deepEqual(restored.map((item) => item.id).sort(), [existing.id, imported.id].sort());
  assert.equal(JSON.parse(values.get(LAST_VISIT_STORAGE_KEY)).last_visit_at, "2025-01-05T00:00:00.000Z");
  assert.deepEqual(JSON.parse(values.get("coding-interview-visualized:problem-sort")), "learned");
  assert.equal(values.get("coding-interview-visualized:notes:two-sum"), '{"example":1}');
  const restoredStride = strideStore.get("plan").data;
  assert.equal(restoredStride.days["2025-01-01"].reviewed, 3);
  assert.deepEqual(restoredStride.days["2025-01-01"].logs, { 1: "backup", 0: "local" });
  assert.ok(restoredStride.days["2025-01-02"]);
  assert.deepEqual(restoredStride.cards.map((card) => card.q).sort(), ["backup card", "local card"]);
});
