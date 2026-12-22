import { Tracer, expectInt } from "@/lib/viz/tracer";
import type { Problem, Tone, Viz } from "@/lib/viz/types";

const code = `function tribonacci(n: number): number {
  if (n === 0) return 0;
  if (n <= 2) return 1;
  let a = 0;
  let b = 1;
  let c = 1;
  for (let i = 3; i <= n; i++) {
    const next = a + b + c;
    a = b;
    b = c;
    c = next;
  }
  return c;
}`;

export const nThTribonacciNumber: Problem = {
  slug: "n-th-tribonacci-number",
  number: 1137,
  title: "N-th Tribonacci Number",
  difficulty: "Easy",
  pattern: "Dynamic Programming",
  tags: ["Math", "Dynamic Programming", "Memoization"],
  description: [
    "The Tribonacci sequence starts with T0 = 0, T1 = 1, and T2 = 1.",
    "Each later term is the sum of the previous three terms: Tn = T(n-1) + T(n-2) + T(n-3) for n >= 3.",
    "Given an integer n, return Tn.",
  ],
  examples: [
    {
      input: "const n: number = 4;",
      output: "4",
      explanation: "T3 = 0 + 1 + 1 = 2, T4 = 1 + 1 + 2 = 4",
    },
    {
      input: "const n: number = 25;",
      output: "1389537",
    },
  ],
  constraints: ["0 <= n <= 37", "The answer is guaranteed to fit in a 32-bit integer."],
  keyIdeas: [
    "T0, T1, and T2 are given. Every later term is just the sum of the three terms before it.",
    "A naive recursive call asks for the same smaller terms over and over, so the work grows exponentially.",
    "Walk forward instead: start from T0, T1, T2 and compute T3, then T4, and so on. Each term is computed once.",
    "You only ever need the last three values, so three variables are enough. Extra space stays constant.",
  ],
  guide: {
    why: {
      intro:
        "This problem trains you to replace repeated work with a forward loop. It tests:",
      points: [
        "Can you see that naive recursion recomputes the same Tribonacci values over and over, which is exponential?",
        "Can you compute each value once, walking from the known start up to n?",
        "Can you keep only the last three scores, instead of storing the whole sequence?",
      ],
      analogy:
        "Keep only the last three scores on a whiteboard. To get the next score, add those three, then erase the oldest and write the new one. You never need the earlier scores again.",
    },
    what: {
      summary: "Return Tn, where T0 = 0, T1 = 1, T2 = 1, and each later term is the sum of the previous three.",
      examples: [
        { text: "n = 4 → 4", note: "T3 = 0 + 1 + 1 = 2, then T4 = 1 + 1 + 2 = 4" },
        { text: "n = 25 → 1389537", note: "Keep adding the last three terms until T25" },
      ],
    },
    how: {
      insight:
        "Compute next = a + b + c BEFORE changing anything. Then slide the window one step: a = b, b = c, c = next. After the loop, c is the newest value, Tn. Extra space is constant.",
    },
    pitfalls: [
      "Naive recursion recomputes the same values over and over, so the running time is exponential.",
      "Mixing up the base cases: T0 = 0, T1 = 1, T2 = 1. n = 0 returns 0; n = 1 or n = 2 returns 1.",
      "The loop must run i = 3 through n inclusive. Starting at 2 or stopping at n - 1 is off by one.",
      "Overwrite a predecessor before computing the sum and the three added values are wrong. Always compute next first, then slide a, then b, then c.",
    ],
  },
  complexity: { time: "O(n)", space: "O(1)" },
  language: "typescript",
  code,
  inputs: [{ name: "n", label: "n", type: "json", placeholder: "4" }],
  presets: [
    { label: "Example 1", values: { n: "4" } },
    { label: "Example 2", values: { n: "25" } },
    { label: "n = 0", values: { n: "0" } },
    { label: "n = 1", values: { n: "1" } },
    { label: "n = 2", values: { n: "2" } },
  ],
  trace(input) {
    const n = expectInt(input.n, "n");
    if (n < 0 || n > 37) {
      throw new Error("n must be between 0 and 37.");
    }

    const tracer = new Tracer();
    const window = [0, 1, 1];
    let aIndex = 0;

    const windowLabel = (): string =>
      `last three values  [a, b, c] hold T${aIndex}, T${aIndex + 1}, T${aIndex + 2}`;

    const pointers = (tones?: { a?: Tone; b?: Tone; c?: Tone }) => [
      { name: "a", index: 0, tone: tones?.a },
      { name: "b", index: 1, tone: tones?.b },
      { name: "c", index: 2, tone: tones?.c },
    ];

    const snapshot = (opts: {
      vars: Record<string, number>;
      tones?: Record<number, Tone>;
      pointerTones?: { a?: Tone; b?: Tone; c?: Tone };
    }): Viz[] => [
      {
        kind: "array",
        id: "window",
        label: windowLabel(),
        values: [...window],
        tones: opts.tones ?? {},
        pointers: pointers(opts.pointerTones),
      },
      {
        kind: "vars",
        id: "vars",
        label: "variables",
        vars: opts.vars,
      },
    ];

    if (n === 0) {
      tracer.step(
        2,
        "n is 0, so return T0 = 0.",
        snapshot({ vars: { n, result: 0 } }),
        true,
      );
      return tracer.frames;
    }
    if (n <= 2) {
      tracer.step(
        3,
        `n is ${n}, so return T${n} = 1.`,
        snapshot({ vars: { n, result: 1 } }),
        true,
      );
      return tracer.frames;
    }

    tracer.step(
      6,
      "Start with a = T0 = 0, b = T1 = 1, c = T2 = 1.",
      snapshot({ vars: { n, a: window[0], b: window[1], c: window[2] } }),
    );

    for (let i = 3; i <= n; i++) {
      const a = window[0];
      const b = window[1];
      const c = window[2];
      const next = a + b + c;
      tracer.step(
        8,
        `next = T${i - 3} + T${i - 2} + T${i - 1} = ${a} + ${b} + ${c} = ${next}.`,
        snapshot({
          vars: { n, i, a, b, c, next },
          tones: { 0: "compare", 1: "compare", 2: "active" },
          pointerTones: { a: "compare", b: "compare", c: "active" },
        }),
      );
      window[0] = b;
      window[1] = c;
      window[2] = next;
      aIndex = i - 2;
      tracer.step(
        11,
        `Slide the window one step. Now a = ${window[0]}, b = ${window[1]}, c = ${window[2]} (T${i}).`,
        snapshot({
          vars: { n, i, a: window[0], b: window[1], c: window[2] },
          tones: { 2: "active" },
          pointerTones: { c: "active" },
        }),
      );
    }

    tracer.step(
      13,
      `Return c = ${window[2]}. That is T${n}.`,
      snapshot({
        vars: { n, result: window[2], c: window[2] },
        tones: { 2: "found" },
        pointerTones: { c: "found" },
      }),
      true,
    );
    return tracer.frames;
  },
};
