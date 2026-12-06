import { Tracer, expectIntArray } from "@/lib/viz/tracer";
import type { Problem, Viz } from "@/lib/viz/types";

const code = `from collections import deque

class RecentCounter:
    def __init__(self):
        self.queue = deque()

    def ping(self, t):
        self.queue.append(t)
        while self.queue[0] < t - 3000:
            self.queue.popleft()
        return len(self.queue)`;

export const numberOfRecentCalls: Problem = {
  slug: "number-of-recent-calls",
  number: 933,
  title: "Number of Recent Calls",
  difficulty: "Easy",
  pattern: "Queue / sliding window",
  tags: ["Queue", "Sliding Window", "Data Stream"],
  description: [
    "Implement RecentCounter, which starts with zero requests. ping(t) adds a request at time t in milliseconds and returns the number in the inclusive range [t - 3000, t].",
    "Each call to ping has a strictly larger timestamp than the previous call.",
  ],
  examples: [{
    input: '["RecentCounter", "ping", "ping", "ping", "ping"]\n[[], [1], [100], [3001], [3002]]',
    output: "[null, 1, 2, 3, 3]",
    explanation: "ping(1): requests = [1], range [-2999, 1], return 1\nping(100): requests = [1, 100], range [-2900, 100], return 2\nping(3001): requests = [1, 100, 3001], range [1, 3001], return 3\nping(3002): requests = [1, 100, 3001, 3002], range [2, 3002], return 3. The retained queue is [100, 3001, 3002].",
  }],
  constraints: ["1 <= t <= 10⁹", "Timestamps are strictly increasing.", "At most 10⁴ calls to ping."],
  keyIdeas: ["Keep recent timestamps in a queue, oldest first.", "Append each new timestamp, then remove timestamps strictly older than t − 3000.", "The queue length is the answer; equality with the boundary stays in the queue."],
  guide: {
    why: { intro: "A queue maintains a moving time window efficiently.", points: ["The oldest request is always at the front.", "Each timestamp enters and leaves at most once. A traffic dashboard could count timestamp-ordered requests in the inclusive rolling 3,000 ms window to show current activity; counting alone does not enforce a limit."] },
    what: { summary: "Count requests in the last 3000 milliseconds, including both endpoints.", examples: [{ text: "[1, 100, 3001, 3002] → [1, 2, 3, 3]", note: "At 3001, 1 equals the boundary and stays; at 3002, 1 is older than the boundary and leaves." }] },
    how: { insight: "Append the new time, evict while the oldest time is strictly less than t − 3000, and return the queue length." },
    pitfalls: ["Using <= removes a timestamp exactly 3000 ms old, although the boundary is inclusive.", "The full request history is not the same as the retained queue."],
  },
  complexity: { time: "O(1) amortized per ping", space: "O(n) worst case" },
  language: "python",
  code,
  inputs: [{ name: "times", label: "timestamps (ms)", type: "json", placeholder: "[1,100,3001,3002]" }],
  presets: [
    { label: "Example", values: { times: "[1,100,3001,3002]" } },
    { label: "Multiple evictions", values: { times: "[1,100,200,5000]" } },
  ],
  trace(input) {
    const times = expectIntArray(input.times, "timestamps", 20);
    if (times.some((value) => value < 1 || value > 1_000_000_000)) throw new Error("Each timestamp must be between 1 and 1000000000 milliseconds.");
    if (times.some((value, i) => i > 0 && value <= times[i - 1])) throw new Error("Timestamps must be strictly increasing.");
    const tracer = new Tracer();
    const queue: number[] = [];
    const results: number[] = [];
    let current = times[0];
    const snapshot = (): Viz[] => [
      { kind: "array", id: "queue", label: "retained queue (oldest first)", values: [...queue] },
      { kind: "vars", id: "vars", label: "variables", vars: { t: current, boundary: current - 3000, count: queue.length, results: `[${results.join(", ")}]` } },
    ];
    tracer.step(5, "Initialize an empty queue.", snapshot());
    for (const time of times) {
      current = time;
      queue.push(time);
      tracer.step(8, `Append ${time} to the queue.`, snapshot());
      while (true) {
        const oldest = queue[0];
        const evict = oldest < time - 3000;
        tracer.step(9, `${oldest} ${evict ? "<" : "≥"} ${time - 3000}: ${evict ? "evict the oldest request" : "the oldest request stays, including equality"}.`, snapshot());
        if (!evict) break;
        queue.shift();
        tracer.step(10, `Remove ${oldest} from the front.`, snapshot());
      }
      results.push(queue.length);
      tracer.step(11, `Return ${queue.length} for ping(${time}).`, snapshot(), results.length === times.length);
    }
    return tracer.frames;
  },
};
