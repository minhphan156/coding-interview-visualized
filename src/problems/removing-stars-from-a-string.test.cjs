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
const { removingStarsFromAString: problem } = require('./removing-stars-from-a-string.ts');

test('example: leet**cod*e traces to lecoe', () => {
  const frames = problem.trace({ s: 'leet**cod*e' });
  const last = frames.at(-1);
  assert.equal(last.done, true);
  assert.equal(last.line, 10);
  assert.equal(last.structures[2].vars.result, '"lecoe"');
  assert.deepEqual(last.structures[1].items, ['l', 'e', 'c', 'o', 'e']);
  // Three stars, three pops (line 5).
  assert.equal(frames.filter((frame) => frame.line === 5).length, 3);
  // Variables carry i, ch, stack, and result while reading.
  const reading = frames.find((frame) => frame.line === 3);
  assert.deepEqual(Object.keys(reading.structures[2].vars), ['i', 'ch', 'stack', 'result']);
});

test('erase***** removes everything', () => {
  const frames = problem.trace({ s: 'erase*****' });
  assert.equal(frames.at(-1).structures[2].vars.result, '""');
  assert.deepEqual(frames.at(-1).structures[1].items, []);
  assert.equal(frames.filter((frame) => frame.line === 5).length, 5);
});

test('a string without stars is returned unchanged', () => {
  const frames = problem.trace({ s: 'abcde' });
  assert.equal(frames.at(-1).structures[2].vars.result, '"abcde"');
  assert.equal(frames.filter((frame) => frame.line === 5).length, 0);
});

test('invalid inputs throw readable errors', () => {
  assert.throws(() => problem.trace({ s: 'ABC' })); // uppercase not allowed
  assert.throws(() => problem.trace({ s: 'ab1' })); // digits not allowed
  assert.throws(() => problem.trace({ s: '*' })); // star with nothing to pop
  assert.throws(() => problem.trace({ s: 'a**' })); // second star has nothing left to pop
  assert.throws(() => problem.trace({ s: 'x'.repeat(31) })); // visualizer cap
});
