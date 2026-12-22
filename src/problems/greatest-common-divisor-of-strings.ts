import { Tracer, expectString } from "@/lib/viz/tracer";
import type { Problem, Tone, Viz } from "@/lib/viz/types";

const code = `function gcdOfStrings(str1: string, str2: string): string {
  if (str1 + str2 !== str2 + str1) return "";
  let a = str1.length;
  let b = str2.length;
  while (b !== 0) {
    const r = a % b;
    a = b;
    b = r;
  }
  return str1.slice(0, a);
}`;

function expectUppercaseWord(value: unknown, name: string): string {
  const word = expectString(value, name, 1000);
  if (word.length < 1 || word.length > 16 || !/^[A-Z]+$/.test(word)) {
    throw new Error(`${name} must be 1–16 uppercase letters, e.g. ABCABC.`);
  }
  return word;
}

export const greatestCommonDivisorOfStrings: Problem = {
  slug: "greatest-common-divisor-of-strings",
  number: 1071,
  title: "Greatest Common Divisor of Strings",
  difficulty: "Easy",
  pattern: "Math (GCD of lengths)",
  tags: ["Math", "String", "Euclidean Algorithm", "Greatest Common Divisor"],
  description: [
    "For two strings s and t, we say \"t divides s\" if and only if s = t + t + t + ... + t + t (i.e., t is concatenated with itself one or more times).",
    "Given two strings str1 and str2, return the largest string x such that x divides both str1 and str2.",
  ],
  examples: [
    {
      input: 'const str1: string = "ABCABC";\nconst str2: string = "ABC";',
      output: '"ABC"',
    },
    {
      input: 'const str1: string = "ABABAB";\nconst str2: string = "ABAB";',
      output: '"AB"',
    },
    {
      input: 'const str1: string = "LEET";\nconst str2: string = "CODE";',
      output: '""',
    },
    {
      input: 'const str1: string = "AAAAAB";\nconst str2: string = "AAA";',
      output: '""',
    },
  ],
  constraints: [
    "1 <= str1.length, str2.length <= 1000",
    "str1 and str2 consist of English uppercase letters.",
  ],
  keyIdeas: [
    "If both strings are repeats of the same piece x, then str1+str2 and str2+str1 are both x repeated, so they must be equal. If they are not equal, the answer is \"\".",
    "If the concatenation check passes, the answer's length is gcd(len1, len2).",
    "Use the Euclidean algorithm: replace (a, b) with (b, a % b) until b = 0.",
    "When the algorithm stops, return the first a characters of str1.",
    "A bad approach tries every prefix and repeatedly tests whether both strings repeat it: slow and fiddly. A good approach uses one concatenation check plus one GCD calculation.",
  ],
  guide: {
    why: {
      intro: "This problem tests how to turn a repeated-string condition into a small GCD calculation:",
      points: [
        "Can you spot the concatenation trick?",
        "Can you reduce the answer to the GCD of the two lengths?",
        "Can you run Euclid's algorithm without mixing up a and b?",
      ],
      analogy: "Two wall tiles repeat evenly, even if their lengths differ. First check that the same pattern tile could create both walls; then use GCD to find the longest shared tile length.",
    },
    what: {
      summary: "Return the largest string that divides both str1 and str2.",
      examples: [
        { text: 'ABABAB / ABAB -> "AB"', note: "Both strings repeat AB, and gcd(6, 4) = 2." },
        { text: 'AAAAAB / AAA -> ""', note: "gcd(6, 3) = 3, but the concatenation check fails because AAAAAB is not made only from repeats." },
      ],
    },
    how: {
      insight: "First compare str1 + str2 with str2 + str1. If they differ, no common repeated piece exists. If they match, compute gcd(str1.length, str2.length) with Euclid, then slice that many characters from str1.",
    },
    pitfalls: [
      "Returning the GCD-length prefix without the concatenation check fails LEET/CODE and AAAAAB/AAA.",
      "Swapping a/b in the wrong order or overwriting before saving r gives the wrong GCD.",
      "The slice is off by one if it includes the end index. slice(0, a) takes exactly a characters.",
    ],
  },
  complexity: {
    time: "O(m + n)",
    space: "O(m + n)",
  },
  language: "typescript",
  code,
  inputs: [
    { name: "str1", label: "str1", type: "string", placeholder: "ABCABC" },
    { name: "str2", label: "str2", type: "string", placeholder: "ABC" },
  ],
  presets: [
    { label: "Example 1", values: { str1: "ABCABC", str2: "ABC" } },
    { label: "Example 2", values: { str1: "ABABAB", str2: "ABAB" } },
    { label: "Example 3", values: { str1: "LEET", str2: "CODE" } },
    { label: "Example 4", values: { str1: "AAAAAB", str2: "AAA" } },
  ],
  trace(input) {
    const str1 = expectUppercaseWord(input.str1, "str1");
    const str2 = expectUppercaseWord(input.str2, "str2");
    const tracer = new Tracer();

    const snapshot = (
      vars: Record<string, number | string>,
      str1Tone?: Tone,
      str2Tone?: Tone,
    ): Viz[] => {
      const str1Tones: Record<number, Tone> = {};
      const str2Tones: Record<number, Tone> = {};
      if (str1Tone) for (let i = 0; i < str1.length; i++) str1Tones[i] = str1Tone;
      if (str2Tone) for (let i = 0; i < str2.length; i++) str2Tones[i] = str2Tone;
      return [
        {
          kind: "array",
          id: "str1",
          label: `str1 = "${str1}"`,
          values: [...str1],
          tones: str1Tones,
        },
        {
          kind: "array",
          id: "str2",
          label: `str2 = "${str2}"`,
          values: [...str2],
          tones: str2Tones,
        },
        {
          kind: "vars",
          id: "vars",
          label: "variables",
          vars: { ...vars },
        },
      ];
    };

    const str1ThenStr2 = str1 + str2;
    const str2ThenStr1 = str2 + str1;
    const joinedVars = { str1ThenStr2, str2ThenStr1 };

    if (str1ThenStr2 !== str2ThenStr1) {
      tracer.step(
        2,
        `"${str1ThenStr2}" !== "${str2ThenStr1}", so the strings have no common repeated piece.`,
        snapshot({ ...joinedVars, result: "" }, "error", "error"),
        true,
      );
      return tracer.frames;
    }

    tracer.step(
      2,
      `"${str1ThenStr2}" equals "${str2ThenStr1}", so a common repeated piece is possible.`,
      snapshot(joinedVars),
    );

    let a = str1.length;
    tracer.step(3, `a = str1.length = ${a}.`, snapshot({ a }));

    let b = str2.length;
    tracer.step(4, `b = str2.length = ${b}.`, snapshot({ a, b }));

    while (b !== 0) {
      tracer.step(
        5,
        `b !== 0 is ${b !== 0 ? "true" : "false"}: b = ${b}.`,
        snapshot({ a, b }),
      );
      const r = a % b;
      tracer.step(
        6,
        `r = ${a} % ${b} = ${r}.`,
        snapshot({ a, b, r }),
      );
      a = b;
      tracer.step(7, `a = b, so a becomes ${a}.`, snapshot({ a, b, r }));
      b = r;
      tracer.step(8, `b = r, so b becomes ${b}.`, snapshot({ a, b, r }));
    }

    tracer.step(
      5,
      `b !== 0 is false: b = 0, so the loop stops.`,
      snapshot({ a, b }),
    );

    const result = str1.slice(0, a);
    tracer.step(
      10,
      `Return str1.slice(0, ${a}) = "${result}".`,
      (() => {
        const structures = snapshot({ a, b: 0, result });
        const str1Array = structures[0];
        if (str1Array.kind === "array") {
          const tones: Record<number, Tone> = {};
          for (let i = 0; i < a; i++) tones[i] = "found";
          str1Array.tones = tones;
        }
        return structures;
      })(),
      true,
    );

    return tracer.frames;
  },
};
