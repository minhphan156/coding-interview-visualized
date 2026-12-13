import { Tracer, expectInt } from "@/lib/viz/tracer";
import type { Problem, Tone, Viz } from "@/lib/viz/types";

const code = `declare function guess(num: number): number;

function guessNumber(n: number): number {
  let lo = 1;
  let hi = n;
  while (lo <= hi) {
    const mid = lo + Math.floor((hi - lo) / 2);
    const res = guess(mid);
    if (res === 0) return mid;
    if (res === 1) lo = mid + 1;
    else hi = mid - 1;
  }
  return -1;
}`;

export const guessNumberHigherOrLower: Problem = {
  slug: "guess-number-higher-or-lower",
  number: 374,
  title: "Guess Number Higher or Lower",
  difficulty: "Easy",
  pattern: "Binary search",
  tags: ["Binary Search", "Interactive"],
  description: [
    "We are playing the Guess Game. The game is as follows:",
    "I pick a number from 1 to n. You have to guess which number I picked (the number I picked stays the same throughout the game).",
    "Every time you guess wrong, I will tell you whether the number I picked is higher or lower than your guess.",
    "You call a pre-defined API int guess(int num), which returns three possible results:",
    "-1: Your guess is higher than the number I picked (i.e. num > pick).",
    "1: Your guess is lower than the number I picked (i.e. num < pick).",
    "0: your guess is equal to the number I picked (i.e. num == pick).",
    "Return the number that I picked.",
  ],
  examples: [
    { input: "n = 10, pick = 6", output: "6" },
    { input: "n = 1, pick = 1", output: "1" },
    { input: "n = 2, pick = 1", output: "1" },
  ],
  constraints: ["1 <= n <= 2^31 - 1", "1 <= pick <= n"],
  keyIdeas: [
    "The pick is somewhere in [lo, hi], starting with lo = 1 and hi = n. That range is the whole state of the game.",
    "Guess the middle, mid. The guess() answer tells you which half the pick is in, so each guess throws away half the remaining range.",
    "res = 1 means your guess was too low, so the pick is higher: lo = mid + 1. res = -1 means too high: hi = mid - 1. res = 0 means you found it.",
    "Because the range halves every time, you need at most log2(n) guesses — about 31 even when n is 2^31 - 1.",
  ],
  guide: {
    why: {
      intro: "This is the foundation for the Binary Search pattern. It tests:",
      points: [
        "Can you keep a search range [lo, hi] that is guaranteed to contain the answer, and shrink it without ever throwing the answer away?",
        "Can you read the API's answer correctly — 1 means guess higher, -1 means guess lower?",
        "A version lookup works the same way: given a 'newer/older' answer for a guessed version, binary search finds the exact one in log steps instead of checking every version in order.",
      ],
    },
    what: {
      summary: "Find the picked number in [1, n] using only higher/lower answers from guess().",
      examples: [
        { text: "n = 10, pick = 6 → 6", note: "guess 5 (higher), guess 8 (lower), guess 6" },
        { text: "n = 1, pick = 1 → 1", note: "only one possibility" },
        { text: "n = 2, pick = 1 → 1", note: "mid starts at 1" },
      ],
    },
    how: {
      insight: "Key insight: guess the middle of the remaining range. Each answer eliminates half the range, so binary search finds the pick in O(log n) guesses instead of checking numbers one by one.",
    },
    pitfalls: [
      "Reading res backwards: 1 means your guess is *lower* than the pick, so move lo up; -1 means guess lower, move hi down.",
      "Moving lo to mid instead of mid + 1 (or hi to mid) — mid is already ruled out, and keeping it can loop forever when lo == hi.",
      "Writing mid = (lo + hi) / 2 — with n up to 2^31 - 1 that sum can overflow in fixed-width integer languages; lo + (hi - lo) / 2 is the safe form.",
      "Guessing 1, 2, 3, ... in order — correct, but O(n) guesses; the whole point is halving.",
    ],
  },
  complexity: { time: "O(log n) guesses", space: "O(1)" },
  language: "typescript",
  code,
  inputs: [
    { name: "n", label: "n", type: "json", placeholder: "10" },
    { name: "pick", label: "pick", type: "json", placeholder: "6" },
  ],
  presets: [
    { label: "Example 1", values: { n: "10", pick: "6" } },
    { label: "Example 2", values: { n: "1", pick: "1" } },
    { label: "Example 3", values: { n: "2", pick: "1" } },
    { label: "Larger range", values: { n: "31", pick: "17" } },
  ],
  trace(input) {
    const n = expectInt(input.n, "n");
    const pick = expectInt(input.pick, "pick");
    if (n < 1 || n > 50) throw new Error("n must be between 1 and 50 here so the range fits on screen (the real problem allows up to 2^31 - 1).");
    if (pick < 1 || pick > n) throw new Error(`pick must be between 1 and n (${n}).`);
    const tracer = new Tracer();
    const values = Array.from({ length: n }, (_, i) => i + 1);
    let lo = 1;
    let hi = n;
    let mid: number | undefined;
    let res: number | undefined;
    let guesses = 0;
    const snapshot = (done = false): Viz[] => {
      const tones: Record<number, Tone> = {};
      values.forEach((value, i) => {
        if (value < lo || value > hi) tones[i] = "muted";
      });
      if (mid !== undefined && !done) tones[mid - 1] = "active";
      if (done && mid !== undefined) tones[mid - 1] = "found";
      const pointers = [
        { name: "lo", index: lo - 1, tone: "compare" as Tone },
        ...(mid !== undefined ? [{ name: "mid", index: mid - 1, tone: "active" as Tone }] : []),
        { name: "hi", index: hi - 1, tone: "compare" as Tone },
      ];
      return [
        { kind: "array", id: "range", label: "possible numbers (1 to n)", values, pointers, tones },
        { kind: "vars", id: "vars", label: "variables", vars: { n, pick, lo, hi, ...(mid !== undefined ? { mid } : {}), ...(res !== undefined ? { res } : {}), guesses } },
      ];
    };
    tracer.step(4, `lo starts at 1. The pick is somewhere in [1, ${n}].`, snapshot());
    tracer.step(5, `hi starts at n = ${n}. The whole range is still possible.`, snapshot());
    while (lo <= hi) {
      tracer.step(6, `lo (${lo}) <= hi (${hi}), so the pick is still inside [${lo}, ${hi}]. Keep searching.`, snapshot());
      mid = lo + Math.floor((hi - lo) / 2);
      res = undefined;
      tracer.step(7, `Guess the middle: mid = ${lo} + floor((${hi} - ${lo}) / 2) = ${mid}.`, snapshot());
      res = mid === pick ? 0 : mid < pick ? 1 : -1;
      guesses++;
      tracer.step(8, `Call guess(${mid}): it returns ${res} — ${res === 0 ? "your guess equals the pick" : res === 1 ? "your guess is lower than the pick, so the pick is higher" : "your guess is higher than the pick, so the pick is lower"}.`, snapshot());
      if (res === 0) {
        tracer.step(9, `res is 0, so mid is the pick. Return ${mid} after ${guesses} guess${guesses === 1 ? "" : "es"}.`, snapshot(true), true);
        return tracer.frames;
      }
      if (res === 1) {
        lo = mid + 1;
        tracer.step(10, `The pick is higher than ${mid}, so everything up to ${mid} is eliminated. lo = mid + 1 = ${lo}.`, snapshot());
      } else {
        hi = mid - 1;
        tracer.step(11, `The pick is lower than ${mid}, so everything from ${mid} up is eliminated. hi = mid - 1 = ${hi}.`, snapshot());
      }
    }
    tracer.step(13, "The range is empty, which cannot happen when pick is in [1, n]. Return -1.", snapshot(), true);
    return tracer.frames;
  },
};
