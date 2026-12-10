import { Tracer } from "@/lib/viz/tracer";
import type { Problem, Tone, Viz } from "@/lib/viz/types";

const code = `class TreeNode {
  constructor(public val = 0, public left: TreeNode | null = null, public right: TreeNode | null = null) {}
}

function searchBST(root: TreeNode | null, val: number): TreeNode | null {
  if (!root || root.val === val) return root;
  return val < root.val
    ? searchBST(root.left, val)
    : searchBST(root.right, val);
}`;

type Node = {
  id: string;
  val: number;
  left: Node | null;
  right: Node | null;
  row: number;
  col: number;
};

function parseLevelOrder(input: unknown): (number | null)[] {
  if (!Array.isArray(input) || input.length === 0 || !input.every((value) => value === null || Number.isInteger(value))) {
    throw new Error("root must be a non-empty level-order array of integers and nulls, e.g. [4,2,7,1,3].");
  }
  if (input.length > 31) throw new Error("root can have at most 31 entries here so the tree fits.");
  if (input[0] === null || input.some((value) => value !== null && (value < 1 || value > 10_000_000))) {
    throw new Error("Node values must be between 1 and 10⁷, as in the problem constraints.");
  }
  return input as (number | null)[];
}

function buildTree(values: (number | null)[]): Node {
  const root: Node = { id: "0", val: values[0] as number, left: null, right: null, row: 0, col: 0 };
  const queue: Node[] = [root];
  let i = 1;
  while (queue.length > 0 && i < values.length) {
    const node = queue.shift() as Node;
    for (const side of ["left", "right"] as const) {
      if (i >= values.length) break;
      const value = values[i];
      if (value !== null) {
        const child: Node = { id: String(i), val: value, left: null, right: null, row: node.row + 1, col: 0 };
        node[side] = child;
        queue.push(child);
      }
      i++;
    }
  }

  let nextCol = 0;
  const position = (node: Node | null): void => {
    if (!node) return;
    position(node.left);
    node.col = nextCol++;
    position(node.right);
  };
  position(root);
  return root;
}

function assertBst(root: Node): void {
  const check = (node: Node | null, low: number, high: number): void => {
    if (!node) return;
    if (node.val <= low || node.val >= high) {
      throw new Error("root must satisfy the binary search tree ordering property.");
    }
    check(node.left, low, node.val);
    check(node.right, node.val, high);
  };
  check(root, Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY);
}

function collect(root: Node): { nodes: Node[]; edges: { from: string; to: string }[] } {
  const nodes: Node[] = [];
  const edges: { from: string; to: string }[] = [];
  const walk = (node: Node | null): void => {
    if (!node) return;
    nodes.push(node);
    if (node.left) edges.push({ from: node.id, to: node.left.id });
    if (node.right) edges.push({ from: node.id, to: node.right.id });
    walk(node.left);
    walk(node.right);
  };
  walk(root);
  return { nodes, edges };
}

function subtreeValues(root: Node): (number | null)[] {
  const result: (number | null)[] = [];
  const queue: (Node | null)[] = [root];
  while (queue.length > 0) {
    const node = queue.shift() as Node | null;
    if (!node) {
      result.push(null);
      continue;
    }
    result.push(node.val);
    queue.push(node.left, node.right);
  }
  while (result.at(-1) === null) result.pop();
  return result;
}

export const searchInABinarySearchTree: Problem = {
  slug: "search-in-a-binary-search-tree",
  number: 700,
  title: "Search in a Binary Search Tree",
  difficulty: "Easy",
  pattern: "Binary Search Tree search",
  tags: ["Tree", "Binary Search Tree", "Binary Tree"],
  description: [
    "You are given the root of a binary search tree (BST) and an integer val.",
    "Find the node in the BST that the node's value equals val and return the subtree rooted with that node. If such a node does not exist, return null.",
  ],
  examples: [
    { input: "root = [4,2,7,1,3], val = 2", output: "[2,1,3]" },
    { input: "root = [4,2,7,1,3], val = 5", output: "[]" },
  ],
  constraints: [
    "The number of nodes in the tree is in the range [1, 5000].",
    "1 <= Node.val <= 10⁷",
    "root is a binary search tree.",
    "1 <= val <= 10⁷",
  ],
  keyIdeas: [
    "A BST keeps every smaller value in the left subtree and every larger value in the right subtree.",
    "Compare val with the current node. Equality finishes the search; a smaller val goes left; a larger val goes right.",
    "Discarding one entire subtree at each step makes the search O(h), where h is the tree height.",
  ],
  guide: {
    why: {
      intro: "This problem tests whether you use the BST invariant instead of treating the structure as an ordinary binary tree:",
      points: [
        "Can you choose exactly one subtree after each comparison?",
        "Can you stop at both successful and unsuccessful base cases?",
        "Can you return the matched node itself, which represents the whole requested subtree?",
      ],
      analogy:
        "It works like looking up a word in a dictionary: compare with the current entry, then keep only the earlier or later half. You never need to scan both directions.",
    },
    what: {
      summary: "Find val in a BST and return the entire subtree rooted at that node, or null if it is absent.",
      examples: [
        { text: "[4,2,7,1,3], val = 2 → [2,1,3]", note: "node 2 is found, so return it with both children" },
        { text: "[4,2,7,1,3], val = 5 → []", note: "the search reaches a missing child" },
      ],
    },
    how: {
      insight:
        "Key insight: the comparison tells you which half can still contain val. Return immediately on null or equality; otherwise recurse left for a smaller target and right for a larger target.",
    },
    pitfalls: [
      "Searching both children — that ignores the BST ordering and turns the solution into O(n).",
      "Returning only the matched value — the problem asks for the node, which carries its whole subtree.",
      "Reversing the direction — smaller targets go left; larger targets go right.",
      "Forgetting the null base case when the target is absent.",
    ],
  },
  complexity: { time: "O(h) — O(log n) balanced, O(n) worst case", space: "O(h) recursive call stack" },
  language: "typescript",
  code,
  inputs: [
    { name: "root", label: "root (level order)", type: "json", placeholder: "[4,2,7,1,3]" },
    { name: "val", label: "val", type: "json", placeholder: "2" },
  ],
  presets: [
    { label: "Example 1", values: { root: "[4,2,7,1,3]", val: "2" } },
    { label: "Example 2", values: { root: "[4,2,7,1,3]", val: "5" } },
    { label: "Find root", values: { root: "[4,2,7,1,3]", val: "4" } },
    { label: "Skewed tree", values: { root: "[1,null,2,null,3,null,4]", val: "4" } },
  ],
  trace(input) {
    const values = parseLevelOrder(input.root);
    if (!Number.isInteger(input.val) || (input.val as number) < 1 || (input.val as number) > 10_000_000) {
      throw new Error("val must be an integer between 1 and 10⁷.");
    }
    const target = input.val as number;
    const root = buildTree(values);
    assertBst(root);
    const { nodes, edges } = collect(root);
    const tones = new Map<string, Tone>();
    const t = new Tracer();

    const snapshot = (activeId: string | undefined, vars: Record<string, number | string>, changed: string[] = []): Viz[] => {
      return [
        {
          kind: "tree",
          id: "tree",
          label: "binary search tree",
          nodes: nodes.map((node) => ({ id: node.id, value: node.val, row: node.row, col: node.col })),
          edges,
          tones: Object.fromEntries(tones),
          activeId,
        },
        { kind: "vars", id: "vars", label: "variables", vars, changed },
      ];
    };

    const markSubtree = (node: Node | null): void => {
      if (!node) return;
      tones.set(node.id, "found");
      markSubtree(node.left);
      markSubtree(node.right);
    };

    const search = (node: Node | null): Node | null => {
      if (!node) {
        t.step(6, `Reached null, so ${target} is not in the BST.`, snapshot(undefined, { root: "null", val: target, returns: "null" }, ["returns"]));
        return null;
      }

      tones.set(node.id, "active");
      t.step(6, `Compare the target ${target} with the current node ${node.val}.`, snapshot(node.id, { root: node.val, val: target }, ["root"]));
      if (node.val === target) {
        markSubtree(node);
        const answer = subtreeValues(node);
        t.step(6, `${target} matches this node. Return the subtree [${answer.map((value) => value ?? "null").join(",")}].`, snapshot(node.id, { root: node.val, val: target, answer: `[${answer.map((value) => value ?? "null").join(",")}]` }, ["answer"]), true);
        return node;
      }

      tones.set(node.id, "visited");
      if (target < node.val) {
        t.step(8, `${target} < ${node.val}, so only the left subtree can contain it.`, snapshot(node.id, { root: node.val, val: target, direction: "left" }, ["direction"]));
        return search(node.left);
      }
      t.step(9, `${target} > ${node.val}, so only the right subtree can contain it.`, snapshot(node.id, { root: node.val, val: target, direction: "right" }, ["direction"]));
      return search(node.right);
    };

    const result = search(root);
    if (!result) {
      t.step(6, `${target} was not found. Return null, displayed as [].`, snapshot(undefined, { val: target, answer: "[]" }, ["answer"]), true);
    }
    return t.frames;
  },
};
