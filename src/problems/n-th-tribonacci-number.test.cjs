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
const { nThTribonacciNumber: problem } = require('./n-th-tribonacci-number.ts');

function varsOf(frame) {
  return frame.structures.find((structure) => structure.kind === 'vars').vars;
}

function windowOf(frame) {
  return frame.structures.find((structure) => structure.kind === 'array');
}

function finalFrame(n) {
  const frames = problem.trace({ n });
  const last = frames.at(-1);
  assert.equal(last.done, true);
  return last;
}

function oracleTable() {
  const table = [0, 1, 1];
  for (let i = 3; i <= 37; i++) table[i] = table[i - 1] + table[i - 2] + table[i - 3];
  return table;
}

test('T0 through T10 match the known sequence', () => {
  const expected = [0, 1, 1, 2, 4, 7, 13, 24, 44, 81, 149];
  for (let n = 0; n <= 10; n++) {
    assert.equal(varsOf(finalFrame(n)).result, expected[n], `n = ${n}`);
  }
});

test('T25 and T37 match the known values', () => {
  assert.equal(varsOf(finalFrame(25)).result, 1389537);
  assert.equal(varsOf(finalFrame(37)).result, 2082876103);
});

test('every n in 0..37 matches an independent table oracle', () => {
  const table = oracleTable();
  for (let n = 0; n <= 37; n++) {
    assert.equal(varsOf(finalFrame(n)).result, table[n], `n = ${n}`);
  }
});

test('terminal frame line matches the base case or the return', () => {
  assert.equal(finalFrame(0).line, 2);
  assert.equal(finalFrame(1).line, 3);
  assert.equal(finalFrame(2).line, 3);
  for (let n = 3; n <= 37; n++) {
    assert.equal(finalFrame(n).line, 13, `n = ${n}`);
  }
});

test('n = 4 trace shape: sum, then slide, 6 frames, ends at 4', () => {
  const frames = problem.trace({ n: 4 });
  assert.equal(frames.length, 6);
  const sumT3 = frames.find((frame) => frame.line === 8 && varsOf(frame).i === 3);
  assert.ok(sumT3);
  assert.deepEqual(windowOf(sumT3).values, [0, 1, 1]);
  assert.equal(varsOf(sumT3).next, 2);
  const slideT3 = frames[frames.indexOf(sumT3) + 1];
  assert.equal(slideT3.line, 11);
  assert.deepEqual(windowOf(slideT3).values, [1, 1, 2]);
  assert.equal(varsOf(frames.at(-1)).result, 4);
  assert.equal(frames.at(-1).done, true);
});

test('frame counts: base cases 1, n = 25 is 48, n = 37 is 72', () => {
  assert.equal(problem.trace({ n: 0 }).length, 1);
  assert.equal(problem.trace({ n: 1 }).length, 1);
  assert.equal(problem.trace({ n: 2 }).length, 1);
  assert.equal(problem.trace({ n: 4 }).length, 6);
  assert.equal(problem.trace({ n: 25 }).length, 48);
  assert.equal(problem.trace({ n: 37 }).length, 72);
});

test('later window shifts do not mutate earlier frames', () => {
  const frames = problem.trace({ n: 4 });
  const start = windowOf(frames[0]).values;
  const sumT3 = windowOf(frames[1]).values;
  assert.deepEqual(start, [0, 1, 1]);
  assert.deepEqual(sumT3, [0, 1, 1]);
  assert.deepEqual(windowOf(frames[2]).values, [1, 1, 2]);
});

test('invalid inputs throw readable errors', () => {
  assert.throws(() => problem.trace({ n: -1 }), /n must be between 0 and 37/);
  assert.throws(() => problem.trace({ n: 38 }), /n must be between 0 and 37/);
  assert.throws(() => problem.trace({ n: 2.5 }), /n must be an integer/);
});
