import { getDatabase } from "../../../../lib/db";
import { getExamTiming } from "../../../../lib/exam-service";
import { examError, examGuard, json, optionsResponse } from "../../../../lib/exam-http";

export const OPTIONS = optionsResponse;

export async function GET(request: Request) {
  const denied = examGuard(request);
  if (denied) return denied;
  try { return json(getExamTiming(getDatabase()), 200, request); }
  catch (error) { return examError(error, request); }
}
