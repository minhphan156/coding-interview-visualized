import { getDatabase } from "../../../lib/db";
import { examError, examGuard, json, optionsResponse } from "../../../lib/exam-http";
import { getReadiness } from "../../../lib/readiness";

export const OPTIONS = optionsResponse;

export function GET(request: Request) {
  const denied = examGuard(request);
  if (denied) return denied;
  try { return json(getReadiness(getDatabase()), 200, request); }
  catch (error) { return examError(error, request); }
}
