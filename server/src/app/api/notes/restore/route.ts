import { getDatabase } from "../../../../lib/db";
import { checkRequest, errorResponse, invalidBody, json, optionsResponse, readJson } from "../../../../lib/http";
import { restoreNotes } from "../../../../lib/repository";
import { noteRestoreSchema } from "../../../../lib/schemas";

export async function POST(request: Request) {
  const denied = checkRequest(request, { write: true });
  if (denied) return denied;
  const body = await readJson(request);
  if (body.response) return body.response;
  const parsed = noteRestoreSchema.safeParse(body.value);
  if (!parsed.success) return invalidBody(parsed.error, request);
  try {
    return json({ ok: true, ...restoreNotes(getDatabase(), parsed.data) }, 200, request);
  } catch {
    return errorResponse("DATABASE_ERROR", "Could not restore notes.", 500, request);
  }
}

export function OPTIONS(request: Request) {
  return optionsResponse(request);
}
