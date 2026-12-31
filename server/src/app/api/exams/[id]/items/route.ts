import { getDatabase } from "../../../../../lib/db";
import { requireAgent } from "../../../../../lib/agent-auth";
import { questionImportSchema } from "../../../../../lib/exam-schemas";
import { importQuestions } from "../../../../../lib/exam-service";
import { examBody, examError, examGuard, json, optionsResponse } from "../../../../../lib/exam-http";

export const OPTIONS = optionsResponse;

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const denied = examGuard(request, true);
  if (denied) return denied;
  const auth = requireAgent(request, "propose_questions");
  if ("response" in auth) return auth.response;
  const parsed = await examBody(request, questionImportSchema);
  if (parsed.response) return parsed.response;
  try {
    const result = importQuestions(getDatabase(), (await context.params).id, parsed.data!);
    return json({ ...result.response, replayed: result.replayed }, result.replayed ? 200 : 201, request);
  } catch (error) { return examError(error, request); }
}
