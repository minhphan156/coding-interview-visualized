/* eslint-disable @typescript-eslint/no-require-imports -- CommonJS hooks load the project's TypeScript aliases without a separate test runner. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

const originalResolve = Module._resolveFilename;
Module._resolveFilename = function (request, ...args) {
  return originalResolve.call(this, request.startsWith('@/') ? path.join(__dirname, '..', request.slice(2)) : request, ...args);
};
require.extensions['.ts'] = (module, filename) => {
  const source = fs.readFileSync(filename, 'utf8');
  module._compile(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, filename);
};
const { numberOfRecentCalls: problem } = require('./number-of-recent-calls.ts');

// The stated inclusive window retains a request exactly 3000 ms old.
test('example retains the inclusive boundary then evicts it', () => {
  const frames = problem.trace({ times: [1, 100, 3001, 3002] });
  const returns = frames.filter((frame) => frame.line === 10);
  // Variables show only the solution's own variables: t, queue, and head.
  for (const frame of frames) {
    assert.deepEqual(Object.keys(frame.structures[1].vars).filter((key) => key !== 't'), ['queue', 'head']);
  }
  assert.deepEqual(returns.map((frame) => frame.structures[1].vars.t), [1, 100, 3001, 3002]);
  assert.deepEqual(returns.map((frame) => frame.structures[0].values.length), [1, 2, 3, 3]);
  assert.deepEqual(returns.map((frame) => frame.structures[1].vars.queue), ['[1]', '[1, 100]', '[1, 100, 3001]', '[1, 100, 3001, 3002]']);
  assert.deepEqual(returns.map((frame) => frame.structures[1].vars.head), [0, 0, 0, 1]);
  assert.deepEqual(returns[2].structures[0].values, [1, 100, 3001]);
  assert.deepEqual(returns[3].structures[0].values, [100, 3001, 3002]);
  assert.equal(frames.filter((frame) => frame.done).length, 1);
  assert.equal(frames.at(-1).done, true);
});

test('a large gap evicts multiple requests', () => {
  const frames = problem.trace({ times: [1, 100, 200, 5000] });
  assert.deepEqual(frames.at(-1).structures[0].values, [5000]);
  assert.equal(frames.at(-1).structures[1].vars.queue, '[1, 100, 200, 5000]');
  assert.equal(frames.at(-1).structures[1].vars.head, 3);
  assert.equal(frames.filter((frame) => frame.line === 8).length, 3);
});

test('timestamps follow the stated constraints and visualizer cap', () => {
  for (const times of [[1, 1], [2, 1], [0], [1000000001], [1.5], Array.from({ length: 21 }, (_, i) => i + 1)]) {
    assert.throws(() => problem.trace({ times }));
  }
  assert.doesNotThrow(() => problem.trace({ times: [1, 1000000000] }));
});
