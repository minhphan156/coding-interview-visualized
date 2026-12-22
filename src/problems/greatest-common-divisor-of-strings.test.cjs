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
const { greatestCommonDivisorOfStrings: problem } = require('./greatest-common-divisor-of-strings.ts');

function varsOf(frame) {
  return frame.structures.find((structure) => structure.kind === 'vars').vars;
}

function str1Of(frame) {
  return frame.structures.find((structure) => structure.kind === 'array' && structure.id === 'str1');
}

function str2Of(frame) {
  return frame.structures.find((structure) => structure.kind === 'array' && structure.id === 'str2');
}

function trace(str1, str2) {
  return problem.trace({ str1, str2 });
}

function lineSequence(frames) {
  return frames.map((frame) => frame.line);
}

function terminal(frames) {
  const done = frames.filter((frame) => frame.done === true);
  assert.equal(done.length, 1);
  assert.equal(done[0], frames.at(-1));
  return done[0];
}

test('4 examples have exact terminal results and line sequences', () => {
  const ex1 = trace('ABCABC', 'ABC');
  assert.equal(varsOf(terminal(ex1)).result, 'ABC');
  assert.deepEqual(lineSequence(ex1), [2, 3, 4, 5, 6, 7, 8, 5, 10]);

  const ex2 = trace('ABABAB', 'ABAB');
  assert.equal(varsOf(terminal(ex2)).result, 'AB');
  assert.deepEqual(lineSequence(ex2), [2, 3, 4, 5, 6, 7, 8, 5, 6, 7, 8, 5, 10]);

  for (const [str1, str2] of [['LEET', 'CODE'], ['AAAAAB', 'AAA']]) {
    const frames = trace(str1, str2);
    assert.deepEqual(lineSequence(frames), [2]);
    assert.equal(varsOf(terminal(frames)).result, '');
  }
});

test('example 2 exposes the exact Euclidean frame vars', () => {
  const frames = trace('ABABAB', 'ABAB');
  const line5 = frames.filter((frame) => frame.line === 5);
  assert.deepEqual(line5.map((frame) => varsOf(frame).b), [4, 2, 0]);

  const triples = frames
    .filter((frame) => [6, 7, 8].includes(frame.line))
    .map((frame) => {
      const vars = varsOf(frame);
      return [vars.a, vars.b, vars.r];
    });
  assert.deepEqual(triples, [
    [6, 4, 2],
    [4, 4, 2],
    [4, 2, 2],
    [4, 2, 0],
    [2, 2, 0],
    [2, 0, 0],
  ]);

  const final = terminal(frames);
  assert.equal(final.line, 10);
  assert.deepEqual(final.structures[0].tones, { 0: 'found', 1: 'found' });
  assert.deepEqual(final.structures[1].tones, {});
});

test('mismatch cases show joined strings, error tones, and no GCD frames', () => {
  for (const [str1, str2] of [['LEET', 'CODE'], ['AAAAAB', 'AAA']]) {
    const frames = trace(str1, str2);
    assert.equal(frames.length, 1);
    assert.equal(frames[0].line, 2);
    assert.equal(frames[0].done, true);
    const vars = varsOf(frames[0]);
    assert.equal(vars.str1ThenStr2, str1 + str2);
    assert.equal(vars.str2ThenStr1, str2 + str1);
    assert.equal(vars.result, '');
    assert.deepEqual(str1Of(frames[0]).tones, Object.fromEntries([...str1].map((_, i) => [i, 'error'])));
    assert.deepEqual(str2Of(frames[0]).tones, Object.fromEntries([...str2].map((_, i) => [i, 'error'])));
  }
});

test('equal strings, single chars, and str1-shorter success', () => {
  assert.equal(varsOf(terminal(trace('ABAB', 'ABAB'))).result, 'ABAB');
  assert.equal(varsOf(terminal(trace('A', 'A'))).result, 'A');
  assert.equal(varsOf(terminal(trace('A', 'B'))).result, '');
  assert.equal(varsOf(terminal(trace('ABC', 'ABCABC'))).result, 'ABC');
  assert.equal(varsOf(terminal(trace('AB'.repeat(8), 'AB'))).result, 'AB');

  for (const [str1, str2] of [['A', 'B']]) {
    const frames = trace(str1, str2);
    assert.deepEqual(lineSequence(frames), [2]);
  }
});

test('invalid inputs throw readable field-specific errors', () => {
  for (const value of ['', 'abcdefghijklmnopq', 'abc', 'ABC1', 'ABC D']) {
    assert.throws(() => trace(value, 'ABC'), /str1 must be 1–16 uppercase letters/);
  }
  for (const value of ['', 'abcdefghijklmnopq', 'abc', 'ABC1', 'ABC D']) {
    assert.throws(() => trace('ABC', value), /str2 must be 1–16 uppercase letters/);
  }
});

test('snapshot independence keeps earlier arrays and vars unchanged', () => {
  const frames = trace('ABABAB', 'ABAB');
  frames[0].structures[0].values[0] = 'Z';
  frames[0].structures[2].vars.a = 999;
  frames[0].structures[2].vars.str1ThenStr2 = 'changed';

  assert.deepEqual(str1Of(frames[1]).values, ['A', 'B', 'A', 'B', 'A', 'B']);
  assert.equal(varsOf(frames[1]).a, 6);
  assert.equal(varsOf(frames.at(-1)).result, 'AB');

  const final = terminal(frames);
  for (const frame of frames) {
    if (frame !== final) {
      assert.notDeepEqual(str1Of(frame).tones, { 0: 'found', 1: 'found' });
    }
  }
});

function bruteForce(str1, str2) {
  for (let len = Math.min(str1.length, str2.length); len >= 1; len--) {
    if (str1.length % len !== 0 || str2.length % len !== 0) continue;
    const prefix = str1.slice(0, len);
    if (str1 === prefix.repeat(str1.length / len) && str2 === prefix.repeat(str2.length / len)) return prefix;
  }
  return '';
}

test('trace terminals match a brute-force prefix oracle across repeat and incompatible pairs', () => {
  const bases = ['A', 'B', 'AB', 'BA', 'ABC', 'XY'];
  const pairs = [];
  for (const base of bases) {
    for (let repeats1 = 1; repeats1 <= 4; repeats1++) {
      for (let repeats2 = 1; repeats2 <= 4; repeats2++) {
        const str1 = base.repeat(repeats1);
        const str2 = base.repeat(repeats2);
        if (str1.length <= 16 && str2.length <= 16) pairs.push([str1, str2]);
      }
    }
  }
  pairs.push(
    ['LEET', 'CODE'],
    ['AAAAAB', 'AAA'],
    ['A', 'B'],
    ['ABC', 'ACB'],
  );

  for (const [str1, str2] of pairs) {
    const final = terminal(trace(str1, str2));
    assert.equal(varsOf(final).result, bruteForce(str1, str2), `${str1} / ${str2}`);
  }
});
