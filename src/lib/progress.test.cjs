/* eslint-disable @typescript-eslint/no-require-imports -- Node loads TypeScript modules with a shim. */
"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");

// TypeScript → CommonJS shim
require.extensions[".ts"] = (module, filename) => {
  module._compile(
    ts.transpileModule(fs.readFileSync(filename, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
    }).outputText,
    filename,
  );
};

// Resolve @/ aliases
const resolveFilename = Module._resolveFilename;
Module._resolveFilename = function (request, ...args) {
  if (request.startsWith("@/")) {
    request = path.join(__dirname, "..", request.slice(2));
  }
  return resolveFilename.call(this, request, ...args);
};

// Flush all resolved modules whose filename includes either lib file so
// module-level state (state, loaded, listeners) is reset on each require().
function freshModules() {
  for (const key of Object.keys(Module._cache)) {
    if (key.includes("progress") || key.includes("daily-notes") || key.includes("problems")) {
      delete Module._cache[key];
    }
  }
}

function makeWindowStub(doneMap = {}) {
  const values = new Map();
  values.set("coding-interview-visualized:done", JSON.stringify(doneMap));
  const eventListeners = {};
  return {
    localStorage: {
      get length() { return values.size; },
      key(i) { return [...values.keys()][i] ?? null; },
      getItem(k) { return values.get(k) ?? null; },
      setItem(k, v) { values.set(k, String(v)); },
      removeItem(k) { values.delete(k); },
    },
    addEventListener(type, fn) {
      (eventListeners[type] ??= []).push(fn);
    },
    removeEventListener(type, fn) {
      eventListeners[type] = (eventListeners[type] ?? []).filter((f) => f !== fn);
    },
    dispatchEvent(event) {
      for (const fn of eventListeners[event.type] ?? []) fn(event);
      return true;
    },
    get _eventListeners() { return eventListeners; },
  };
}

global.CustomEvent = class CustomEvent {
  constructor(type, init) { this.type = type; this.detail = init?.detail ?? null; }
};

// ── Test: both subscribers see the update on civ:progress-snapshot-updated ─

test("onSnapshotUpdated notifies all subscribers, not just the first one", () => {
  freshModules();
  const win = makeWindowStub({});
  global.window = win;

  // progress.ts module is loaded below via useSyncExternalStore patching;
  // this require captures its public shape but subscribe is accessed via the hook.

  // Simulate two React fiber subscribers calling subscribe() (what
  // useSyncExternalStore does for two mounted components).
  const { PROGRESS_SNAPSHOT_UPDATED_EVENT } = require("./progress-store.ts");

  // Re-load progress.ts in a clean module state and capture the subscribe fn
  // by patching React's useSyncExternalStore before the module executes.
  freshModules();
  let capturedSubscribe = null;
  const React = require("react");
  const origUseSyncExternalStore = React.useSyncExternalStore;
  React.useSyncExternalStore = (sub, getSnapshot, getServerSnapshot) => {
    capturedSubscribe = sub;
    return getServerSnapshot ? getServerSnapshot() : getSnapshot();
  };
  const { useDoneProblems } = require("./progress.ts");
  useDoneProblems(); // triggers the module's useSyncExternalStore call
  React.useSyncExternalStore = origUseSyncExternalStore;

  assert.ok(capturedSubscribe, "subscribe must be captured from useDoneProblems");

  // Register two subscribers (shell + library pattern)
  let shellCount = 0;
  let libraryCount = 0;
  const unsubShell = capturedSubscribe(() => { shellCount++; });
  const unsubLibrary = capturedSubscribe(() => { libraryCount++; });

  // Reset counts after initial subscription (load() fires on first subscribe)
  shellCount = 0;
  libraryCount = 0;

  // Write a new done-map into localStorage (simulates syncOnce pull-down)
  const newDone = {};
  for (let i = 1; i <= 20; i++) newDone["problem-" + i] = 1700000000000 + i;
  win.localStorage.setItem("coding-interview-visualized:done", JSON.stringify(newDone));

  // Fire the same-tab event that writeLocalSnapshot dispatches
  win.dispatchEvent(new global.CustomEvent(PROGRESS_SNAPSHOT_UPDATED_EVENT));

  assert.equal(shellCount, 1, "shell subscriber must be notified on snapshot update");
  assert.equal(libraryCount, 1, "library subscriber must be notified on snapshot update — was 0 before the fix");

  unsubShell();
  unsubLibrary();
});

