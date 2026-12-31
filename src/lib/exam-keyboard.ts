export type ExamShortcutAction =
  | { type: "submit" }
  | { type: "previous" }
  | { type: "next" }
  | { type: "confidence"; value: 25 | 50 | 75 | 95 }
  | { type: "hint" }
  | { type: "approach" };

export function getExamShortcutAction(event: { key: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; isComposing?: boolean }): ExamShortcutAction | null {
  if (event.isComposing) return null;
  const modifier = event.ctrlKey || event.metaKey;
  if (!modifier) return null;
  if (event.key === "Enter" && !event.altKey) return { type: "submit" };
  if (!event.altKey) return null;
  if (event.key === "ArrowLeft") return { type: "previous" };
  if (event.key === "ArrowRight") return { type: "next" };
  if (event.key === "h" || event.key === "H") return { type: "hint" };
  if (event.key === "a" || event.key === "A") return { type: "approach" };
  const confidence = ({ "1": 25, "2": 50, "3": 75, "4": 95 } as const)[event.key as "1" | "2" | "3" | "4"];
  return confidence ? { type: "confidence", value: confidence } : null;
}
