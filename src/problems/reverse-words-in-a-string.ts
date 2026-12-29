import { Tracer, expectString } from "@/lib/viz/tracer";
import type { Problem, Tone, Viz } from "@/lib/viz/types";

const code = `function reverseWords(s: string): string {
  const words: string[] = [];
  let end = s.length - 1;

  while (end >= 0) {
    while (end >= 0 && s[end] === " ") {
      end--;
    }
    if (end < 0) break;

    let start = end;
    while (start >= 0 && s[start] !== " ") {
      start--;
    }

    words.push(s.slice(start + 1, end + 1));
    end = start;
  }

  return words.join(" ");
}`;

function expectVisualizerString(value: unknown): string {
  const s = expectString(value, "s", 10000);
  if (s.length === 0) throw new Error("Enter a non-empty string.");
  if (s.length > 40) throw new Error("The visualizer supports at most 40 characters.");
  if (!/^[A-Za-z0-9 ]+$/.test(s)) {
    throw new Error("Use only English letters, digits, and spaces.");
  }
  if (!/[A-Za-z0-9]/.test(s)) throw new Error("Enter at least one word.");
  return s;
}

export const reverseWordsInAString: Problem = {
  slug: "reverse-words-in-a-string",
  number: 151,
  title: "Reverse Words in a String",
  difficulty: "Medium",
  pattern: "Two Pointers",
  tags: ["Array / String", "Two Pointers", "String Scanning"],
  description: [
    "Given an input string s, reverse the order of the words.",
    "A word is defined as a sequence of non-space characters. The words in s will be separated by at least one space.",
    "Return a string of the words in reverse order concatenated by a single space.",
    "Note that s may contain leading or trailing spaces or multiple spaces between two words. The returned string should only have a single space separating the words. Do not include any extra spaces.",
  ],
  examples: [
    {
      input: 'const s: string = "the sky is blue";',
      output: '"blue is sky the"',
    },
    {
      input: 'const s: string = "  hello world  ";',
      output: '"world hello"',
      explanation: "Your reversed string should not contain leading or trailing spaces.",
    },
    {
      input: 'const s: string = "a good   example";',
      output: '"example good a"',
      explanation: "You need to reduce multiple spaces between two words to a single space in the reversed string.",
    },
  ],
  constraints: [
    "1 <= s.length <= 10^4",
    "s contains English letters (upper-case and lower-case), digits, and spaces ' '.",
    "There is at least one word in s.",
  ],
  followUp:
    "If the string data type is mutable in your language, can you solve it in-place with O(1) extra space?",
  keyIdeas: [
    "Start from the right so the last word is found first. That is already the output order, so you get reverse order for free.",
    "Skip spaces before looking for a word, so gaps never become empty words.",
    "end marks the last letter of the current word. start walks left until it hits the space before that word, or -1.",
    "s.slice(start + 1, end + 1) copies the whole word. The letters stay in their original order.",
    'Call join(" ") once at the end. That puts exactly one space between words and no extra spaces on the outside.',
    "Reversing every character also reverses the letters inside each word, which is the wrong answer. Plain split(\" \") leaves empty pieces wherever there are extra spaces. Collecting whole words from right to left, then joining once, is the reliable way.",
    "JavaScript and TypeScript strings cannot be edited in place, so this displayed solution stores the words and uses O(n) extra space. If you already have a mutable character buffer, you can compact extra spaces with a write pointer, reverse the compacted range, then reverse each word. That uses O(1) extra space in that model. Turning a JS string into a character array already costs O(n).",
  ],
  guide: {
    why: {
      intro: "This problem trains scanning a string with two pointers while treating spaces as gaps, not as part of a word:",
      points: [
        "Can you skip gaps instead of treating every space as a word break that creates empty pieces?",
        "Can you find each word's start and end with two pointers?",
        "Can you keep the letters inside a word in order while reversing the order of the words?",
      ],
      analogy:
        "Picture a row of word cards. Read the cards from right to left, and leave each card facing the same way so its letters stay in order.",
    },
    what: {
      summary: "Return the words of s in reverse order, with exactly one space between them.",
      examples: [
        {
          text: '"a good   example" -> "example good a"',
          note: "example is collected first. The three spaces make no empty word.",
        },
        {
          text: '"  hello world  " -> "world hello"',
          note: "The outer gaps never reach the result.",
        },
      ],
    },
    how: {
      insight:
        "After skipping spaces, end marks the last letter of a word. start walks left to the space before that word, or to -1. slice uses start + 1 and end + 1 because the end index of slice is exclusive, so those bounds copy the whole word. Then set end = start and repeat. Join the collected words once with a single space. JS/TS strings are immutable, so this version is not in-place; a mutable buffer can compact, reverse the whole range, then reverse each word in O(1) extra space.",
    },
    pitfalls: [
      "Reversing characters instead of word order turns \"blue\" into \"eulb\".",
      'split(" ") leaves empty pieces when there are leading, trailing, or repeated spaces.',
      "Appending a space after every word leaves a trailing space. join(\" \") avoids that.",
      "Forgetting the end < 0 check after skipping leading spaces reads past the left end.",
      "slice is off by one if it starts at start (that includes the space) or ends at end (that drops the last letter).",
      "The follow-up in-place O(1) plan needs a mutable buffer. Converting a JS string to characters already costs O(n).",
    ],
  },
  complexity: {
    time: "O(n)",
    space: "O(n)",
  },
  language: "typescript",
  code,
  inputs: [{ name: "s", label: "s", type: "string", placeholder: "the sky is blue" }],
  presets: [
    { label: "Example 1", values: { s: "the sky is blue" } },
    { label: "Example 2", values: { s: "  hello world  " } },
    { label: "Example 3", values: { s: "a good   example" } },
    { label: "Single word", values: { s: "Hello" } },
    { label: "Digits + gaps", values: { s: "  A1   23  " } },
  ],
  trace(input) {
    const s = expectVisualizerString(input.s);
    const tracer = new Tracer();
    const words: string[] = [];
    const visited = new Set<number>();
    const chars = [...s].map((ch) => (ch === " " ? "␠" : ch));

    const snapshot = (opts: {
      end: number;
      start?: number;
      word?: string;
      current?: { from: number; to: number };
      result?: string;
    }): Viz[] => {
      const tones: Record<number, Tone> = {};
      for (let i = 0; i < s.length; i++) {
        if (s[i] === " ") tones[i] = "muted";
        else if (visited.has(i)) tones[i] = "visited";
      }
      if (opts.current) {
        for (let i = opts.current.from; i <= opts.current.to; i++) tones[i] = "active";
      }

      const pointers = [];
      if (opts.end >= 0 && opts.end < s.length) {
        pointers.push({ name: "end", index: opts.end, tone: "active" as const });
      }
      if (opts.start !== undefined && opts.start >= 0 && opts.start < s.length) {
        pointers.push({ name: "start", index: opts.start, tone: "compare" as const });
      }

      const wordTones: Record<number, Tone> = {};
      if (words.length) wordTones[words.length - 1] = "found";

      const vars: Record<string, number | string> = { end: opts.end };
      if (opts.start !== undefined) vars.start = opts.start;
      if (opts.word !== undefined) vars.word = opts.word;
      if (opts.result !== undefined) vars.result = opts.result;

      return [
        {
          kind: "array",
          id: "s",
          label: `s = "${s}"`,
          values: [...chars],
          pointers,
          tones: { ...tones },
        },
        {
          kind: "array",
          id: "words",
          label: "words collected",
          values: [...words],
          tones: { ...wordTones },
        },
        {
          kind: "vars",
          id: "vars",
          label: "variables",
          vars: { ...vars },
        },
      ];
    };

    let end = s.length - 1;
    tracer.step(3, `end starts at the last index, ${end}. words is empty.`, snapshot({ end }));

    while (end >= 0) {
      const beforeSkip = end;
      while (end >= 0 && s[end] === " ") {
        end--;
      }
      const skipped = beforeSkip - end;
      if (skipped > 0) {
        const landed =
          end < 0 ? "end reached -1" : `end landed on index ${end}`;
        tracer.step(
          7,
          `Skipped ${skipped} space${skipped === 1 ? "" : "s"}. ${landed}.`,
          snapshot({ end }),
        );
      }

      if (end < 0) {
        tracer.step(9, "No words left on the left.", snapshot({ end }));
        break;
      }

      let start = end;
      while (start >= 0 && s[start] !== " ") {
        start--;
      }
      const word = s.slice(start + 1, end + 1);
      const current = { from: start + 1, to: end };
      tracer.step(
        13,
        `start stopped just before the word, so word is s.slice(${start} + 1, ${end} + 1) = "${word}".`,
        snapshot({ end, start, word, current }),
      );

      words.push(word);
      tracer.step(
        16,
        `Push "${word}". Collected so far in output order: ${words.join(" ")}.`,
        snapshot({ end, start, word, current }),
      );

      for (let i = current.from; i <= current.to; i++) visited.add(i);
      end = start;
      tracer.step(
        17,
        "Move end left of this word and repeat.",
        snapshot({ end }),
      );
    }

    const result = words.join(" ");
    tracer.step(
      20,
      `Join with single spaces -> "${result}".`,
      snapshot({ end, result }),
      true,
    );

    return tracer.frames;
  },
};
