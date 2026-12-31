import { getDatabase } from "../../../../../lib/db";
import { requireAgent } from "../../../../../lib/agent-auth";
import { gradeSchema } from "../../../../../lib/exam-schemas";
import { gradeExam } from "../../../../../lib/exam-service";
import { examBody, examError, examGuard, json, optionsResponse } from "../../../../../lib/exam-http";

export const OPTIONS = optionsResponse;

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const denied = examGuard(request, true);
  if (denied) return denied;
  const auth = requireAgent(request, "grade_exam");
  if ("response" in auth) return auth.response;
  const parsed = await examBody(request, gradeSchema);
  if (parsed.response) return parsed.response;
  try {
    const result = gradeExam(getDatabase(), (await context.params).id, parsed.data!);
    return json({ ...(result.response as Record<string, unknown>), replayed: result.replayed }, result.replayed ? 200 : 201, request);
  } catch (error) { return examError(error, request); }
}
