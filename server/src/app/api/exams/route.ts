import { getDatabase } from "../../../lib/db";
import { examCreateSchema } from "../../../lib/exam-schemas";
import { createExam } from "../../../lib/exam-service";
import { examBody, examError, examGuard, json, optionsResponse } from "../../../lib/exam-http";

export async function GET(request: Request) {
  const denied = examGuard(request);
  if (denied) return denied;
  const db = getDatabase();
  const sessions = db.prepare(`SELECT id, target_date AS targetDate, status, budget_seconds AS budgetSeconds,
    created_at AS createdAt, started_at AS startedAt FROM exam_sessions ORDER BY created_at DESC LIMIT 30`).all();
  return json({ sessions }, 200, request);
}

export async function POST(request: Request) {
  const denied = examGuard(request, true);
  if (denied) return denied;
  const parsed = await examBody(request, examCreateSchema);
  if (parsed.response) return parsed.response;
  try {
    const result = createExam(getDatabase(), parsed.data!);
    return json({ ...result.response, replayed: result.replayed }, result.replayed ? 200 : 201, request);
  } catch (error) { return examError(error, request); }
}

export function OPTIONS(request: Request) { return optionsResponse(request); }
