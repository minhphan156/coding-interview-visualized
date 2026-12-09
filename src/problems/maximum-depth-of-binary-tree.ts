import { Tracer } from "@/lib/viz/tracer";
import type { Problem, Tone, Viz } from "@/lib/viz/types";

const code = `class TreeNode {
  constructor(public val = 0, public left: TreeNode | null = null, public right: TreeNode | null = null) {}
}

function maxDepth(root: TreeNode | null): number {
  if (!root) return 0;
  return 1 + Math.max(maxDepth(root.left), maxDepth(root.right));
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
  if (!Array.isArray(input) || !input.every((v) => v === null || Number.isInteger(v))) {
    throw new Error("root must be a level-order array of integers and nulls, e.g. [3,9,20,null,null,15,7].");
  }
  if (input.length > 15) throw new Error("root can have at most 15 entries here so the tree fits.");
  if (input.some((v) => v !== null && Math.abs(v as number) > 100)) {
    throw new Error("Node values must be between -100 and 100, as in the problem constraints.");
  }
  return input as (number | null)[];
}

function buildTree(values: (number | null)[]): Node | null {
  if (values.length === 0 || values[0] === null) return null;
  const root: Node = { id: "0", val: values[0], left: null, right: null, row: 0, col: 0 };
  const queue: Node[] = [root];
  let i = 1;
  while (queue.length > 0 && i < values.length) {
    const node = queue.shift() as Node;
    for (const side of ["left", "right"] as const) {
      if (i >= values.length) break;
      const v = values[i];
      if (v !== null) {
        const child: Node = { id: String(i), val: v, left: null, right: null, row: node.row + 1, col: 0 };
        node[side] = child;
        queue.push(child);
      }
      i++;
    }
  }
  // In-order index as the column keeps subtrees side by side with no overlaps.
  let nextCol = 0;
  const inorder = (node: Node | null): void => {
    if (!node) return;
    inorder(node.left);
    node.col = nextCol++;
    inorder(node.right);
  };
  inorder(root);
  return root;
}

function collect(root: Node | null): { nodes: Node[]; edges: { from: string; to: string }[] } {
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

export const maximumDepthOfBinaryTree: Problem = {
  slug: "maximum-depth-of-binary-tree",
  number: 104,
  title: "Maximum Depth of Binary Tree",
  difficulty: "Easy",
  pattern: "Tree DFS (recursion)",
  tags: ["Tree", "Depth-First Search", "Breadth-First Search", "Binary Tree"],
  description: [
    "Given the root of a binary tree, return its maximum depth.",
    "A binary tree's maximum depth is the number of nodes along the longest path from the root node down to the farthest leaf node.",
  ],
  examples: [
    { input: "root = [3,9,20,null,null,15,7]", output: "3" },
    { input: "root = [1,null,2]", output: "2" },
  ],
  constraints: ["The number of nodes in the tree is in the range [0, 10⁴].", "-100 <= Node.val <= 100"],
  keyIdeas: [
    "The depth of a tree is 1 + the depth of its deeper subtree — the same question, asked about a smaller tree. That's recursion.",
    "An empty tree has depth 0. That's the base case, and it's also what a leaf's missing children return.",
    "Each call asks both children for their depths, takes the larger one, and adds 1 for itself.",
    "The answer bubbles up from the leaves: leaves return 1, their parents return 2, and the root returns the height of the whole tree.",
  ],
  guide: {
    why: {
      intro: "This is the foundation for almost every tree problem. It tests:",
      points: [
        "Can you think recursively — define the answer for a node in terms of the answers for its children?",
        "Can you name the base case? Without maxDepth(null) = 0, the recursion never stops.",
        "Can you trust the recursive calls and combine their results, instead of trying to track depth globally?",
      ],
      analogy: "Think of asking each manager: 'how many layers are below you?' Each one asks their own reports and answers 1 + the biggest answer they heard. The CEO's answer is the depth of the whole org chart.",
    },
    what: {
      summary: "Count the nodes on the longest root-to-leaf path.",
      examples: [
        { text: "[3,9,20,null,null,15,7] → 3", note: "longest path 3 → 20 → 15 (or 7): 3 nodes" },
        { text: "[1,null,2] → 2", note: "path 1 → 2: 2 nodes" },
        { text: "[] → 0", note: "an empty tree has no nodes" },
      ],
    },
    how: {
      insight:
        "Key insight: maxDepth(node) = 1 + max(maxDepth(node.left), maxDepth(node.right)), with maxDepth(null) = 0. Solve the two smaller subtrees, take the deeper one, add yourself. The recursion visits every node once.",
    },
    pitfalls: [
      "Counting edges instead of nodes — a single-node tree has depth 1, not 0. The +1 per call counts the node itself.",
      "Forgetting the base case, or returning 1 for null — that adds a phantom level under every leaf.",
      "Taking the sum or the minimum of the two subtrees — the longest path goes through only one side, so it's the maximum.",
    ],
  },
  complexity: { time: "O(n)", space: "O(h) — recursion stack, h = height (O(n) worst case, O(log n) if balanced)" },
  language: "typescript",
  code,
  inputs: [{ name: "root", label: "root (level order)", type: "json", placeholder: "[3,9,20,null,null,15,7]" }],
  presets: [
    { label: "Example 1", values: { root: "[3,9,20,null,null,15,7]" } },
    { label: "Example 2", values: { root: "[1,null,2]" } },
    { label: "Empty tree", values: { root: "[]" } },
    { label: "Skewed right", values: { root: "[1,null,2,null,3]" } },
  ],
  trace(input) {
    const values = parseLevelOrder(input.root);
    const root = buildTree(values);
    const { nodes, edges } = collect(root);
    const t = new Tracer();
    const state = new Map<string, Tone>();

    const snapshot = (activeId: string | undefined, vars: Record<string, number | string>, changed: string[] = []): Viz[] => {
      const tones: Record<string, Tone> = {};
      for (const [id, tone] of state) tones[id] = tone;
      return [
        {
          kind: "tree",
          id: "tree",
          label: "binary tree",
          nodes: nodes.map((n) => ({ id: n.id, value: n.val, row: n.row, col: n.col })),
          edges,
          tones,
          activeId,
        },
        { kind: "vars", id: "vars", label: "variables", vars, changed },
      ];
    };

    if (!root) {
      t.step(6, "root is null, so the base case returns 0. An empty tree has depth 0.", snapshot(undefined, { root: "null", depth: 0 }, ["depth"]), true);
      return t.frames;
    }

    const longestPath = new Set<string>();

    const walk = (node: Node | null, side: string): { depth: number; path: Node[] } => {
      if (!node) {
        t.step(6, `maxDepth(null) — the ${side} child is missing, so the base case returns 0.`, snapshot(undefined, { call: "maxDepth(null)", returns: 0 }, ["returns"]));
        return { depth: 0, path: [] };
      }
      state.set(node.id, "active");
      t.step(
        5,
        `maxDepth(${node.val}) — ask both subtrees how deep they are.`,
        snapshot(node.id, { call: `maxDepth(${node.val})`, node: node.val }, ["call"]),
      );
      const left = walk(node.left, "left");
      const right = walk(node.right, "right");
      const depth = 1 + Math.max(left.depth, right.depth);
      const path = [node, ...(left.depth >= right.depth ? left.path : right.path)];
      state.set(node.id, "visited");
      t.step(
        7,
        `Node ${node.val}: left returned ${left.depth}, right returned ${right.depth}. Take the larger and add 1 for this node: 1 + ${Math.max(left.depth, right.depth)} = ${depth}.`,
        snapshot(node.id, { node: node.val, leftDepth: left.depth, rightDepth: right.depth, returns: depth }, ["returns"]),
      );
      return { depth, path };
    };

    const result = walk(root, "root");
    for (const node of result.path) longestPath.add(node.id);
    for (const id of longestPath) state.set(id, "found");
    t.step(
      7,
      `The root returns ${result.depth}. The longest root-to-leaf path is ${result.path.map((n) => n.val).join(" → ")} — ${result.depth} nodes.`,
      snapshot(undefined, { answer: result.depth }, ["answer"]),
      true,
    );
    return t.frames;
  },
};
