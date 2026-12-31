import { getDatabase } from "../../../../../lib/db";
import { attemptSchema } from "../../../../../lib/exam-schemas";
import { submitAttempt } from "../../../../../lib/exam-service";
import { examBody, examError, examGuard, json, optionsResponse } from "../../../../../lib/exam-http";

export const OPTIONS = optionsResponse;

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const denied = examGuard(request, true);
  if (denied) return denied;
  const parsed = await examBody(request, attemptSchema);
  if (parsed.response) return parsed.response;
  try {
    const result = submitAttempt(getDatabase(), (await context.params).id, parsed.data!);
    return json({ ...(result.response as Record<string, unknown>), replayed: result.replayed }, result.replayed ? 200 : 201, request);
  } catch (error) { return examError(error, request); }
}
