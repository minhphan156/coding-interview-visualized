import { Tracer, expectString } from "@/lib/viz/tracer";
import type { Problem, Tone, Viz } from "@/lib/viz/types";

const code = `function removeStars(s: string): string {
  const stack: string[] = [];
  for (const ch of s) {
    if (ch === "*") {
      stack.pop();
    } else {
      stack.push(ch);
    }
  }
  return stack.join("");
}`;

export const removingStarsFromAString: Problem = {
  slug: "removing-stars-from-a-string",
  number: 2390,
  title: "Removing Stars From a String",
  difficulty: "Medium",
  pattern: "Stack simulation",
  tags: ["String", "Stack", "Simulation"],
  description: [
    "You are given a string s, which contains stars *.",
    "In one operation, you can choose a star in s, remove the closest non-star character to its left, as well as remove the star itself.",
    "Return the string after all stars have been removed.",
    "The input will be generated such that the operation is always possible, and the resulting string will always be unique.",
  ],
  examples: [
    {
      input: 's = "leet**cod*e"',
      output: '"lecoe"',
      explanation: "Performing the removals from left to right:\n- The closest character to the 1st star is 't' in \"leet**cod*e\". s becomes \"lee*cod*e\".\n- The closest character to the 2nd star is 'e' in \"lee*cod*e\". s becomes \"lecod*e\".\n- The closest character to the 3rd star is 'd' in \"lecod*e\". s becomes \"lecoe\".\nThere are no more stars, so we return \"lecoe\".",
    },
    {
      input: 's = "erase*****"',
      output: '""',
      explanation: "The entire string is removed, so we return an empty string.",
    },
  ],
  constraints: ["1 <= s.length <= 10^5", "s consists of lowercase English letters and stars *.", "The operation above can be performed on s."],
  keyIdeas: [
    "Scan left to right, keeping the surviving characters on a stack.",
    "A letter is pushed; it is a candidate to survive.",
    "A star pops the stack: the top is exactly the closest surviving non-star character to the star's left, and the star itself is never pushed.",
    "At the end, the stack joined together is the answer, in original order.",
  ],
  guide: {
    why: {
      intro: "A stack maintains the surviving prefix while deletions always hit its newest character.",
      points: [
        "Can you recognize that 'closest to the left that is still there' is always the top of a stack?",
        "Can you simulate the process in one pass instead of repeatedly rewriting the string?",
        "A text editor's backspace behaves the same way: each delete removes the most recent surviving character. This stack simulation could process an edit log of typed characters and deletes in one pass to produce the final text.",
      ],
    },
    what: {
      summary: "Each star deletes itself and the nearest surviving letter to its left; return what remains.",
      examples: [
        { text: '"leet**cod*e" → "lecoe"', note: "the stars remove t, then e, then d" },
        { text: '"erase*****" → ""', note: "five stars remove all five letters" },
      ],
    },
    how: { insight: "Push letters onto a stack. On a star, pop once — the popped letter is the closest surviving one to the left. Join the stack at the end." },
    pitfalls: [
      "Deleting from a string in place is O(n) per star, O(n^2) overall; the stack makes each operation O(1).",
      "A star removes the closest *surviving* character to its left, not simply the character immediately before it in the original string — earlier stars may already have removed that one.",
      "Pushing the star itself, or returning the stack reversed — the stack is already in original order, just join it.",
    ],
  },
  complexity: { time: "O(n)", space: "O(n)" },
  language: "typescript",
  code,
  inputs: [{ name: "s", label: "s", type: "string", placeholder: "leet**cod*e" }],
  presets: [
    { label: "Example", values: { s: "leet**cod*e" } },
    { label: "All erased", values: { s: "erase*****" } },
    { label: "No stars", values: { s: "abcde" } },
  ],
  trace(input) {
    const s = expectString(input.s, "s", 30);
    if (![...s].every((c) => c === "*" || (c >= "a" && c <= "z"))) {
      throw new Error("s may only contain lowercase English letters and stars *.");
    }
    const tracer = new Tracer();
    const stack: string[] = [];
    const stackIndex: number[] = [];
    const chars = [...s];
    const removed = new Set<number>();
    let current: number | undefined;
    let currentCh: string | undefined;
    const snapshot = (): Viz[] => {
      const tones: Record<number, Tone> = {};
      chars.forEach((_, i) => {
        if (removed.has(i)) tones[i] = "error";
        else if (current !== undefined && i < current) tones[i] = "muted";
      });
      if (current !== undefined) tones[current] = "active";
      return [
        { kind: "array", id: "s", label: "s", values: chars, pointers: current === undefined ? [] : [{ name: "i", index: current, tone: "active" }], tones },
        { kind: "stack", id: "stack", label: "stack (surviving characters)", items: [...stack] },
        { kind: "vars", id: "vars", label: "variables", vars: { ...(current !== undefined ? { i: current } : {}), ...(currentCh !== undefined ? { ch: currentCh } : {}), stack: `[${stack.map((c) => `'${c}'`).join(", ")}]`, result: `"${stack.join("")}"` } },
      ];
    };
    tracer.step(2, "Start with an empty stack of surviving characters.", snapshot());
    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i];
      current = i;
      currentCh = ch;
      tracer.step(3, `Read '${ch}' at index ${i}.`, snapshot());
      if (ch === "*") {
        if (!stack.length) throw new Error("Each star needs a surviving character to its left to remove; this input has a star with nothing to pop.");
        tracer.step(4, `'${ch}' is a star: it removes the closest surviving character to its left, and itself.`, snapshot());
        const popped = stack.pop() as string;
        removed.add(stackIndex.pop() as number);
        removed.add(i);
        tracer.step(5, `Pop '${popped}' off the stack. The star at index ${i} is gone too.`, snapshot());
      } else {
        tracer.step(7, `Push '${ch}' onto the stack; it survives for now.`, (() => { stack.push(ch); stackIndex.push(i); return snapshot(); })());
      }
    }
    current = undefined;
    currentCh = undefined;
    tracer.step(10, `No characters left to read. Return the stack joined: "${stack.join("")}".`, snapshot(), true);
    return tracer.frames;
  },
};
