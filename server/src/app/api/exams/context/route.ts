import { getDatabase } from "../../../../lib/db";
import { requireAgent } from "../../../../lib/agent-auth";
import { getExamContext } from "../../../../lib/exam-service";
import { examError, examGuard, json, optionsResponse } from "../../../../lib/exam-http";

export const OPTIONS = optionsResponse;

export function GET(request: Request) {
  const denied = examGuard(request);
  if (denied) return denied;
  const auth = requireAgent(request, "read_context");
  if ("response" in auth) return auth.response;
  try {
    const url = new URL(request.url);
    const date = url.searchParams.get("date") ?? new Date().toISOString().slice(0, 10);
    const budget = Number(url.searchParams.get("minutes") ?? 60);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || ![15, 30, 60].includes(budget)) return json({ error: { code: "VALIDATION_ERROR", message: "date must be YYYY-MM-DD and minutes must be 15, 30, or 60." } }, 400, request);
    return json(getExamContext(getDatabase(), date, budget as 15 | 30 | 60), 200, request);
  } catch (error) { return examError(error, request); }
}
