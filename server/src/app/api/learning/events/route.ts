import { getDatabase } from "../../../../lib/db";
import { checkRequest, errorResponse, invalidBody, json, optionsResponse, readJson } from "../../../../lib/http";
import { recordLearningEvent } from "../../../../lib/repository";
import { learningEventSchema } from "../../../../lib/schemas";

export async function POST(request: Request) {
  const denied = checkRequest(request, { write: true });
  if (denied) return denied;
  const body = await readJson(request);
  if (body.response) return body.response;
  const parsed = learningEventSchema.safeParse(body.value);
  if (!parsed.success) return invalidBody(parsed.error, request);
  try {
    const result = recordLearningEvent(getDatabase(), parsed.data);
    if (!result) return errorResponse("CONCEPT_NOT_FOUND", "Seed this concept before recording an event.", 404, request);
    return json(result, 201, request);
  } catch {
    return errorResponse("DATABASE_ERROR", "Could not record the learning event.", 500, request);
  }
}

export function OPTIONS(request: Request) {
  return optionsResponse(request);
}
