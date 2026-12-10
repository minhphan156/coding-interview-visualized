import { Tracer, expectIntArray } from "@/lib/viz/tracer";
import type { Problem, Tone, Viz } from "@/lib/viz/types";

const code = `class ListNode {
  constructor(public val = 0, public next: ListNode | null = null) {}
}

function reverseList(head: ListNode | null): ListNode | null {
  let prev: ListNode | null = null;
  let curr: ListNode | null = head;
  while (curr) {
    const nextTemp: ListNode | null = curr.next;
    curr.next = prev;
    prev = curr;
    curr = nextTemp;
  }
  return prev;
}

function reverseListRecursive(head: ListNode | null): ListNode | null {
  if (!head || !head.next) return head;
  const newHead = reverseListRecursive(head.next);
  head.next.next = head;
  head.next = null;
  return newHead;
}`;

type SnapshotOptions = {
  pointers?: { name: string; index: number | null; tone?: Tone }[];
  active?: number;
  found?: Set<number>;
  stack?: number[];
  vars?: Record<string, number | string>;
  changed?: string[];
};

export const reverseLinkedList: Problem = {
  slug: "reverse-linked-list",
  number: 206,
  title: "Reverse Linked List",
  difficulty: "Easy",
  pattern: "Linked List reversal",
  tags: ["Linked List", "Recursion"],
  description: ["Given the head of a singly linked list, reverse the list, and return the reversed list."],
  examples: [
    { input: "head = [1,2,3,4,5]", output: "[5,4,3,2,1]" },
    { input: "head = [1,2]", output: "[2,1]" },
    { input: "head = []", output: "[]" },
  ],
  constraints: ["The number of nodes in the list is the range [0, 5000].", "-5000 <= Node.val <= 5000"],
  followUp: "A linked list can be reversed either iteratively or recursively. Could you implement both?",
  keyIdeas: [
    "Before changing curr.next, save the rest of the list in nextTemp. Otherwise, the unreversed nodes become unreachable.",
    "Point curr.next backward to prev, then move prev and curr one node forward.",
    "When curr reaches null, prev is the new head. The recursive version performs the same rewiring while the call stack unwinds.",
  ],
  guide: {
    why: {
      intro: "This is the foundation of in-place linked-list manipulation. It tests:",
      points: [
        "Can you update pointers without losing access to the rest of the list?",
        "Can you maintain a small, precise loop invariant: prev is reversed, curr is not?",
        "Can you express the same transformation recursively and reason about the call stack?",
      ],
      analogy:
        "Imagine walking along a one-way chain of hikers. Before each hiker turns around to point at the person behind them, you note who is still ahead. Then you advance using that saved note.",
    },
    what: {
      summary: "Reverse every next pointer so the original tail becomes the new head.",
      examples: [
        { text: "[1,2,3,4,5] → [5,4,3,2,1]", note: "all five links change direction" },
        { text: "[1,2] → [2,1]", note: "2 becomes the head and 1 becomes the tail" },
        { text: "[] → []", note: "there is nothing to rewire" },
      ],
    },
    how: {
      insight:
        "Key insight: split the list at curr. Everything before curr is already reversed and headed by prev; everything from curr onward is untouched. Save curr.next, reverse one link, then advance both pointers.",
    },
    pitfalls: [
      "Overwriting curr.next before saving it — that loses the untouched suffix of the list.",
      "Returning curr — the loop ends only after curr becomes null, so prev is the new head.",
      "Forgetting head.next = null in the recursive version — the original first link would create a cycle.",
      "Missing the recursive base case for an empty or single-node list.",
    ],
  },
  complexity: { time: "O(n)", space: "O(1) iterative; O(n) recursive call stack" },
  language: "typescript",
  code,
  inputs: [
    { name: "head", label: "head", type: "json", placeholder: "[1,2,3,4,5]" },
    { name: "approach", label: "approach", type: "string", placeholder: "iterative" },
  ],
  presets: [
    { label: "Example 1", values: { head: "[1,2,3,4,5]", approach: "iterative" } },
    { label: "Example 2", values: { head: "[1,2]", approach: "iterative" } },
    { label: "Empty list", values: { head: "[]", approach: "iterative" } },
    { label: "Single node", values: { head: "[42]", approach: "iterative" } },
    { label: "Recursive", values: { head: "[1,2,3,4,5]", approach: "recursive" } },
  ],
  trace(input) {
    const values = expectIntArray(input.head, "head", 40);
    if (values.some((value) => value < -5000 || value > 5000)) {
      throw new Error("Node values must be between -5000 and 5000, as in the problem constraints.");
    }
    const requestedApproach = input.approach ?? input.traceType;
    const approach = typeof requestedApproach === "string" ? requestedApproach.trim().toLowerCase() : "iterative";
    if (approach !== "iterative" && approach !== "recursive") {
      throw new Error('approach must be either "iterative" or "recursive".');
    }

    const t = new Tracer();
    const next: (number | null)[] = values.map((_, i) => (i + 1 < values.length ? i + 1 : null));

    const snapshot = (options: SnapshotOptions = {}): Viz[] => {
      const tones: Record<string, Tone> = {};
      for (let i = 0; i < values.length; i++) {
        tones[String(i)] = options.found?.has(i) ? "found" : options.active === i ? "active" : "muted";
      }
      const structures: Viz[] = [
        {
          kind: "linked-list",
          id: "list",
          label: "linked list — arrows are next pointers",
          nodes: values.map((value, i) => ({ id: String(i), value })),
          edges: next.flatMap((to, from) => (to === null ? [] : [{ from: String(from), to: String(to) }])),
          pointers: (options.pointers ?? []).map((pointer) => ({
            name: pointer.name,
            nodeId: pointer.index === null ? null : String(pointer.index),
            tone: pointer.tone,
          })),
          tones,
        },
      ];
      if (options.stack) {
        structures.push({ kind: "stack", id: "calls", label: "recursive call stack", items: options.stack.map((i) => `reverse(${values[i]})`), topTone: "active" });
      }
      if (options.vars) {
        structures.push({ kind: "vars", id: "vars", label: "variables", vars: options.vars, changed: options.changed });
      }
      return structures;
    };

    if (values.length === 0) {
      const line = approach === "iterative" ? 14 : 18;
      t.step(line, approach === "iterative" ? "curr starts as null, so return prev (also null)." : "head is null, so the recursive base case returns null.", snapshot({ vars: { answer: "[]" }, changed: ["answer"] }), true);
      return t.frames;
    }

    if (approach === "iterative") {
      let prev: number | null = null;
      let curr: number | null = 0;
      t.step(6, "Initialize prev to null. It is the head of the already-reversed prefix, which is empty.", snapshot({ pointers: [{ name: "prev", index: prev }, { name: "curr", index: curr, tone: "active" }], active: curr, vars: { reversed: "[]", remaining: `[${values.join(",")}]` } }));

      while (curr !== null) {
        t.step(8, `curr is ${values[curr]}, so reverse one more link.`, snapshot({ pointers: [{ name: "prev", index: prev }, { name: "curr", index: curr, tone: "active" }], active: curr }));
        const nextTemp: number | null = next[curr];
        t.step(9, `Save curr.next (${nextTemp === null ? "null" : values[nextTemp]}) before changing it.`, snapshot({ pointers: [{ name: "prev", index: prev }, { name: "curr", index: curr, tone: "active" }, { name: "nextTemp", index: nextTemp, tone: "compare" }], active: curr }));
        next[curr] = prev;
        t.step(10, `Redirect ${values[curr]}.next backward to ${prev === null ? "null" : values[prev]}.`, snapshot({ pointers: [{ name: "prev", index: prev }, { name: "curr", index: curr, tone: "active" }, { name: "nextTemp", index: nextTemp, tone: "compare" }], active: curr }));
        prev = curr;
        t.step(11, `Move prev to ${values[prev]}; the reversed prefix has grown by one node.`, snapshot({ pointers: [{ name: "prev", index: prev, tone: "found" }, { name: "curr", index: curr }, { name: "nextTemp", index: nextTemp, tone: "compare" }], active: curr }));
        curr = nextTemp;
        t.step(12, `Move curr to ${curr === null ? "null" : values[curr]} using the saved pointer.`, snapshot({ pointers: [{ name: "prev", index: prev, tone: "found" }, { name: "curr", index: curr, tone: "active" }], active: curr ?? undefined }));
      }

      const result = [...values].reverse();
      t.step(14, `curr is null. prev is the new head, so the answer is [${result.join(",")}].`, snapshot({ pointers: [{ name: "prev / head", index: prev, tone: "found" }, { name: "curr", index: null }], found: new Set(values.map((_, i) => i)), vars: { answer: `[${result.join(",")}]` }, changed: ["answer"] }), true);
      return t.frames;
    }

    const found = new Set<number>();
    const stack: number[] = [];
    const reverse = (head: number): number => {
      stack.push(head);
      t.step(18, `Check whether ${values[head]} is the empty-or-tail base case.`, snapshot({ pointers: [{ name: "head", index: head, tone: "active" }], active: head, stack: [...stack] }));
      if (next[head] === null) {
        found.add(head);
        t.step(18, `Base case: ${values[head]} is the tail, so it becomes the new head.`, snapshot({ pointers: [{ name: "newHead", index: head, tone: "found" }], active: head, found, stack: [...stack] }));
        stack.pop();
        return head;
      }

      const child = next[head] as number;
      t.step(19, `Recursive call: reverse the suffix starting at ${values[child]}.`, snapshot({ pointers: [{ name: "head", index: head }, { name: "head.next", index: child, tone: "active" }], active: child, stack: [...stack] }));
      const newHead = reverse(child);
      t.step(19, `The suffix is reversed. Resume the call for ${values[head]}.`, snapshot({ pointers: [{ name: "head", index: head, tone: "active" }, { name: "newHead", index: newHead, tone: "found" }], active: head, found, stack: [...stack] }));
      next[child] = head;
      t.step(20, `Unwinding: make ${values[child]}.next point back to ${values[head]}.`, snapshot({ pointers: [{ name: "head", index: head, tone: "active" }, { name: "newHead", index: newHead, tone: "found" }], active: head, found, stack: [...stack] }));
      next[head] = null;
      found.add(head);
      t.step(21, `Clear the original forward pointer from ${values[head]} so it cannot form a cycle.`, snapshot({ pointers: [{ name: "head", index: head }, { name: "newHead", index: newHead, tone: "found" }], active: head, found, stack: [...stack] }));
      stack.pop();
      return newHead;
    };

    const newHead = reverse(0);
    const result = [...values].reverse();
    t.step(22, `Recursive reversal complete. All calls return the new head, ${values[newHead]}, giving [${result.join(",")}].`, snapshot({ pointers: [{ name: "newHead", index: newHead, tone: "found" }], found: new Set(values.map((_, i) => i)), vars: { answer: `[${result.join(",")}]` }, changed: ["answer"] }), true);
    return t.frames;
  },
};
