import { getDatabase } from "../../../../../lib/db";
import { requireAgent } from "../../../../../lib/agent-auth";
import { questionQcSchema } from "../../../../../lib/exam-schemas";
import { reviewQuestion } from "../../../../../lib/exam-service";
import { examBody, examError, examGuard, json, optionsResponse } from "../../../../../lib/exam-http";

export const OPTIONS = optionsResponse;

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const denied = examGuard(request, true);
  if (denied) return denied;
  const auth = requireAgent(request, "review_questions");
  if ("response" in auth) return auth.response;
  const parsed = await examBody(request, questionQcSchema);
  if (parsed.response) return parsed.response;
  try { return json(reviewQuestion(getDatabase(), (await context.params).id, parsed.data!), 200, request); }
  catch (error) { return examError(error, request); }
}
