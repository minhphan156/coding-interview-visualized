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
  module._compile(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, filename);
};
const { guessNumberHigherOrLower: problem } = require('./guess-number-higher-or-lower.ts');

test('example 1: n = 10, pick = 6 takes 3 guesses (5, 8, 6)', () => {
  const frames = problem.trace({ n: 10, pick: 6 });
  const guessFrames = frames.filter((frame) => frame.line === 8);
  assert.deepEqual(guessFrames.map((frame) => frame.structures[1].vars.mid), [5, 8, 6]);
  assert.deepEqual(guessFrames.map((frame) => frame.structures[1].vars.res), [1, -1, 0]);
  const last = frames.at(-1);
  assert.equal(last.done, true);
  assert.equal(last.line, 9);
  assert.equal(last.structures[1].vars.mid, 6);
  assert.equal(last.structures[1].vars.guesses, 3);
  // Variables carry n, pick, lo, hi, mid, res, and guesses while guessing.
  assert.deepEqual(Object.keys(guessFrames[0].structures[1].vars), ['n', 'pick', 'lo', 'hi', 'mid', 'res', 'guesses']);
});

test('examples 2 and 3 are found on the first guess', () => {
  for (const [n, pick] of [[1, 1], [2, 1]]) {
    const frames = problem.trace({ n, pick });
    assert.equal(frames.at(-1).structures[1].vars.mid, pick);
    assert.equal(frames.at(-1).structures[1].vars.guesses, 1);
  }
});

test('every pick in range is found within log2(n) + 1 guesses', () => {
  for (let pick = 1; pick <= 50; pick++) {
    const frames = problem.trace({ n: 50, pick });
    assert.equal(frames.at(-1).structures[1].vars.mid, pick);
    assert.ok(frames.at(-1).structures[1].vars.guesses <= 6, `pick ${pick}`);
  }
});

test('invalid inputs throw readable errors', () => {
  assert.throws(() => problem.trace({ n: 0, pick: 1 }));
  assert.throws(() => problem.trace({ n: 51, pick: 1 })); // visualizer cap
  assert.throws(() => problem.trace({ n: 10, pick: 0 }));
  assert.throws(() => problem.trace({ n: 10, pick: 11 }));
  assert.throws(() => problem.trace({ n: 10.5, pick: 6 }));
});
