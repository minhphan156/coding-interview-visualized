import { Tracer, expectInt, expectIntArray } from "@/lib/viz/tracer";
import type { Problem, Viz } from "@/lib/viz/types";

const code = `function twoSum(nums: number[], target: number): number[] {
  const seen = new Map<number, number>();
  for (let i = 0; i < nums.length; i++) {
    const num = nums[i];
    const need = target - num;
    if (seen.has(need)) {
      return [seen.get(need)!, i];
    }
    seen.set(num, i);
  }
  return [];
}`;

export const twoSum: Problem = {
  slug: "two-sum",
  number: 1,
  title: "Two Sum",
  difficulty: "Easy",
  pattern: "Hash map lookup",
  tags: ["Array", "Hash Table"],
  description: [
    "Given an array of integers nums and an integer target, return the indices of the two numbers that add up to target.",
    "Each input has exactly one solution, and you may not use the same element twice.",
    "You can return the answer in any order.",
  ],
  examples: [
    {
      input: "nums = [2,7,11,15]\ntarget = 9",
      output: "[0,1]",
      explanation: "The sum of nums[0] and nums[1] is 2 + 7 = 9, which equals the target. Therefore, the indices [0, 1] are returned.",
    },
    {
      input: "nums = [3,2,4]\ntarget = 6",
      output: "[1,2]",
      explanation: "The sum of nums[1] and nums[2] is 2 + 4 = 6, which equals the target. Therefore, the indices [1, 2] are returned.",
    },
    {
      input: "nums = [3,3]\ntarget = 6",
      output: "[0,1]",
      explanation: "The sum of nums[0] and nums[1] is 3 + 3 = 6, which equals the target. Therefore, the indices [0, 1] are returned.",
    },
  ],
  constraints: [
    "2 <= nums.length <= 10⁴",
    "-10⁹ <= nums[i] <= 10⁹",
    "-10⁹ <= target <= 10⁹",
    "Only one valid answer exists.",
  ],
  followUp: "Can you come up with an algorithm that is less than O(n²) time complexity?",
  keyIdeas: [
    "For each number, the partner you need is target − num.",
    "Remember every number you've passed in a hash map of value → index.",
    "Check the map before inserting, so an element never pairs with itself.",
    "One pass and O(1) lookups give O(n) instead of the O(n²) brute force.",
  ],
  guide: {
    why: {
      intro: "This is the foundation for the Hash Map pattern: trading memory for speed. It tests:",
      points: [
        "Can you see that brute force checks every pair in O(n²)?",
        "Can you turn \"find a partner\" into an O(1) lookup?",
        "Can you avoid pairing an element with itself?",
      ],
      analogy: "Think of a party guest list: each arrival checks the list for the partner they need, then writes their own name down. A shopping app could use the same pair lookup to find two item prices that exactly match a gift-card budget, helping a shopper find a matching pair.",
    },
    what: {
      summary: "Return the indices of the two numbers that add up to target.",
      examples: [
        {
          text: "[2,7,11,15], target 9 → [0,1]",
          note: "2 + 7 = 9",
        },
        {
          text: "[3,2,4], target 6 → [1,2]",
          note: "not [0,0]: 3 can't use itself",
        },
        {
          text: "[3,3], target 6 → [0,1]",
          note: "same value, different indices",
        },
      ],
    },
    how: {
      insight: "Key insight: for each num, the partner you need is target − num. Keep a map of value → index for everything you've seen, and check the map before inserting the current number.",
    },
    pitfalls: [
      "Inserting before checking — with [3,2,4] and target 6, the 3 matches itself and you return [0,0].",
      "Returning the values instead of their indices.",
    ],
  },
  complexity: { time: "O(n)", space: "O(n)" },
  language: "typescript",
  code,
  inputs: [
    { name: "nums", label: "nums", type: "json", placeholder: "[2,7,11,15]" },
    { name: "target", label: "target", type: "json", placeholder: "9" },
  ],
  presets: [
    { label: "Example 1", values: { nums: "[2,7,11,15]", target: "9" } },
    { label: "Example 2", values: { nums: "[3,2,4]", target: "6" } },
    { label: "Example 3", values: { nums: "[3,3]", target: "6" } },
    { label: "Late match", values: { nums: "[1,5,8,3,9,4,6]", target: "10" } },
  ],
  trace(input) {
    const nums = expectIntArray(input.nums, "nums");
    const target = expectInt(input.target, "target");
    const t = new Tracer();
    const seen = new Map<number, number>();

    const snapshot = (
      vars: Record<string, number | string | null>,
      opts: { i?: number; tones?: Record<number, "active" | "found" | "compare">; mapTone?: Record<string, "found" | "active">; changed?: string[] } = {},
    ): Viz[] => [
      {
        kind: "array",
        id: "nums",
        label: "nums",
        values: nums,
        pointers: opts.i === undefined ? [] : [{ name: "i", index: opts.i, tone: "active" }],
        tones: opts.tones,
      },
      {
        kind: "map",
        id: "seen",
        label: "seen  (value → index)",
        entries: [...seen.entries()],
        tones: opts.mapTone,
      },
      { kind: "vars", id: "vars", label: "variables", vars: { target, ...vars }, changed: opts.changed },
    ];

    t.step(2, "Start with an empty map of numbers we've already seen.", snapshot({}));
    for (let i = 0; i < nums.length; i++) {
      const num = nums[i];
      t.step(3, `Look at nums[${i}] = ${num}.`, snapshot({ i, num }, { i, tones: { [i]: "active" }, changed: ["i", "num"] }));
      const need = target - num;
      t.step(5, `We need ${target} − ${num} = ${need} to reach the target.`, snapshot({ i, num, need }, { i, tones: { [i]: "active" }, changed: ["need"] }));
      if (seen.has(need)) {
        const j = seen.get(need)!;
        t.step(6, `${need} is in the map at index ${j}.`, snapshot({ i, num, need }, { i, tones: { [i]: "active", [j]: "compare" }, mapTone: { [String(need)]: "found" } }));
        t.step(7, `Found it: nums[${j}] + nums[${i}] = ${need} + ${num} = ${target}. Return [${j}, ${i}].`, snapshot({ i, num, need, result: `[${j}, ${i}]` }, { i, tones: { [i]: "found", [j]: "found" }, mapTone: { [String(need)]: "found" }, changed: ["result"] }), true);
        return t.frames;
      }
      t.step(6, `${need} isn't in the map yet.`, snapshot({ i, num, need }, { i, tones: { [i]: "active" } }));
      seen.set(num, i);
      t.step(9, `Store ${num} → ${i} so later numbers can pair with it.`, snapshot({ i, num, need }, { i, tones: { [i]: "active" }, mapTone: { [String(num)]: "active" } }));
    }
    t.step(11, "No pair adds up to the target. Return [].", snapshot({ result: "[]" }, { changed: ["result"] }), true);
    return t.frames;
  },
};
