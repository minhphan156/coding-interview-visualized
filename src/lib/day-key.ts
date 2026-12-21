// Local calendar day (device timezone), NOT UTC: quest/streak/due/planning
// dates must roll over at the user's midnight, not ~4 PM PT. Saves written
// before this fix hold UTC day strings; they stay valid keys (comparisons
// are plain string ordering) and at worst sit one day off until new entries
// replace them — progress is never wiped.
export function dayKey(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
