import { getDatabase } from "../../../../../lib/db";
import { getExamReport } from "../../../../../lib/exam-service";
import { examError, examGuard, json, optionsResponse } from "../../../../../lib/exam-http";

export const OPTIONS = optionsResponse;

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const denied = examGuard(request);
  if (denied) return denied;
  try { return json(getExamReport(getDatabase(), (await context.params).id), 200, request); }
  catch (error) { return examError(error, request); }
}
