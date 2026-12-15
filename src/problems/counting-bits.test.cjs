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
const { countingBits: problem } = require('./counting-bits.ts');

function finalAns(n) {
  const frames = problem.trace({ n });
  const last = frames.at(-1);
  assert.equal(last.done, true);
  assert.equal(last.line, 6);
  return last.structures[1].values;
}

test('examples: n = 2 and n = 5', () => {
  assert.deepEqual(finalAns(2), [0, 1, 1]);
  assert.deepEqual(finalAns(5), [0, 1, 1, 2, 1, 2]);
});

test('n = 0 is just the base case', () => {
  assert.deepEqual(finalAns(0), [0]);
});

test('every ans[i] matches a brute-force bit count up to 31', () => {
  const ans = finalAns(31);
  for (let i = 0; i <= 31; i++) {
    assert.equal(ans[i], i.toString(2).split('1').length - 1, `i = ${i}`);
  }
});

test('invalid inputs throw readable errors', () => {
  assert.throws(() => problem.trace({ n: -1 }));
  assert.throws(() => problem.trace({ n: 32 })); // visualizer cap
  assert.throws(() => problem.trace({ n: 2.5 }));
});
