import { getDatabase } from "../../../../../lib/db";
import { startExam } from "../../../../../lib/exam-service";
import { examError, examGuard, json, optionsResponse } from "../../../../../lib/exam-http";

export const OPTIONS = optionsResponse;

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const denied = examGuard(request, true);
  if (denied) return denied;
  try { return json(startExam(getDatabase(), (await context.params).id), 200, request); }
  catch (error) { return examError(error, request); }
}
