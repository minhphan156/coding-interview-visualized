/* eslint-disable @typescript-eslint/no-require-imports -- The merge module is plain TypeScript and is tested with Node's runner. */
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
const { mergeDailyNotes, syncDailyNotes, validateDailyNote } = require("./daily-notes.ts");

const id = "66666666-6666-4666-8666-666666666666";
const secondId = "77777777-7777-4777-8777-777777777777";
const note = (noteId, body, updated, deleted = null) => ({
  id: noteId,
  body_md: body,
  created_at: "2025-01-01T00:00:00.000Z",
  updated_at: updated,
  deleted_at: deleted,
});

test("offline and backend notes union by id, keeping the newest update", () => {
  const merged = mergeDailyNotes(
    [note(id, "old", "2025-01-01T01:00:00.000Z")],
    [note(id, "new", "2025-01-02T01:00:00.000Z"), note(secondId, "second", "2025-01-01T02:00:00.000Z")],
  );
  assert.deepEqual(merged.map((item) => item.id), [id, secondId]);
  assert.equal(merged[0].body_md, "new");
});

test("notes sync re-reads after awaited posts and keeps a concurrent edit and delete", async () => {
  const oldNote = note(id, "old body", "2025-01-02T01:00:00.000Z");
  const edited = note(id, "new body", "2025-01-03T01:00:00.000Z");
  const toDelete = note(secondId, "remove me", "2025-01-02T01:00:00.000Z");
  const tombstone = note(secondId, "remove me", "2025-01-03T01:00:00.000Z", "2025-01-03T01:00:00.000Z");
  let local = [oldNote, toDelete];
  const sent = [];
  const result = await syncDailyNotes([], () => local, async (posted) => {
    sent.push(posted);
    if (posted.id === id) {
      local = mergeDailyNotes(local, [edited, tombstone]);
      return oldNote;
    }
    return posted;
  });
  assert.deepEqual(sent.map((posted) => [posted.id, posted.updated_at, posted.deleted_at]), [
    [id, oldNote.updated_at, null],
    [secondId, tombstone.updated_at, tombstone.deleted_at],
  ]);
  assert.equal(result.find((item) => item.id === id).body_md, "new body");
  assert.equal(result.find((item) => item.id === secondId).deleted_at, tombstone.deleted_at);
});

test("equal-time tombstones win regardless of merge order", () => {
  const active = note(id, "same body", "2025-01-02T01:00:00.000Z");
  const deleted = note(id, "same body", "2025-01-02T01:00:00.000Z", "2025-01-02T01:00:00.000Z");
  assert.equal(mergeDailyNotes([active], [deleted])[0].deleted_at, deleted.deleted_at);
  assert.equal(mergeDailyNotes([deleted], [active])[0].deleted_at, deleted.deleted_at);
});

test("note records require markdown content and ISO timestamps", () => {
  assert.equal(validateDailyNote(note(id, "valid", "2025-01-02T01:00:00.000Z")), true);
  assert.equal(validateDailyNote({ ...note(id, " ", "2025-01-02T01:00:00.000Z") }), false);
  assert.equal(validateDailyNote({ ...note(id, "valid", "not a timestamp") }), false);
});
