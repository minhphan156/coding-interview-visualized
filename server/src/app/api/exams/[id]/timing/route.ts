import { getDatabase } from "../../../../../lib/db";
import { timingEventSchema } from "../../../../../lib/exam-schemas";
import { getExamTiming, recordTimingEvent } from "../../../../../lib/exam-service";
import { examBody, examError, examGuard, json, optionsResponse } from "../../../../../lib/exam-http";

export const OPTIONS = optionsResponse;

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const denied = examGuard(request);
  if (denied) return denied;
  try { return json(getExamTiming(getDatabase(), (await context.params).id), 200, request); }
  catch (error) { return examError(error, request); }
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const denied = examGuard(request, true);
  if (denied) return denied;
  const parsed = await examBody(request, timingEventSchema);
  if (parsed.response) return parsed.response;
  try {
    const result = recordTimingEvent(getDatabase(), (await context.params).id, parsed.data!);
    return json(result, result.replayed ? 200 : 201, request);
  } catch (error) { return examError(error, request); }
}
