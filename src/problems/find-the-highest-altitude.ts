import { Tracer, expectIntArray } from "@/lib/viz/tracer";
import type { Problem, Tone, Viz } from "@/lib/viz/types";

const code = `function largestAltitude(gain: number[]): number {
    let altitude = 0;
    let highest = 0;
    for (let i = 0; i < gain.length; i++) {
        altitude += gain[i];
        highest = Math.max(highest, altitude);
    }
    return highest;
}`;

export const findTheHighestAltitude: Problem = {
  slug: "find-the-highest-altitude",
  number: 1732,
  title: "Find the Highest Altitude",
  difficulty: "Easy",
  pattern: "Prefix sum",
  tags: ["Array", "Prefix Sum"],
  description: [
    "There is a biker going on a road trip. The road trip consists of n + 1 points at various altitudes. The biker starts his trip on point 0 with altitude equal 0.",
    "You are given an integer array gain of length n where gain[i] is the net gain in altitude between points i and i + 1 for all (0 <= i < n). Return the highest altitude of a point.",
  ],
  examples: [
    {
      input: "const gain: number[] = [-5, 1, 5, 0, -7];",
      output: "1",
      explanation: "The altitudes are [0,-5,-4,1,1,-6]. The highest is 1.",
    },
    {
      input: "const gain: number[] = [-4, -3, -2, -1, 4, 3, 2];",
      output: "0",
      explanation: "The altitudes are [0,-4,-7,-9,-10,-6,-3,-1]. The highest is 0.",
    },
  ],
  constraints: ["n == gain.length", "1 <= n <= 100", "-100 <= gain[i] <= 100"],
  keyIdeas: [
    "You never get the altitudes directly — you rebuild them one step at a time with a running total, starting from 0.",
    "That running total is a prefix sum: altitude after step i is gain[0] + gain[1] + ... + gain[i].",
    "You don't need to store every altitude. Keep just two numbers: the current altitude and the highest one seen so far.",
    "Start highest at 0, not at the first gain — the starting point itself is a point on the trip, so the answer is never below 0.",
  ],
  guide: {
    why: {
      intro: "This is the foundation for the Prefix Sum pattern. It tests:",
      points: [
        "Can you turn changes between values into the values themselves with a running total?",
        "Can you track a maximum while you scan, in one pass, instead of building an array and scanning it again?",
        "Do you remember the starting value counts? Point 0 at altitude 0 is part of the answer.",
      ],
      analogy: "Think of an elevator log that only records 'up 5, down 7' instead of the floor numbers. Add the moves up as you go to know your current floor, and remember the highest floor you ever reached.",
    },
    what: {
      summary: "Starting at altitude 0, apply each gain in order and return the largest running total you ever reach — including the starting 0.",
      examples: [
        { text: "[-5,1,5,0,-7] → 1", note: "altitudes [0,-5,-4,1,1,-6]" },
        { text: "[-4,-3,-2,-1,4,3,2] → 0", note: "altitudes [0,-4,-7,-9,-10,-6,-3,-1] — never above the start" },
      ],
    },
    how: {
      insight:
        "Key insight: altitude is a prefix sum of gain. Walk left to right adding each gain into a running altitude, and update highest = max(highest, altitude) after every step. One pass, two variables, no extra array.",
    },
    pitfalls: [
      "Starting highest at gain[0] or at -Infinity — if every gain is negative, the answer is still 0, the starting point.",
      "Updating highest before adding the gain — then you'd miss the altitude of the last point.",
      "Building the full altitudes array and calling Math.max on it — correct, but O(n) extra space when two variables do the same job.",
    ],
  },
  complexity: { time: "O(n)", space: "O(1)" },
  language: "typescript",
  code,
  inputs: [{ name: "gain", label: "gain", type: "json", placeholder: "[-5,1,5,0,-7]" }],
  presets: [
    { label: "Example 1", values: { gain: "[-5,1,5,0,-7]" } },
    { label: "Example 2", values: { gain: "[-4,-3,-2,-1,4,3,2]" } },
    { label: "All climbs", values: { gain: "[2,3,1,4]" } },
  ],
  trace(input) {
    const gain = expectIntArray(input.gain, "gain", 20);
    if (gain.some((v) => Math.abs(v) > 100)) throw new Error("Use values between -100 and 100, as in the problem constraints.");
    const t = new Tracer();
    let altitude = 0;
    let highest = 0;
    let highestPoint = 0;
    const altitudes: number[] = [0];

    const snapshot = (
      i: number,
      opts: { changed?: string[]; done?: boolean } = {},
    ): Viz[] => {
      const gainTones: Record<number, Tone> = {};
      for (let j = 0; j < gain.length; j++) {
        if (!opts.done && j < i) gainTones[j] = "visited";
        else if (!opts.done && j === i) gainTones[j] = "active";
      }
      const altitudeTones: Record<number, Tone> = {};
      altitudeTones[highestPoint] = "found";
      if (!opts.done && altitudes.length - 1 !== highestPoint) altitudeTones[altitudes.length - 1] = "compare";
      return [
        {
          kind: "array",
          id: "gain",
          label: "gain  (change to the next point)",
          values: gain,
          tones: gainTones,
          pointers: opts.done || i >= gain.length ? [] : [{ name: "i", index: i, tone: "active" as Tone }],
        },
        {
          kind: "array",
          id: "altitudes",
          label: "altitudes  (rebuilt points, so far)",
          values: [...altitudes],
          tones: altitudeTones,
        },
        {
          kind: "vars",
          id: "vars",
          label: "variables",
          vars: { altitude, highest, ...(opts.done ? {} : { i }) },
          changed: opts.changed,
        },
      ];
    };

    t.step(2, "Start at point 0 with altitude = 0.", snapshot(0, { changed: ["altitude"] }));
    t.step(3, "highest = 0. The starting point counts, so the answer can never be below 0.", snapshot(0, { changed: ["highest"] }));

    for (let i = 0; i < gain.length; i++) {
      const before = altitude;
      altitude += gain[i];
      altitudes.push(altitude);
      t.step(
        5,
        `gain[${i}] = ${gain[i]}: altitude = ${before} ${gain[i] < 0 ? "−" : "+"} ${Math.abs(gain[i])} = ${altitude}. That's point ${i + 1}.`,
        snapshot(i, { changed: ["altitude"] }),
      );
      const improved = altitude > highest;
      if (improved) {
        highest = altitude;
        highestPoint = i + 1;
      }
      t.step(
        6,
        improved
          ? `${altitude} beats the old highest, so highest = ${highest} (point ${highestPoint}).`
          : `${altitude} doesn't beat highest = ${highest}, so highest stays.`,
        snapshot(i, { changed: improved ? ["highest"] : [] }),
      );
    }

    t.step(4, `i = ${gain.length} reaches the end of gain, so the loop stops. Every point has been visited.`, snapshot(gain.length, {}));
    t.step(
      8,
      `Return highest = ${highest}, reached at point ${highestPoint}. The altitudes were [${altitudes.join(",")}].`,
      snapshot(gain.length, { changed: ["highest"], done: true }),
      true,
    );
    return t.frames;
  },
};
