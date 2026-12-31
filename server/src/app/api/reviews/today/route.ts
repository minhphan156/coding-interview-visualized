import { getDatabase } from "../../../../lib/db";
import { getReteachQueue } from "../../../../lib/exam-service";
import { examGuard, json, optionsResponse } from "../../../../lib/exam-http";

export const OPTIONS = optionsResponse;

export function GET(request: Request) {
  const denied = examGuard(request);
  if (denied) return denied;
  const db = getDatabase();
  const due = db.prepare(`SELECT id AS conceptSlug, title, state, next_review_at AS dueAt FROM concepts
    WHERE next_review_at IS NOT NULL AND next_review_at <= ? ORDER BY next_review_at, id`).all(Date.now());
  return json({ date: new Date().toISOString().slice(0, 10), due, reteachQueue: getReteachQueue(db) }, 200, request);
}
