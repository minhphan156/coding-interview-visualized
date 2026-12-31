import { getDatabase } from "../../../../../lib/db";
import { requireAgent } from "../../../../../lib/agent-auth";
import { getGradingContext } from "../../../../../lib/exam-service";
import { examError, examGuard, json, optionsResponse } from "../../../../../lib/exam-http";

export const OPTIONS = optionsResponse;

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const denied = examGuard(request);
  if (denied) return denied;
  const auth = requireAgent(request, "read_grading");
  if ("response" in auth) return auth.response;
  try { return json(getGradingContext(getDatabase(), (await context.params).id), 200, request); }
  catch (error) { return examError(error, request); }
}
