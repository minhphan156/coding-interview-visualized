import { Tracer, expectIntArray } from "@/lib/viz/tracer";
import type { Problem, Viz } from "@/lib/viz/types";

const code = `class RecentCounter {
  private queue: number[] = [];
  private head = 0;

  ping(t: number): number {
    this.queue.push(t);
    while (this.queue[this.head] < t - 3000) {
      this.head++;
    }
    return this.queue.length - this.head;
  }
}`;

export const numberOfRecentCalls: Problem = {
  slug: "number-of-recent-calls",
  number: 933,
  title: "Number of Recent Calls",
  difficulty: "Easy",
  pattern: "Queue / sliding window",
  tags: ["Queue", "Sliding Window", "Data Stream"],
  description: [
    "You have a RecentCounter class which counts the number of recent requests within a certain time frame.",
    "Implement the RecentCounter class:",
    "RecentCounter() Initializes the counter with zero recent requests.",
    "int ping(int t) Adds a new request at time t, where t represents some time in milliseconds, and returns the number of requests that have happened in the inclusive range [t - 3000, t], that is, the new request plus every earlier request that is no more than 3000 milliseconds older.",
    "It is guaranteed that every call to ping uses a strictly larger value of t than the previous call.",
  ],
  examples: [{
    input: '["RecentCounter", "ping", "ping", "ping", "ping"]\n[[], [1], [100], [3001], [3002]]',
    output: "[null, 1, 2, 3, 3]",
    explanation: "RecentCounter recentCounter = new RecentCounter();\nrecentCounter.ping(1);     // requests = [1], range is [-2999,1], return 1\nrecentCounter.ping(100);   // requests = [1, 100], range is [-2900,100], return 2\nrecentCounter.ping(3001);  // requests = [1, 100, 3001], range is [1,3001], return 3\nrecentCounter.ping(3002);  // requests = [1, 100, 3001, 3002], range is [2,3002], return 3",
  }],
  constraints: ["1 <= t <= 109", "Each test case will call ping with strictly increasing values of t.", "At most 104 calls will be made to ping."],
  keyIdeas: ["Keep recent timestamps in a queue, oldest first.", "Append each new timestamp, then remove timestamps strictly older than t − 3000.", "The queue length is the answer; equality with the boundary stays in the queue."],
  guide: {
    why: { intro: "A queue maintains a moving time window efficiently.", points: ["The oldest request is always at the front.", "Each timestamp enters and leaves at most once. A traffic dashboard could count timestamp-ordered requests in the inclusive rolling 3,000 ms window to show current activity; counting alone does not enforce a limit."] },
    what: { summary: "Count requests in the last 3000 milliseconds, including both endpoints.", examples: [{ text: "[1, 100, 3001, 3002] → [1, 2, 3, 3]", note: "At 3001, 1 equals the boundary and stays; at 3002, 1 is older than the boundary and leaves." }] },
    how: { insight: "Append the new time, evict while the oldest time is strictly less than t − 3000, and return the queue length." },
    pitfalls: ["Using <= removes a timestamp exactly 3000 ms old, although the boundary is inclusive.", "The full request history is not the same as the retained queue."],
  },
  complexity: { time: "O(1) amortized per ping", space: "O(n) worst case" },
  language: "typescript",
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
    let head = 0;
    const results: number[] = [];
    let current = times[0];
    const snapshot = (): Viz[] => [
      { kind: "array", id: "queue", label: "retained queue (oldest first)", values: queue.slice(head) },
      { kind: "vars", id: "vars", label: "variables", vars: { t: current, boundary: current - 3000, queue: `[${queue.join(", ")}]`, head, count: queue.length - head, results: `[${results.join(", ")}]` } },
    ];
    tracer.step(2, "Initialize an empty queue with head = 0.", snapshot());
    for (const time of times) {
      current = time;
      queue.push(time);
      tracer.step(6, `Append ${time} to the queue.`, snapshot());
      while (true) {
        const oldest = queue[head];
        const evict = oldest < time - 3000;
        tracer.step(7, `${oldest} ${evict ? "<" : "≥"} ${time - 3000}: ${evict ? "evict the oldest request" : "the oldest request stays, including equality"}.`, snapshot());
        if (!evict) break;
        head++;
        tracer.step(8, `Advance head past ${oldest} (head is now ${head}); ${oldest} stays in queue but is no longer counted.`, snapshot());
      }
      results.push(queue.length - head);
      tracer.step(10, `Return queue.length − head = ${queue.length} − ${head} = ${queue.length - head} for ping(${time}).`, snapshot(), results.length === times.length);
    }
    return tracer.frames;
  },
};
