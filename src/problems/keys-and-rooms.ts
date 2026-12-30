import { Tracer } from "@/lib/viz/tracer";
import type { Problem, Tone, Viz } from "@/lib/viz/types";

const code = `function canVisitAllRooms(rooms: number[][]): boolean {
  const visited = new Set<number>();

  function dfs(room: number): void {
    visited.add(room);
    for (const key of rooms[room]) {
      if (visited.has(key)) continue;
      dfs(key);
    }
    return;
  }

  dfs(0);
  return visited.size === rooms.length;
}`;

const LINE = {
  setup: 2,
  enter: 5,
  inspect: 6,
  skip: 7,
  call: 8,
  pop: 10,
  result: 14,
} as const;

const MAX_VISUALIZER_ROOMS = 12;
const MAX_VISUALIZER_KEYS = 40;

function expectRooms(value: unknown): number[][] {
  if (!Array.isArray(value)) {
    throw new Error("rooms must be an array, e.g. [[1],[2],[3],[]].");
  }
  const n = value.length;
  if (n < 2 || n > 1000) throw new Error("n must be from 2 to 1000.");

  let total = 0;
  const rooms: number[][] = [];
  for (let i = 0; i < n; i++) {
    const room = value[i];
    if (!Array.isArray(room)) throw new Error(`Room ${i} must be an array of keys.`);
    const keys: number[] = [];
    const seen = new Set<number>();
    for (const key of room) {
      if (!Number.isInteger(key)) throw new Error(`Key in room ${i} must be an integer.`);
      if (key < 0 || key >= n) throw new Error(`Key ${key} in room ${i} must be from 0 to ${n - 1}.`);
      if (seen.has(key)) throw new Error(`Room ${i} has duplicate key ${key}.`);
      seen.add(key);
      keys.push(key);
    }
    total += keys.length;
    rooms.push(keys);
  }

  if (total < 1 || total > 3000) throw new Error("The total number of keys must be from 1 to 3000.");
  if (n > MAX_VISUALIZER_ROOMS) throw new Error("The visualizer supports at most 12 rooms.");
  if (total > MAX_VISUALIZER_KEYS) throw new Error("The visualizer supports at most 40 total keys.");
  return rooms;
}

function keyList(keys: number[]): string {
  return keys.length ? keys.join(", ") : "none";
}

export const keysAndRooms: Problem = {
  slug: "keys-and-rooms",
  number: 841,
  title: "Keys and Rooms",
  difficulty: "Medium",
  pattern: "Graph DFS",
  tags: ["Graph", "Depth-First Search", "Breadth-First Search"],
  description: [
    "There are n rooms labeled from 0 to n - 1 and all the rooms are locked except for room 0. Your goal is to visit all the rooms. However, you cannot enter a locked room without having its key.",
    "When you visit a room, you may find a set of distinct keys in it. Each key has a number on it, denoting which room it unlocks, and you can take all of them with you to unlock the other rooms.",
    "Given an array rooms where rooms[i] is the set of keys that you can obtain if you visited room i, return true if you can visit all the rooms, or false otherwise.",
  ],
  examples: [
    {
      input: "const rooms: number[][] = [[1], [2], [3], []];",
      output: "true",
      explanation:
        "We visit room 0 and pick up key 1. We then visit room 1 and pick up key 2. We then visit room 2 and pick up key 3. We then visit room 3. Since we were able to visit every room, we return true.",
    },
    {
      input: "const rooms: number[][] = [[1, 3], [3, 0, 1], [2], [0]];",
      output: "false",
      explanation: "We can not enter room number 2 since the only key that unlocks it is in that room.",
    },
  ],
  constraints: [
    "n == rooms.length",
    "2 <= n <= 1000",
    "0 <= rooms[i].length <= 1000",
    "1 <= sum(rooms[i].length) <= 3000",
    "0 <= rooms[i][j] < n",
    "All the values of rooms[i] are unique.",
  ],
  keyIdeas: [
    "Each room is a node. A key in room A that opens room B is a one-way edge A → B. The key list is that room's neighbor list.",
    "Mark a room visited as soon as you enter it, before you follow any of its keys. A cycle then hits the visited set and stops.",
    "Count rooms you have entered, not keys you have picked up. Room 0 starts unlocked, so it needs no key. Picking up a key does not visit the room it opens.",
    "Edges are directed. A key from A to B does not give B a way back to A.",
    "A queue-based BFS uses the same visited set and the same true or false answer. It opens rooms level by level instead of finishing one path first. The trace below is DFS only.",
  ],
  guide: {
    why: {
      intro:
        "This trains depth-first search on a directed graph. In grid DFS, neighbors come from the four directions around a cell. Here, each room's key list says where you can go next: a key for room B found in room A is one directed edge A → B.",
      points: [
        "Can you treat each room as a node and each key as a one-way edge?",
        "Can you mark a room visited before following its keys, so a cycle cannot run forever?",
        "Can you count rooms entered from room 0, instead of counting keys you picked up?",
      ],
      analogy:
        "Room 0 is the only unlocked door. Each key on a desk opens one other room. That room does not lead back unless its own desk has a key for the way back.",
    },
    what: {
      summary: "Return true when every room can be reached from room 0 by following keys.",
      examples: [
        {
          text: "[[1],[2],[3],[]] → true",
          note: "The only path is 0 → 1 → 2 → 3. Every room is entered.",
        },
        {
          text: "[[1,3],[3,0,1],[2],[0]] → false",
          note: "The only key for room 2 is inside room 2, so that room stays locked.",
        },
      ],
    },
    how: {
      insight:
        "Call dfs(0). On entry, mark the room visited and pick up every key in it. Then check those keys from left to right. If that room was already visited, skip it and do not push a call. If it is new, pause the current call and recurse. The parent stays on the stack until every key in its list has been checked, then it pops and the call under it resumes. Return true when the number of visited rooms equals n. A BFS queue would mark the same visited set and only change the order rooms are opened.",
    },
    pitfalls: [
      "Keys are one-way. A key in room A for room B is an edge A → B. It does not give room B a key back to A.",
      "Marking a room visited after the recursive calls can loop forever when the rooms form a cycle.",
      "Counting keys collected, instead of rooms visited, treats a picked-up key as if that room were already entered.",
      "Starting DFS from every room, instead of only room 0, walks into locked rooms and can return true when those rooms are not reachable.",
    ],
  },
  complexity: {
    time: "O(n + total keys)",
    space: "O(n)",
  },
  language: "typescript",
  code,
  inputs: [{ name: "rooms", label: "rooms", type: "json", placeholder: "[[1],[2],[3],[]]" }],
  presets: [
    { label: "Example 1", values: { rooms: "[[1],[2],[3],[]]" } },
    { label: "Example 2", values: { rooms: "[[1,3],[3,0,1],[2],[0]]" } },
    { label: "Smallest reachable", values: { rooms: "[[1],[]]" } },
    { label: "No keys in room 0", values: { rooms: "[[],[0]]" } },
    { label: "Cycle + two paths", values: { rooms: "[[1,2],[2],[0]]" } },
  ],
  trace(input) {
    const rooms = expectRooms(input.rooms);
    const n = rooms.length;
    const tracer = new Tracer();
    const visited = new Set<number>();
    const held = new Set<number>();
    const collected: number[] = [];
    const calls: string[] = [];
    const roomIds = Array.from({ length: n }, (_, i) => i);

    const snapshot = (current: number | null, inspect: number | null, inspectTone: Tone | null, changed: string[] = []): Viz[] => {
      const tones: Record<number, Tone> = {};
      for (let i = 0; i < n; i++) tones[i] = visited.has(i) ? "visited" : "muted";
      if (current !== null) tones[current] = "active";
      if (inspect !== null && inspectTone && (inspect !== current || inspectTone === "error")) {
        tones[inspect] = inspectTone;
      }

      const vars: Record<string, number | string | boolean> = {
        "keys collected": keyList(collected),
        "visited count": visited.size,
      };
      if (current !== null) {
        vars["current room"] = current;
        vars["keys here"] = keyList(rooms[current]);
      }
      if (inspect !== null) vars["key under inspection"] = inspect;

      return [
        {
          kind: "array",
          id: "rooms",
          label: "room ids",
          values: [...roomIds],
          pointers: current === null ? [] : [{ name: "room", index: current, tone: "active" }],
          tones: { ...tones },
        },
        {
          kind: "stack",
          id: "calls",
          label: "call stack",
          items: [...calls],
          topTone: calls.length ? "active" : undefined,
        },
        { kind: "vars", id: "vars", label: "variables", vars, changed },
      ];
    };

    const enterMessage = (room: number, parent: number | null): string => {
      const list = rooms[room];
      const picked = list.length
        ? `Pick up ${list.join(", ")}. Holding ${list.length === 1 ? "that key" : "those keys"} does not visit ${list.length === 1 ? "that room" : "those rooms"} yet.`
        : "There is no key to pick up.";
      if (parent === null) {
        return `Call dfs(0). Room 0 is unlocked from the start, so it needs no key. Mark room 0 visited. ${picked} dfs(0) is on the call stack.`;
      }
      return `Enter room ${room}. Mark it visited. ${picked} Push dfs(${room}). dfs(${parent}) stays paused below it.`;
    };

    tracer.step(
      LINE.setup,
      `There are ${n} rooms, nodes labeled 0 to ${n - 1}. A key in room A for room B is a one-way edge A → B. On a grid, neighbors come from the four directions. Here, the key list in each room says where you can go next. visited is empty and the call stack is empty.`,
      snapshot(null, null, null, ["keys collected", "visited count"]),
    );

    const dfs = (room: number, parent: number | null): void => {
      calls.push(`dfs(${room})`);
      visited.add(room);
      for (const key of rooms[room]) {
        if (!held.has(key)) {
          held.add(key);
          collected.push(key);
        }
      }
      tracer.step(LINE.enter, enterMessage(room, parent), snapshot(room, null, null, ["current room", "keys here", "keys collected", "visited count"]));

      for (const key of rooms[room]) {
        const opened = visited.has(key);
        tracer.step(
          LINE.inspect,
          `From room ${room}, inspect key ${key}. That is a one-way edge ${room} → ${key}. Room ${key} is ${opened ? "already visited" : "not visited yet, and we hold its key"}.`,
          snapshot(room, key, "compare", ["key under inspection"]),
        );
        if (opened) {
          const paused = parent === null ? "" : ` dfs(${parent}) stays paused below.`;
          tracer.step(
            LINE.skip,
            `Room ${key} is already visited, so skip key ${key}. Do not push a new call.${paused}`,
            snapshot(room, key, "error", ["key under inspection"]),
          );
          continue;
        }
        tracer.step(
          LINE.call,
          `Room ${key} is not visited yet. Pause room ${room} and call dfs(${key}). dfs(${room}) stays on the stack until the rest of its keys are checked, one at a time.`,
          snapshot(room, key, "compare", ["key under inspection"]),
        );
        dfs(key, room);
      }

      calls.pop();
      const popMessage =
        parent === null
          ? `Every key in room ${room} has been checked. Pop dfs(${room}). The call stack is empty, so clear the current room.`
          : `Every key in room ${room} has been checked. Pop dfs(${room}). Resume room ${parent}, which was paused underneath.`;
      tracer.step(LINE.pop, popMessage, snapshot(parent, null, null, ["current room", "keys here"]));
    };

    dfs(0, null);

    const locked: number[] = [];
    for (let i = 0; i < n; i++) if (!visited.has(i)) locked.push(i);
    const result = visited.size === n;
    const lockedText =
      locked.length === 1 ? `Room ${locked[0]} is still locked.` : `Rooms ${locked.join(", ")} are still locked.`;
    const resultVars = snapshot(null, null, null, ["result"]);
    const vars = resultVars.find((structure) => structure.kind === "vars");
    if (vars && vars.kind === "vars") vars.vars.result = result;
    tracer.step(
      LINE.result,
      result
        ? `Visited ${n} of ${n} rooms. Every room was entered, so return true.`
        : `Visited ${visited.size} of ${n} rooms. ${lockedText} Return false.`,
      resultVars,
      true,
    );

    return tracer.frames;
  },
};
