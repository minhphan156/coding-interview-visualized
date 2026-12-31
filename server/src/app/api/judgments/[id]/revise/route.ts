import { getDatabase } from "../../../../../lib/db";
import { requireAgent } from "../../../../../lib/agent-auth";
import { reviseJudgmentSchema } from "../../../../../lib/exam-schemas";
import { reviseJudgment } from "../../../../../lib/exam-service";
import { examBody, examError, examGuard, json, optionsResponse } from "../../../../../lib/exam-http";

export const OPTIONS = optionsResponse;

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const denied = examGuard(request, true);
  if (denied) return denied;
  const auth = requireAgent(request, "revise_judgment");
  if ("response" in auth) return auth.response;
  const parsed = await examBody(request, reviseJudgmentSchema);
  if (parsed.response) return parsed.response;
  try {
    const result = reviseJudgment(getDatabase(), (await context.params).id, parsed.data!, auth.agent);
    return json({ ...result.response, replayed: result.replayed }, result.replayed ? 200 : 201, request);
  } catch (error) { return examError(error, request); }
}
