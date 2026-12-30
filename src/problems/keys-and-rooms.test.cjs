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
const { keysAndRooms: problem } = require('./keys-and-rooms.ts');

function varsOf(frame) {
  return frame.structures.find((structure) => structure.kind === 'vars').vars;
}

function roomsOf(frame) {
  return frame.structures.find((structure) => structure.kind === 'array' && structure.id === 'rooms');
}

function stackOf(frame) {
  return frame.structures.find((structure) => structure.kind === 'stack' && structure.id === 'calls');
}

function trace(rooms) {
  return problem.trace({ rooms });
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

function oracle(rooms) {
  const visited = new Set([0]);
  const queue = [0];
  while (queue.length) {
    const room = queue.shift();
    for (const key of rooms[room]) {
      if (!visited.has(key)) {
        visited.add(key);
        queue.push(key);
      }
    }
  }
  return visited.size === rooms.length;
}

function displayedCanVisitAllRooms() {
  const output = ts.transpileModule(`${problem.code}\ncanVisitAllRooms;`, {
    reportDiagnostics: true,
    compilerOptions: { target: ts.ScriptTarget.ES2020 },
  });
  assert.deepEqual(output.diagnostics, []);
  return vm.runInNewContext(output.outputText);
}

function collectedSet(frame) {
  const text = varsOf(frame)['keys collected'];
  if (text === 'none') return new Set();
  return new Set(text.split(', ').map(Number));
}

function assertRoomKeyInvariant(frames) {
  for (const frame of frames) {
    const rooms = roomsOf(frame);
    const collected = collectedSet(frame);
    for (let i = 0; i < rooms.values.length; i++) {
      const tone = rooms.tones[i];
      if ((tone === 'visited' || tone === 'active' || tone === 'error') && i !== 0) {
        assert.ok(collected.has(i), `room ${i} is ${tone} before its key was collected`);
      }
    }
  }
}

function assertStackMatchesPointer(frames) {
  for (const frame of frames) {
    const stack = stackOf(frame);
    const rooms = roomsOf(frame);
    const top = stack.items.at(-1);
    if (stack.items.length === 0) {
      assert.equal(stack.topTone, undefined);
      assert.equal((rooms.pointers ?? []).length, 0);
      assert.equal(varsOf(frame)['current room'], undefined);
      continue;
    }
    assert.equal(stack.topTone, 'active');
    assert.match(top, /^dfs\(\d+\)$/);
    const room = Number(top.slice(4, -1));
    assert.equal(varsOf(frame)['current room'], room);
    assert.equal(rooms.pointers.length, 1);
    assert.equal(rooms.pointers[0].index, room);
    assert.equal(rooms.tones[room] === 'active' || rooms.tones[room] === 'error', true);
  }
}

test('code lines used by the trace are the real DFS statements', () => {
  const lines = problem.code.split('\n');
  assert.match(lines[1], /const visited = new Set/);
  assert.match(lines[4], /visited\.add\(room\)/);
  assert.match(lines[5], /for \(const key of rooms\[room\]\)/);
  assert.match(lines[6], /if \(visited\.has\(key\)\) continue/);
  assert.match(lines[7], /dfs\(key\)/);
  assert.match(lines[9], /return;/);
  assert.match(lines[13], /return visited\.size === rooms\.length/);
  assert.match(problem.code, /function dfs/);
  assert.equal(problem.code.includes('queue'), false);
});

test('both examples have the terminal boolean, done only on the last frame, and exact line sequences', () => {
  const ex1 = trace([[1], [2], [3], []]);
  assert.equal(varsOf(terminal(ex1)).result, true);
  assert.equal(terminal(ex1).line, 14);
  assert.deepEqual(lineSequence(ex1), [2, 5, 6, 8, 5, 6, 8, 5, 6, 8, 5, 10, 10, 10, 10, 14]);
  assert.deepEqual(
    ex1.filter((frame) => frame.line === 5).map((frame) => varsOf(frame)['current room']),
    [0, 1, 2, 3],
  );
  assert.deepEqual(
    ex1.filter((frame) => frame.line === 10).map((frame) => frame.message.match(/Pop dfs\((\d+)\)/)[1]),
    ['3', '2', '1', '0'],
  );

  const ex2 = trace([[1, 3], [3, 0, 1], [2], [0]]);
  assert.equal(varsOf(terminal(ex2)).result, false);
  assert.equal(terminal(ex2).line, 14);
  assert.deepEqual(lineSequence(ex2), [2, 5, 6, 8, 5, 6, 8, 5, 6, 7, 10, 6, 7, 6, 7, 10, 6, 7, 10, 14]);
  assert.deepEqual(
    ex2.filter((frame) => frame.line === 5).map((frame) => varsOf(frame)['current room']),
    [0, 1, 3],
  );
  assert.deepEqual(
    ex2.filter((frame) => frame.line === 10).map((frame) => frame.message.match(/Pop dfs\((\d+)\)/)[1]),
    ['3', '1', '0'],
  );
});

test('example 2 skips visited keys, never visits room 2, and never collects its key', () => {
  const frames = trace([[1, 3], [3, 0, 1], [2], [0]]);
  const skips = frames.filter((frame) => frame.line === 7);
  assert.deepEqual(
    skips.map((frame) => [varsOf(frame)['current room'], varsOf(frame)['key under inspection']]),
    [
      [3, 0],
      [1, 0],
      [1, 1],
      [0, 3],
    ],
  );
  for (const frame of skips) {
    const previous = frames[frames.indexOf(frame) - 1];
    assert.deepEqual(stackOf(frame).items, stackOf(previous).items);
    assert.equal(roomsOf(frame).tones[varsOf(frame)['key under inspection']], 'error');
  }
  assert.match(frames.find((frame) => frame.line === 10).message, /Resume room 1/);
  assert.match(frames.filter((frame) => frame.line === 10)[1].message, /Resume room 0/);

  for (const frame of frames) {
    assert.equal(roomsOf(frame).tones[2], 'muted');
    assert.equal(collectedSet(frame).has(2), false);
    assert.equal(stackOf(frame).items.includes('dfs(2)'), false);
  }
  const last = terminal(frames);
  assert.match(last.message, /Room 2 is still locked/);
  assert.equal(varsOf(last)['visited count'], 3);
  assert.equal(varsOf(last)['keys collected'], '1, 3, 0');
  assert.equal(collectedSet(frames.find((frame) => varsOf(frame)['current room'] === 0 && frame.line === 5)).has(0), false);
});

test('example 1 enters 0 then 1 then 2 then 3, and parents stay paused under the child', () => {
  const frames = trace([[1], [2], [3], []]);
  const deepest = frames.find((frame) => stackOf(frame).items.length === 4);
  assert.deepEqual(stackOf(deepest).items, ['dfs(0)', 'dfs(1)', 'dfs(2)', 'dfs(3)']);
  assert.equal(varsOf(deepest)['current room'], 3);
  const callInto3 = frames.find((frame) => frame.line === 8 && varsOf(frame)['key under inspection'] === 3);
  assert.deepEqual(stackOf(callInto3).items, ['dfs(0)', 'dfs(1)', 'dfs(2)']);
  assert.match(callInto3.message, /Pause room 2/);
  assert.match(frames.find((frame) => frame.line === 5 && varsOf(frame)['current room'] === 1).message, /paused/);
  assert.equal(varsOf(terminal(frames))['keys collected'], '1, 2, 3');
  assert.match(frames.find((frame) => frame.line === 5).message, /needs no key/);
});

test('all 5 presets produce the expected boolean', () => {
  const expected = {
    'Example 1': true,
    'Example 2': false,
    'Smallest reachable': true,
    'No keys in room 0': false,
    'Cycle + two paths': true,
  };
  assert.equal(problem.presets.length, 5);
  for (const preset of problem.presets) {
    const frames = problem.trace({ rooms: JSON.parse(preset.values.rooms) });
    assert.equal(varsOf(terminal(frames)).result, expected[preset.label], preset.label);
    assertRoomKeyInvariant(frames);
    assertStackMatchesPointer(frames);
  }
});

test('edge cases cover a self-key, a repeated key across rooms, a disconnected room, and a chain', () => {
  const selfKey = [[1], [1]];
  const selfFrames = trace(selfKey);
  assert.equal(varsOf(terminal(selfFrames)).result, true);
  const selfSkip = selfFrames.filter((frame) => frame.line === 7);
  assert.deepEqual(
    selfSkip.map((frame) => varsOf(frame)['key under inspection']),
    [1],
  );
  assert.equal(stackOf(selfSkip[0]).items.length, stackOf(selfFrames[selfFrames.indexOf(selfSkip[0]) - 1]).items.length);

  const across = [[1, 2], [2], [1]];
  const acrossFrames = trace(across);
  assert.equal(varsOf(terminal(acrossFrames)).result, true);
  assert.equal(varsOf(terminal(acrossFrames))['keys collected'], '1, 2');

  const disconnected = [[1, 0], [], []];
  const disconnectedFrames = trace(disconnected);
  assert.equal(varsOf(terminal(disconnectedFrames)).result, false);
  for (const frame of disconnectedFrames) assert.equal(roomsOf(frame).tones[2], 'muted');
  assert.match(terminal(disconnectedFrames).message, /Room 2 is still locked/);

  const chain = [[1], [2], [3], []];
  assert.equal(varsOf(terminal(trace(chain))).result, true);
  assert.equal(oracle(selfKey), true);
  assert.equal(oracle(across), true);
  assert.equal(oracle(disconnected), false);
  assert.equal(oracle(chain), true);

  const room0Self = trace([[0], []]);
  assert.equal(varsOf(terminal(room0Self)).result, false);
  assert.equal(collectedSet(terminal(room0Self)).has(0), true);
  assert.equal(roomsOf(terminal(room0Self)).tones[1], 'muted');
  assertRoomKeyInvariant(room0Self);
});

test('invalid inputs throw the exact messages and emit no frames', () => {
  assert.throws(() => problem.trace({}), { message: 'rooms must be an array, e.g. [[1],[2],[3],[]].' });
  assert.throws(() => problem.trace({ rooms: null }), { message: 'rooms must be an array, e.g. [[1],[2],[3],[]].' });
  assert.throws(() => trace('[[1],[]]'), { message: 'rooms must be an array, e.g. [[1],[2],[3],[]].' });
  assert.throws(() => trace([]), { message: 'n must be from 2 to 1000.' });
  assert.throws(() => trace([[]]), { message: 'n must be from 2 to 1000.' });
  assert.throws(() => trace(Array.from({ length: 1001 }, () => [])), { message: 'n must be from 2 to 1000.' });
  assert.throws(() => trace([[1], 2]), { message: 'Room 1 must be an array of keys.' });
  assert.throws(() => trace([[1], null]), { message: 'Room 1 must be an array of keys.' });
  assert.throws(() => trace([[1.5], []]), { message: 'Key in room 0 must be an integer.' });
  assert.throws(() => trace([['1'], []]), { message: 'Key in room 0 must be an integer.' });
  assert.throws(() => trace([[2], []]), { message: 'Key 2 in room 0 must be from 0 to 1.' });
  assert.throws(() => trace([[-1], [0]]), { message: 'Key -1 in room 0 must be from 0 to 1.' });
  assert.throws(() => trace([[1], [0, 0]]), { message: 'Room 1 has duplicate key 0.' });
  assert.throws(() => trace([[], []]), { message: 'The total number of keys must be from 1 to 3000.' });

  const tooManyKeys = Array.from({ length: 1000 }, () => []);
  tooManyKeys[0] = Array.from({ length: 1000 }, (_, i) => i);
  tooManyKeys[1] = Array.from({ length: 1000 }, (_, i) => i);
  tooManyKeys[2] = Array.from({ length: 1000 }, (_, i) => i);
  tooManyKeys[3] = [0];
  assert.equal(tooManyKeys.reduce((sum, room) => sum + room.length, 0), 3001);
  assert.throws(() => trace(tooManyKeys), { message: 'The total number of keys must be from 1 to 3000.' });

  const thirteen = Array.from({ length: 13 }, () => []);
  thirteen[0] = [1];
  assert.throws(() => trace(thirteen), { message: 'The visualizer supports at most 12 rooms.' });

  const fortyOne = Array.from({ length: 12 }, () => []);
  let left = 41;
  for (let i = 0; i < fortyOne.length && left > 0; i++) {
    const count = Math.min(12, left);
    fortyOne[i] = Array.from({ length: count }, (_, key) => key);
    left -= count;
  }
  assert.equal(fortyOne.reduce((sum, room) => sum + room.length, 0), 41);
  assert.throws(() => trace(fortyOne), { message: 'The visualizer supports at most 40 total keys.' });

  const forty = fortyOne.map((room) => room.slice());
  forty[3] = forty[3].slice(0, 4);
  assert.equal(forty.reduce((sum, room) => sum + room.length, 0), 40);
  assert.equal(varsOf(terminal(trace(forty))).result, oracle(forty));
});

test('frames keep an independent snapshot, and a visited room other than 0 already had its key', () => {
  const frames = trace([[1, 2], [2], [0]]);
  assertRoomKeyInvariant(frames);
  assertStackMatchesPointer(frames);
  assert.equal(frames.filter((frame) => frame.done === true).length, 1);

  const firstEnter = frames.find((frame) => frame.line === 5);
  const firstTones = { ...roomsOf(firstEnter).tones };
  const firstStack = [...stackOf(firstEnter).items];
  const firstCollected = varsOf(firstEnter)['keys collected'];
  roomsOf(frames.at(-1)).tones[0] = 'error';
  roomsOf(frames.at(-1)).values.push(99);
  stackOf(frames.at(-1)).items.push('dfs(9)');
  varsOf(frames.at(-1))['keys collected'] = 'mutated';

  assert.deepEqual(roomsOf(firstEnter).tones, firstTones);
  assert.deepEqual(stackOf(firstEnter).items, firstStack);
  assert.equal(varsOf(firstEnter)['keys collected'], firstCollected);
  assert.equal(stackOf(frames[0]).items.length, 0);
  assert.equal(varsOf(frames[0])['visited count'], 0);
});

test('trace and the displayed function match an iterative BFS oracle', () => {
  const canVisitAllRooms = displayedCanVisitAllRooms();
  const fixed = [
    [[1], [2], [3], []],
    [[1, 3], [3, 0, 1], [2], [0]],
    [[1], []],
    [[], [0]],
    [[1, 2], [2], [0]],
    [[1], [1]],
    [[1, 2], [2], [1]],
    [[0], []],
    [[1, 0], [], []],
  ];

  function randomRooms(seed) {
    let state = seed >>> 0;
    const rand = () => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return state / 4294967296;
    };
    const n = 2 + Math.floor(rand() * 11);
    const rooms = Array.from({ length: n }, () => []);
    let total = 0;
    const maxTotal = 1 + Math.floor(rand() * 40);
    for (let i = 0; i < n; i++) {
      const count = Math.floor(rand() * (Math.min(n, maxTotal - total) + 1));
      const pool = Array.from({ length: n }, (_, key) => key);
      const keys = [];
      for (let k = 0; k < count; k++) {
        const j = k + Math.floor(rand() * (pool.length - k));
        [pool[k], pool[j]] = [pool[j], pool[k]];
        keys.push(pool[k]);
      }
      rooms[i] = keys;
      total += count;
    }
    if (total === 0) rooms[0] = [0];
    return rooms;
  }

  const inputs = [...fixed, ...Array.from({ length: 24 }, (_, i) => randomRooms(i + 1))];
  for (const rooms of inputs) {
    const label = JSON.stringify(rooms);
    const frames = trace(rooms.map((room) => room.slice()));
    assert.equal(varsOf(terminal(frames)).result, oracle(rooms), label);
    assert.equal(canVisitAllRooms(rooms.map((room) => room.slice())), oracle(rooms), label);
    assertRoomKeyInvariant(frames);
    for (const frame of frames) {
      assert.equal(typeof frame.line, 'number');
      assert.ok(problem.code.split('\n')[frame.line - 1]?.trim(), `blank line ${frame.line}`);
    }
  }

  const chain = Array.from({ length: 1000 }, (_, i) => (i < 999 ? [i + 1] : []));
  assert.equal(canVisitAllRooms(chain), true);
  assert.equal(oracle(chain), true);
  assert.throws(() => trace(chain), { message: 'The visualizer supports at most 12 rooms.' });

  const unreachable = Array.from({ length: 1000 }, () => []);
  unreachable[0] = [1];
  assert.equal(canVisitAllRooms(unreachable), false);
  assert.equal(oracle(unreachable), false);
});
