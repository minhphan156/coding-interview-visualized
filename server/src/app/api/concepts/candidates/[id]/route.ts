import { getDatabase } from "../../../../../lib/db";
import { candidateDecisionSchema } from "../../../../../lib/exam-schemas";
import { decideCandidate } from "../../../../../lib/exam-service";
import { examBody, examError, examGuard, json, optionsResponse } from "../../../../../lib/exam-http";

export const OPTIONS = optionsResponse;

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const denied = examGuard(request, true);
  if (denied) return denied;
  const parsed = await examBody(request, candidateDecisionSchema);
  if (parsed.response) return parsed.response;
  try { return json(decideCandidate(getDatabase(), (await context.params).id, parsed.data!), 200, request); }
  catch (error) { return examError(error, request); }
}
