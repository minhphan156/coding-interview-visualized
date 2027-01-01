/* eslint-disable @typescript-eslint/no-require-imports -- Route handlers are exercised directly with Web Requests. */
const { test, beforeEach, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const ts = require("typescript");
require.extensions[".ts"] = (module, filename) => {
  const source = fs.readFileSync(filename, "utf8");
  module._compile(ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
  }).outputText, filename);
};

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "civ-api-test-"));
process.env.CIV_DB_PATH = path.join(tempDir, "test-progress.db");
const { closeDatabase } = require("./db.ts");
const healthRoute = require("../app/api/health/route.ts");
const progressRoute = require("../app/api/progress/route.ts");
const progressKeyRoute = require("../app/api/progress/[key]/route.ts");
const exportRoute = require("../app/api/export/route.ts");
const learningRestoreRoute = require("../app/api/learning/restore/route.ts");
const notesRoute = require("../app/api/notes/route.ts");
const noteRoute = require("../app/api/notes/[id]/route.ts");
const visitRoute = require("../app/api/notes/visit/route.ts");
const notesRestoreRoute = require("../app/api/notes/restore/route.ts");

const request = (url, method = "GET", body, headers = {}) => new Request(`http://127.0.0.1${url}`, {
  method,
  headers: { ...headers },
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});
const writeHeaders = { "Content-Type": "application/json", "X-CIV-Client": "1" };

beforeEach(() => {
  closeDatabase();
  for (const suffix of ["", "-wal", "-shm"]) {
    try { fs.unlinkSync(`${process.env.CIV_DB_PATH}${suffix}`); } catch { /* no prior test DB */ }
  }
});
after(() => {
  closeDatabase();
  fs.rmSync(tempDir, { recursive: true, force: true });
});

test("health opens an isolated SQLite database and returns the schema version", async () => {
  const response = healthRoute.GET(request("/api/health"));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true, schemaVersion: 5});
});

test("PUT then GET round-trips a progress entry", async () => {
  const key = "coding-interview-visualized:done";
  const put = await progressKeyRoute.PUT(request(`/api/progress/${key}`, "PUT", { value: { twoSum: 123 }, updatedAt: 456 }, writeHeaders), { params: Promise.resolve({ key }) });
  assert.equal(put.status, 200);
  assert.deepEqual(await put.json(), { key, value: { twoSum: 123 }, updatedAt: 456 });
  const get = progressRoute.GET(request("/api/progress"));
  assert.deepEqual(await get.json(), { [key]: { value: { twoSum: 123 }, updatedAt: 456 } });
});

test("an older progress PUT cannot overwrite a newer stored value", async () => {
  const key = "coding-interview-visualized:problem-sort";
  const newest = await progressKeyRoute.PUT(
    request(`/api/progress/${key}`, "PUT", { value: "newest", updatedAt: 50 }, writeHeaders),
    { params: Promise.resolve({ key }) },
  );
  assert.deepEqual(await newest.json(), { key, value: "newest", updatedAt: 50 });

  const stale = await progressKeyRoute.PUT(
    request(`/api/progress/${key}`, "PUT", { value: "oldest", updatedAt: 10 }, writeHeaders),
    { params: Promise.resolve({ key }) },
  );
  assert.deepEqual(await stale.json(), { key, value: "newest", updatedAt: 50 });
  const get = progressRoute.GET(request("/api/progress"));
  assert.deepEqual((await get.json())[key], { value: "newest", updatedAt: 50 });
});

test("writes reject a missing client header, a bad key, and an invalid body", async () => {
  const key = "coding-interview-visualized:done";
  const missingHeader = await progressKeyRoute.PUT(request(`/api/progress/${key}`, "PUT", { value: {} }), { params: Promise.resolve({ key }) });
  assert.equal(missingHeader.status, 403);
  assert.equal((await missingHeader.json()).error.code, "CLIENT_HEADER_REQUIRED");

  const badKey = "../../outside";
  const rejectedKey = await progressKeyRoute.PUT(request("/api/progress/bad", "PUT", { value: {} }, writeHeaders), { params: Promise.resolve({ key: badKey }) });
  assert.equal(rejectedKey.status, 400);
  assert.equal((await rejectedKey.json()).error.code, "INVALID_KEY");

  const badBody = await progressKeyRoute.PUT(request(`/api/progress/${key}`, "PUT", { updatedAt: "yesterday" }, writeHeaders), { params: Promise.resolve({ key }) });
  assert.equal(badBody.status, 400);
  assert.equal((await badBody.json()).error.code, "VALIDATION_ERROR");
});

test("rejects payloads over 1 MB", async () => {
  const key = "coding-interview-visualized:done";
  const response = await progressKeyRoute.PUT(new Request(`http://127.0.0.1/api/progress/${key}`, {
    method: "PUT", headers: writeHeaders, body: JSON.stringify({ value: "x".repeat(1_050_000) }),
  }), { params: Promise.resolve({ key }) });
  assert.equal(response.status, 413);
  assert.equal((await response.json()).error.code, "PAYLOAD_TOO_LARGE");
});

test("CORS preflight accepts local dev origins and rejects other sites", async () => {
  const allowed = await progressKeyRoute.OPTIONS(new Request("http://127.0.0.1/api/progress/test", {
    method: "OPTIONS",
    headers: {
      Origin: "http://localhost:4320",
      "Access-Control-Request-Method": "PUT",
      "Access-Control-Request-Headers": "content-type,x-civ-client",
      "Access-Control-Request-Private-Network": "true",
    },
  }));
  assert.equal(allowed.status, 204);
  assert.equal(allowed.headers.get("Access-Control-Allow-Origin"), "http://localhost:4320");
  assert.equal(allowed.headers.get("Access-Control-Allow-Private-Network"), "true");
  assert.match(allowed.headers.get("Access-Control-Allow-Headers"), /X-CIV-Client/i);
  assert.match(allowed.headers.get("Access-Control-Allow-Methods"), /DELETE/);

  const blocked = await progressKeyRoute.OPTIONS(new Request("http://127.0.0.1/api/progress/test", {
    method: "OPTIONS",
    headers: { Origin: "https://attacker.example", "Access-Control-Request-Private-Network": "true" },
  }));
  assert.equal(blocked.status, 403);
  assert.equal(blocked.headers.get("Access-Control-Allow-Private-Network"), null);
  assert.equal((await blocked.json()).error.code, "ORIGIN_NOT_ALLOWED");
});

test("health and progress routes handle Private Network Access preflights from local origins", async () => {
  for (const origin of ["http://localhost:4320", "http://127.0.0.1:4320"]) {
    const headers = {
      Origin: origin,
      "Access-Control-Request-Method": "GET",
      "Access-Control-Request-Private-Network": "true",
    };
    const health = healthRoute.OPTIONS(new Request("http://127.0.0.1/api/health", { method: "OPTIONS", headers }));
    const progress = progressRoute.OPTIONS(new Request("http://127.0.0.1/api/progress", { method: "OPTIONS", headers }));

    for (const response of [health, progress]) {
      assert.equal(response.status, 204);
      assert.equal(response.headers.get("Access-Control-Allow-Origin"), origin);
      assert.equal(response.headers.get("Access-Control-Allow-Private-Network"), "true");
    }
  }

  const rejected = healthRoute.OPTIONS(new Request("http://127.0.0.1/api/health", {
    method: "OPTIONS",
    headers: {
      Origin: "https://attacker.example",
      "Access-Control-Request-Method": "GET",
      "Access-Control-Request-Private-Network": "true",
    },
  }));
  assert.equal(rejected.status, 403);
  assert.equal(rejected.headers.get("Access-Control-Allow-Private-Network"), null);
});

test("GET rejects a disallowed Origin", async () => {
  const response = healthRoute.GET(new Request("http://127.0.0.1/api/health", { headers: { Origin: "https://attacker.example" } }));
  assert.equal(response.status, 403);
  assert.equal((await response.json()).error.code, "ORIGIN_NOT_ALLOWED");
});

test("export includes timestamp, entries, and learning-ledger shape", async () => {
  const key = "coding-interview-visualized:problem-sort";
  await progressKeyRoute.PUT(request(`/api/progress/${key}`, "PUT", { value: "number", updatedAt: 9 }, writeHeaders), { params: Promise.resolve({ key }) });
  await notesRoute.POST(request("/api/notes", "POST", { id: "44444444-4444-4444-8444-444444444444", body_md: "Exported learning note" }, writeHeaders));
  await visitRoute.POST(request("/api/notes/visit", "POST", {}, writeHeaders));
  const response = exportRoute.GET(request("/api/export"));
  const payload = await response.json();
  assert.equal(response.status, 200);
  assert.equal(payload.schemaVersion, 5);
  assert.equal(typeof payload.exportedAt, "number");
  assert.deepEqual(payload.entries[key], { value: "number", updatedAt: 9 });
  assert.deepEqual(payload.learning.counts, { not_learned: 0, seen: 0, shaky: 0, solid: 0 });
  assert.equal(payload.notes.length, 1);
  assert.equal(payload.notes[0].body_md, "Exported learning note");
  assert.equal(typeof payload.lastVisitAt, "string");
  assert.equal(payload.learning.events.length, 1);
  assert.equal(payload.learning.events[0].conceptId, null);
  assert.equal(Object.hasOwn(payload, "exam"), false);
});

test("notes create, list, edit, and delete round-trip with automatic timestamps", async () => {
  const id = "11111111-1111-4111-8111-111111111111";
  const before = Date.now();
  const created = await notesRoute.POST(request("/api/notes", "POST", { id, body_md: "## Learned\n- Markdown works" }, writeHeaders));
  assert.equal(created.status, 201);
  const note = await created.json();
  assert.equal(note.id, id);
  assert.equal(note.body_md, "## Learned\n- Markdown works");
  assert.ok(Date.parse(note.created_at) >= before);
  assert.equal(note.created_at, note.updated_at);
  assert.equal(note.deleted_at, null);

  const listed = await notesRoute.GET(request("/api/notes"));
  assert.deepEqual((await listed.json()).notes, [note]);

  const edited = await noteRoute.PUT(request(`/api/notes/${id}`, "PUT", { id, body_md: "Updated note", updated_at: new Date(Date.now() + 1_000).toISOString() }, writeHeaders), { params: Promise.resolve({ id }) });
  assert.equal(edited.status, 200);
  const updated = await edited.json();
  assert.equal(updated.body_md, "Updated note");
  assert.ok(Date.parse(updated.updated_at) >= Date.parse(note.updated_at));

  const deleted = await noteRoute.DELETE(request(`/api/notes/${id}`, "DELETE", undefined, { "X-CIV-Client": "1" }), { params: Promise.resolve({ id }) });
  assert.equal(deleted.status, 200);
  const tombstone = await deleted.json();
  assert.equal(tombstone.deleted_at, tombstone.updated_at);
  assert.equal((await notesRoute.GET(request("/api/notes"))).status, 200);
});

test("notes reject an empty body, an oversized note, and a missing client header", async () => {
  const id = "22222222-2222-4222-8222-222222222222";
  const empty = await notesRoute.POST(request("/api/notes", "POST", { id, body_md: "  " }, writeHeaders));
  assert.equal(empty.status, 400);
  assert.equal((await empty.json()).error.code, "VALIDATION_ERROR");

  const tooLarge = await notesRoute.POST(request("/api/notes", "POST", { id, body_md: "x".repeat(200_001) }, writeHeaders));
  assert.equal(tooLarge.status, 400);

  const missingHeader = await notesRoute.POST(request("/api/notes", "POST", { id, body_md: "valid" }));
  assert.equal(missingHeader.status, 403);
  assert.equal((await missingHeader.json()).error.code, "CLIENT_HEADER_REQUIRED");
});

test("note merge is a union, newest updated_at wins, and equal-time tombstones win", async () => {
  const id = "33333333-3333-4333-8333-333333333333";
  const older = "2025-01-01T00:00:00.000Z";
  const newer = "2025-01-02T00:00:00.000Z";
  await notesRoute.POST(request("/api/notes", "POST", { id, body_md: "newest body", created_at: older, updated_at: newer, deleted_at: null }, writeHeaders));
  await notesRoute.POST(request("/api/notes", "POST", { id, body_md: "stale body", created_at: older, updated_at: older, deleted_at: null }, writeHeaders));
  let listed = await notesRoute.GET(request("/api/notes"));
  assert.equal((await listed.json()).notes[0].body_md, "newest body");
  await notesRoute.POST(request("/api/notes", "POST", { id, body_md: "newest body", created_at: older, updated_at: newer, deleted_at: newer }, writeHeaders));
  listed = await notesRoute.GET(request("/api/notes"));
  assert.equal((await listed.json()).notes[0].deleted_at, newer);
});

test("notes restore merges by id, preserves newer rows, and keeps the latest visit", async () => {
  const id = "99999999-9999-4999-8999-999999999999";
  const earlier = "2025-01-01T00:00:00.000Z";
  const later = "2025-01-02T00:00:00.000Z";
  await notesRoute.POST(request("/api/notes", "POST", { id, body_md: "newer server note", created_at: earlier, updated_at: later }, writeHeaders));
  const restored = await notesRestoreRoute.POST(request("/api/notes/restore", "POST", {
    notes: [
      { id, body_md: "older backup note", created_at: earlier, updated_at: earlier, deleted_at: null },
      { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", body_md: "offline note", created_at: earlier, updated_at: earlier, deleted_at: null },
    ],
    last_visit_at: later,
  }, writeHeaders));
  assert.equal(restored.status, 200);
  const payload = await notesRoute.GET(request("/api/notes"));
  const data = await payload.json();
  assert.equal(data.notes.length, 2);
  assert.equal(data.notes.find((note) => note.id === id).body_md, "newer server note");
  assert.equal(data.last_visit_at, later);
});

test("visit tracking returns the previous timestamp then advances it", async () => {
  const first = await visitRoute.POST(request("/api/notes/visit", "POST", { fallback_last_visit_at: "2024-12-31T23:59:00.000Z" }, writeHeaders));
  const firstValue = await first.json();
  assert.equal(firstValue.previous_at, "2024-12-31T23:59:00.000Z");
  assert.ok(Date.parse(firstValue.current_at) >= Date.parse(firstValue.previous_at));

  const second = await visitRoute.POST(request("/api/notes/visit", "POST", {}, writeHeaders));
  const secondValue = await second.json();
  assert.equal(secondValue.previous_at, firstValue.current_at);
  assert.ok(Date.parse(secondValue.current_at) >= Date.parse(firstValue.current_at));
});

test("learning restore is write-gated and idempotent", async () => {
  const backup = {
    concepts: [{ id: "two-sum", title: "Two Sum", kind: "problem", state: "seen", lastLearnedAt: 10, nextReviewAt: 20, updatedAt: 10 }],
    events: [
      { eventKey: "source-db:event-1", conceptId: "two-sum", eventType: "marked_done", detail: null, createdAt: 10 },
      { eventKey: "source-db:note-event", conceptId: null, eventType: "note", detail: "Standalone learning note", createdAt: 11 },
    ],
  };
  const blocked = await learningRestoreRoute.POST(request("/api/learning/restore", "POST", backup));
  assert.equal(blocked.status, 403);
  const first = await learningRestoreRoute.POST(request("/api/learning/restore", "POST", backup, writeHeaders));
  assert.deepEqual(await first.json(), { ok: true, importedConcepts: 1, importedEvents: 2 });
  const repeated = await learningRestoreRoute.POST(request("/api/learning/restore", "POST", backup, writeHeaders));
  assert.deepEqual(await repeated.json(), { ok: true, importedConcepts: 1, importedEvents: 0 });
});

test("progress survives closing and reopening the database connection", async () => {
  const key = "coding-interview-visualized:done";
  await progressKeyRoute.PUT(request(`/api/progress/${key}`, "PUT", { value: { saved: 1 }, updatedAt: 77 }, writeHeaders), { params: Promise.resolve({ key }) });
  closeDatabase();
  const response = progressRoute.GET(request("/api/progress"));
  assert.deepEqual(await response.json(), { [key]: { value: { saved: 1 }, updatedAt: 77 } });
});
