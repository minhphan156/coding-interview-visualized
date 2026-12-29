/* eslint-disable @typescript-eslint/no-require-imports -- CommonJS hooks load the project's TypeScript aliases without a separate test runner. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const vm = require('node:vm');

const originalResolve = Module._resolveFilename;
Module._resolveFilename = function (request, ...args) {
  return originalResolve.call(this, request.startsWith('@/') ? path.join(__dirname, '..', request.slice(2)) : request, ...args);
};
require.extensions['.ts'] = (module, filename) => {
  const source = fs.readFileSync(filename, 'utf8');
  module._compile(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, filename);
};
const { reverseWordsInAString: problem } = require('./reverse-words-in-a-string.ts');

function varsOf(frame) {
  return frame.structures.find((structure) => structure.kind === 'vars').vars;
}

function sOf(frame) {
  return frame.structures.find((structure) => structure.kind === 'array' && structure.id === 's');
}

function wordsOf(frame) {
  return frame.structures.find((structure) => structure.kind === 'array' && structure.id === 'words');
}

function trace(s) {
  return problem.trace({ s });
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

function oracle(s) {
  return s.trim().split(/\s+/).reverse().join(' ');
}

function displayedReverseWords() {
  const output = ts.transpileModule(`${problem.code}\nreverseWords;`, {
    reportDiagnostics: true,
    compilerOptions: { target: ts.ScriptTarget.ES2020 },
  });
  assert.deepEqual(output.diagnostics, []);
  return vm.runInNewContext(output.outputText);
}

test('3 examples have exact terminal results, done only on last frame, and line sequences', () => {
  const ex1 = trace('the sky is blue');
  assert.equal(varsOf(terminal(ex1)).result, 'blue is sky the');
  assert.equal(terminal(ex1).line, 20);
  assert.deepEqual(lineSequence(ex1), [3, 13, 16, 17, 7, 13, 16, 17, 7, 13, 16, 17, 7, 13, 16, 17, 20]);

  const ex2 = trace('  hello world  ');
  assert.equal(varsOf(terminal(ex2)).result, 'world hello');
  assert.equal(terminal(ex2).line, 20);
  assert.deepEqual(lineSequence(ex2), [3, 7, 13, 16, 17, 7, 13, 16, 17, 7, 9, 20]);

  const ex3 = trace('a good   example');
  assert.equal(varsOf(terminal(ex3)).result, 'example good a');
  assert.equal(terminal(ex3).line, 20);
  assert.deepEqual(lineSequence(ex3), [3, 13, 16, 17, 7, 13, 16, 17, 7, 13, 16, 17, 20]);
});

test('all 5 presets produce the expected reversed words', () => {
  const expected = {
    'Example 1': 'blue is sky the',
    'Example 2': 'world hello',
    'Example 3': 'example good a',
    'Single word': 'Hello',
    'Digits + gaps': '23 A1',
  };
  assert.equal(problem.presets.length, 5);
  for (const preset of problem.presets) {
    const frames = problem.trace(preset.values);
    assert.equal(varsOf(terminal(frames)).result, expected[preset.label], preset.label);
  }
});

test('edge inputs reverse correctly', () => {
  assert.equal(varsOf(terminal(trace('a'))).result, 'a');
  assert.equal(varsOf(terminal(trace('  hi there'))).result, 'there hi');
  assert.equal(varsOf(terminal(trace('hi there  '))).result, 'there hi');
  assert.equal(varsOf(terminal(trace('already normalized words'))).result, 'words normalized already');
  const forty = 'ab '.repeat(13) + 'c';
  assert.equal(forty.length, 40);
  assert.equal(varsOf(terminal(trace(forty))).result, oracle(forty));
});

test('trace terminals match the trim/split/reverse/join oracle', () => {
  const inputs = [
    'the sky is blue',
    '  hello world  ',
    'a good   example',
    'Hello',
    '  A1   23  ',
    'a',
    '  hi there',
    'hi there  ',
    'x  y',
    'Z9',
    'one two three four',
    '  lead',
    'trail  ',
    'A  B  C',
  ];
  for (const s of inputs) {
    assert.equal(varsOf(terminal(trace(s))).result, oracle(s), JSON.stringify(s));
  }
});

test('invalid inputs throw the exact visualizer messages', () => {
  assert.throws(() => problem.trace({}), { message: 's must be text.' });
  assert.throws(() => problem.trace({ s: 12 }), { message: 's must be text.' });
  assert.throws(() => trace(''), { message: 'Enter a non-empty string.' });
  assert.throws(() => trace('    '), { message: 'Enter at least one word.' });
  assert.throws(() => trace('a'.repeat(41)), { message: 'The visualizer supports at most 40 characters.' });
  assert.throws(() => trace('hi\tthere'), { message: 'Use only English letters, digits, and spaces.' });
  assert.throws(() => trace('hi\nthere'), { message: 'Use only English letters, digits, and spaces.' });
  assert.throws(() => trace('hi!'), { message: 'Use only English letters, digits, and spaces.' });
});

test('a multi-space run emits exactly one line-7 frame, pointers stay in bounds, snapshots stay independent', () => {
  const frames = trace('a good   example');
  const skipFrames = frames.filter((frame) => frame.line === 7);
  assert.equal(skipFrames.length, 2);
  assert.match(skipFrames[0].message, /Skipped 3 spaces/);

  for (const frame of frames) {
    const pointers = sOf(frame).pointers ?? [];
    for (const pointer of pointers) {
      assert.ok(pointer.index >= 0 && pointer.index < sOf(frame).values.length, `${pointer.name} ${pointer.index}`);
    }
  }

  const firstPush = frames.find((frame) => frame.line === 16);
  const firstWords = [...wordsOf(firstPush).values];
  const firstTones = { ...sOf(firstPush).tones };
  const firstSValues = [...sOf(firstPush).values];
  wordsOf(frames.at(-1)).values.push('mutated');
  sOf(frames.at(-1)).tones[0] = 'error';
  sOf(frames.at(-1)).values[0] = 'Z';

  assert.deepEqual(wordsOf(firstPush).values, firstWords);
  assert.deepEqual(sOf(firstPush).tones, firstTones);
  assert.deepEqual(sOf(firstPush).values, firstSValues);
  assert.deepEqual(wordsOf(frames[0]).values, []);
  assert.equal(sOf(frames[0]).values.includes(' '), false);
  assert.ok(sOf(frames[0]).values.includes('␠'));
});

test('displayed reverseWords matches the oracle, including a length-10000 input', () => {
  const reverseWords = displayedReverseWords();
  const inputs = [
    'the sky is blue',
    '  hello world  ',
    'a good   example',
    'Hello',
    '  A1   23  ',
    'a',
  ];
  for (const s of inputs) {
    assert.equal(reverseWords(s), oracle(s), JSON.stringify(s));
  }
  const long = `${'word '.repeat(1999)}abcde`;
  assert.equal(long.length, 10000);
  assert.equal(reverseWords(long), oracle(long));
});
