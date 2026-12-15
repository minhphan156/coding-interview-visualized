/* eslint-disable @typescript-eslint/no-require-imports -- Load TypeScript problem modules without a separate runner. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const vm = require('node:vm');

const resolve = Module._resolveFilename;
Module._resolveFilename = function (request, ...args) {
  return resolve.call(this, request.startsWith('@/') ? path.join(__dirname, '..', request.slice(2)) : request, ...args);
};
require.extensions['.ts'] = (module, filename) => {
  module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, filename);
};
const { problems } = require('./index.ts');
const bySlug = Object.fromEntries(problems.map((problem) => [problem.slug, problem]));

function solution(slug, expression) {
  const source = `${bySlug[slug].code}\n${expression}`;
  const output = ts.transpileModule(source, { reportDiagnostics: true, compilerOptions: { target: ts.ScriptTarget.ES2020 } });
  assert.deepEqual(output.diagnostics, []);
  return vm.runInNewContext(output.outputText);
}

// The requested displayed solutions must all be TypeScript, including future problems.
test('registered solutions are TypeScript and presets point to code lines', () => {
  for (const problem of problems) {
    assert.equal(problem.language, 'typescript', problem.slug);
    const lines = problem.code.split('\n');
    for (const preset of problem.presets) {
      const input = Object.fromEntries(problem.inputs.map(({ name, type }) => [name, type === 'json' ? JSON.parse(preset.values[name]) : preset.values[name]]));
      if (problem.slug === 'reverse-linked-list' && Array.isArray(input.head) && !input.head.length) continue;
      const frames = problem.trace(input);
      assert.ok(frames.length, `${problem.slug}: ${preset.label}`);
      for (const frame of frames) assert.ok(lines[frame.line - 1]?.trim(), `${problem.slug}: line ${frame.line}`);
      assert.equal(frames.at(-1).done, true, `${problem.slug}: ${preset.label}`);
    }
  }
});

test('converted snippets execute their stated algorithms on representative inputs', () => {
  assert.equal(JSON.stringify(solution('two-sum', 'twoSum([3, 3], 6)')), '[0,1]');
  assert.equal(solution('container-with-most-water', 'maxArea([1,8,6,2,5,4,8,3,7])'), 49);
  assert.equal(solution('find-the-highest-altitude', 'largestAltitude([-5, 1, 5, 0, -7])'), 1);
  assert.equal(solution('maximum-depth-of-binary-tree', 'maxDepth(new TreeNode(3, new TreeNode(9), new TreeNode(20, new TreeNode(15), new TreeNode(7))))'), 3);
  assert.equal(solution('maximum-depth-of-binary-tree', 'maxDepth(new TreeNode(1, null, new TreeNode(2)))'), 2);
  assert.equal(solution('maximum-depth-of-binary-tree', 'maxDepth(null)'), 0);
  assert.equal(solution('search-in-a-binary-search-tree', 'searchBST(new TreeNode(4, new TreeNode(2, new TreeNode(1), new TreeNode(3)), new TreeNode(7)), 2)?.val'), 2);
  assert.equal(solution('search-in-a-binary-search-tree', 'searchBST(new TreeNode(4, new TreeNode(2), new TreeNode(7)), 5)'), null);
  assert.equal(solution('find-the-highest-altitude', 'largestAltitude([-4, -3, -2, -1, 4, 3, 2])'), 0);
  assert.equal(solution('valid-parentheses', 'isValid("{[()]}")'), true);
  assert.equal(solution('valid-parentheses', 'isValid("([)]")'), false);
  assert.equal(solution('removing-stars-from-a-string', 'removeStars("leet**cod*e")'), 'lecoe');
  assert.equal(solution('removing-stars-from-a-string', 'removeStars("erase*****")'), '');
  assert.equal(solution('guess-number-higher-or-lower', 'var guess = (num) => num === 6 ? 0 : num < 6 ? 1 : -1; guessNumber(10)'), 6);
  assert.equal(solution('guess-number-higher-or-lower', 'var guess = (num) => num === 1 ? 0 : num < 1 ? 1 : -1; guessNumber(1)'), 1);
  assert.equal(solution('guess-number-higher-or-lower', 'var guess = (num) => num === 1 ? 0 : num < 1 ? 1 : -1; guessNumber(2)'), 1);
  assert.equal(JSON.stringify(solution('counting-bits', 'countBits(2)')), '[0,1,1]');
  assert.equal(JSON.stringify(solution('counting-bits', 'countBits(5)')), '[0,1,1,2,1,2]');
  assert.equal(JSON.stringify(solution('counting-bits', 'countBits(0)')), '[0]');
  assert.equal(solution('number-of-islands', 'numIslands([["1","1","0"],["0","1","0"],["0","0","1"]])'), 2);
  assert.equal(JSON.stringify(solution('number-of-recent-calls', 'const c = new RecentCounter(); [1,100,3001,3002,7000].map(t => c.ping(t))')), '[1,2,3,3,1]');
  for (const method of ['reverseList', 'reverseListRecursive']) {
    assert.equal(JSON.stringify(solution('reverse-linked-list', `let h = new ListNode(1, new ListNode(2, new ListNode(2))); h = ${method}(h); const a = []; while (h) { a.push(h.val); h = h.next; } a`)), '[2,2,1]');
    assert.equal(solution('reverse-linked-list', `${method}(null)`), null);
  }
});

test('recursive list trace highlights recursion and return statements', () => {
  const problem = bySlug['reverse-linked-list'];
  const frames = problem.trace({ head: [1, 2, 3], traceType: 'recursive' });
  const lines = problem.code.split('\n');
  for (const [message, statement] of [['Base case', 'if (!head'], ['Recursive call', 'reverseListRecursive(head.next)'], ['Unwinding', 'head.next.next = head'], ['Clear the original', 'head.next = null'], ['Recursive reversal complete', 'return newHead']]) {
    const frame = frames.find((item) => item.message.startsWith(message));
    assert.ok(frame, message);
    assert.ok(lines[frame.line - 1].includes(statement), message);
  }
});
