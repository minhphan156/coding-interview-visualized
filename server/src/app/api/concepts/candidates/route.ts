import { getDatabase } from "../../../../lib/db";
import { requireAgent } from "../../../../lib/agent-auth";
import { candidateProposalSchema } from "../../../../lib/exam-schemas";
import { listCandidates, proposeConcepts } from "../../../../lib/exam-service";
import { examBody, examError, examGuard, json, optionsResponse } from "../../../../lib/exam-http";

export const OPTIONS = optionsResponse;

export function GET(request: Request) {
  const denied = examGuard(request);
  if (denied) return denied;
  return json({ candidates: listCandidates(getDatabase()) }, 200, request);
}

export async function POST(request: Request) {
  const denied = examGuard(request, true);
  if (denied) return denied;
  const auth = requireAgent(request, "propose_concepts");
  if ("response" in auth) return auth.response;
  const parsed = await examBody(request, candidateProposalSchema);
  if (parsed.response) return parsed.response;
  try { return json(proposeConcepts(getDatabase(), parsed.data!), 201, request); }
  catch (error) { return examError(error, request); }
}
