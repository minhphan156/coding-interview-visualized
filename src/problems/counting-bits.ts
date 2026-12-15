import { Tracer, expectInt } from "@/lib/viz/tracer";
import type { Problem, Tone, Viz } from "@/lib/viz/types";

const code = `function countBits(n: number): number[] {
  const ans: number[] = new Array(n + 1).fill(0);
  for (let i = 1; i <= n; i++) {
    ans[i] = ans[i >> 1] + (i & 1);
  }
  return ans;
}`;

export const countingBits: Problem = {
  slug: "counting-bits",
  number: 338,
  title: "Counting Bits",
  difficulty: "Easy",
  pattern: "Dynamic programming + bit manipulation",
  tags: ["Dynamic Programming", "Bit Manipulation"],
  description: [
    "Given an integer n, return an array ans of length n + 1 such that for each i (0 <= i <= n), ans[i] is the number of 1's in the binary representation of i.",
    "Do not solve it with built-in functions (i.e., like __builtin_popcount in C++).",
  ],
  examples: [
    {
      input: "const n: number = 2;",
      output: "[0,1,1]",
      explanation: "0 --> 0\n1 --> 1\n2 --> 10",
    },
    {
      input: "const n: number = 5;",
      output: "[0,1,1,2,1,2]",
      explanation: "0 --> 0\n1 --> 1\n2 --> 10\n3 --> 11\n4 --> 100\n5 --> 101",
    },
  ],
  constraints: ["0 <= n <= 10^5"],
  followUp:
    "It is very easy to come up with a solution with a runtime of O(n log n). Can you do it in linear time O(n) and possibly in a single pass?",
  keyIdeas: [
    "Counting the 1 bits of every number from scratch repeats work: the bits of i are mostly the bits of a smaller number you already counted.",
    "i >> 1 drops the last binary digit of i, so ans[i >> 1] is the count of 1's in everything except that last digit — and i >> 1 < i, so it is already computed.",
    "i & 1 is that last digit itself: 1 when i is odd, 0 when i is even.",
    "So ans[i] = ans[i >> 1] + (i & 1). One pass, one addition per number: O(n) time.",
    "ans[0] = 0 is the base case — 0 in binary is just \"0\", with no 1's.",
  ],
  guide: {
    why: {
      intro: "This is the foundation for combining Dynamic Programming with Bit Manipulation. It tests:",
      points: [
        "Can you spot that a bigger answer is built from a smaller one you already have, instead of recounting from scratch?",
        "Do you know the two bit moves cold: i >> 1 drops the last bit, i & 1 reads it?",
        "The same reuse shows up anywhere answers overlap — memoization and DP tables are this idea at larger scale.",
      ],
      analogy:
        "Think of counting the lit windows in each house on a street where every house is the previous pattern shifted over, plus maybe one new window. You never recount the whole house — you take the known count and add the one new window if it's lit.",
    },
    what: {
      summary: "Return ans[0..n] where ans[i] is how many 1 bits i has in binary — without any built-in popcount.",
      examples: [
        { text: "n = 2 → [0,1,1]", note: "0=0, 1=1, 2=10" },
        { text: "n = 5 → [0,1,1,2,1,2]", note: "3=11 has two 1's, 4=100 has one, 5=101 has two" },
      ],
    },
    how: {
      insight:
        "Key insight: ans[i] = ans[i >> 1] + (i & 1). Shifting right drops the last bit, and that smaller number's count is already in the table; then add the dropped bit back if it was a 1. Fill the table left to right in a single O(n) pass.",
    },
    pitfalls: [
      "Counting bits for each i with an inner while loop — correct, but O(n log n); the follow-up asks for the single-pass DP.",
      "Using a built-in popcount (or i.toString(2) and counting characters) — the problem explicitly bans built-ins, and it hides the reuse.",
      "Forgetting ans has length n + 1, not n — index 0 is part of the answer.",
      "Reading i & 1 as 'i is even' — it's 1 exactly when i is odd, which is when the last bit contributes.",
    ],
  },
  complexity: { time: "O(n)", space: "O(n) for the answer array" },
  language: "typescript",
  code,
  inputs: [{ name: "n", label: "n", type: "json", placeholder: "5" }],
  presets: [
    { label: "Example 1", values: { n: "2" } },
    { label: "Example 2", values: { n: "5" } },
    { label: "n = 0", values: { n: "0" } },
    { label: "Up to 10", values: { n: "10" } },
  ],
  trace(input) {
    const n = expectInt(input.n, "n");
    if (n < 0 || n > 31) {
      throw new Error("n must be between 0 and 31 here so the array fits on screen (the real problem allows up to 10^5).");
    }
    const tracer = new Tracer();
    const ans: number[] = new Array(n + 1).fill(0);
    let filled = 0; // ans[0..filled] are final
    let i: number | undefined;

    const snapshot = (done = false): Viz[] => {
      const tones: Record<number, Tone> = {};
      for (let j = 0; j <= filled; j++) tones[j] = "visited";
      if (!done && i !== undefined) {
        tones[i >> 1] = "compare";
        tones[i] = "active";
      }
      if (done) {
        for (let j = 0; j <= n; j++) tones[j] = "found";
      }
      const pointers =
        !done && i !== undefined
          ? [
              { name: "i >> 1", index: i >> 1, tone: "compare" as Tone },
              { name: "i", index: i, tone: "active" as Tone },
            ]
          : [];
      return [
        {
          kind: "array",
          id: "numbers",
          label: "i  (the number)",
          values: Array.from({ length: n + 1 }, (_, j) => j),
          tones: i !== undefined && !done ? { [i]: "active" as Tone } : {},
          pointers: i !== undefined && !done ? [{ name: "i", index: i, tone: "active" as Tone }] : [],
        },
        {
          kind: "array",
          id: "ans",
          label: "ans  (count of 1 bits, filled left to right)",
          values: ans.map((v, j) => (j <= filled ? v : "?")),
          tones,
          pointers,
        },
        {
          kind: "vars",
          id: "vars",
          label: "variables",
          vars: {
            n,
            ...(i !== undefined
              ? { i, "i in binary": i.toString(2), "i >> 1": i >> 1, "i & 1": i & 1 }
              : {}),
          },
        },
      ];
    };

    tracer.step(
      2,
      `ans has length n + 1 = ${n + 1}, all zeros to start. ans[0] = 0 is already final: 0 in binary is "0", with no 1's.`,
      snapshot(),
    );

    for (i = 1; i <= n; i++) {
      const half = i >> 1;
      const lastBit = i & 1;
      tracer.step(
        3,
        `i = ${i} (binary ${i.toString(2)}). i >> 1 = ${half} drops the last bit, and ans[${half}] = ${ans[half]} is already computed.`,
        snapshot(),
      );
      ans[i] = ans[half] + lastBit;
      filled = i;
      tracer.step(
        4,
        `ans[${i}] = ans[${half}] + (${i} & 1) = ${ans[half]} + ${lastBit} = ${ans[i]}. ${lastBit === 1 ? `${i} is odd, so its last bit adds one more 1.` : `${i} is even, so its last bit adds nothing.`}`,
        snapshot(),
      );
    }

    i = undefined;
    tracer.step(
      3,
      n === 0
        ? "i starts at 1, which is already past n = 0, so the loop never runs. ans[0] = 0 is the whole answer."
        : `i = ${n + 1} is past n = ${n}, so the loop stops. Every entry is filled.`,
      snapshot(),
    );
    tracer.step(6, `Return ans = [${ans.join(",")}].`, snapshot(true), true);
    return tracer.frames;
  },
};
