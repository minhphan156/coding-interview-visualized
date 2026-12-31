import { getDatabase } from "../../../lib/db";
import { createSqliteBackup } from "../../../lib/exam-service";
import { examError, examGuard, json, optionsResponse } from "../../../lib/exam-http";

export const OPTIONS = optionsResponse;

export function POST(request: Request) {
  const denied = examGuard(request, true);
  if (denied) return denied;
  try { return json({ ok: true, ...createSqliteBackup(getDatabase()) }, 201, request); }
  catch (error) { return examError(error, request); }
}
