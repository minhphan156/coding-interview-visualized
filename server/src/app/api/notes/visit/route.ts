import { getDatabase } from "../../../../lib/db";
import { checkRequest, invalidBody, json, optionsResponse, readJson } from "../../../../lib/http";
import { recordVisit } from "../../../../lib/repository";
import { visitSchema } from "../../../../lib/schemas";

export async function POST(request: Request) {
  const denied = checkRequest(request, { write: true });
  if (denied) return denied;
  const body = await readJson(request);
  if (body.response) return body.response;
  const parsed = visitSchema.safeParse(body.value);
  if (!parsed.success) return invalidBody(parsed.error, request);
  try {
    return json(recordVisit(getDatabase(), parsed.data.fallback_last_visit_at), 200, request);
  } catch {
    return json({ error: { code: "DATABASE_ERROR", message: "Could not record this visit." } }, 500, request);
  }
}

export function OPTIONS(request: Request) {
  return optionsResponse(request);
}
