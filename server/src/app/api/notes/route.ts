import { getDatabase } from "../../../lib/db";
import { checkRequest, errorResponse, invalidBody, json, optionsResponse, readJson } from "../../../lib/http";
import { getLastVisitAt, listNotes, saveNote } from "../../../lib/repository";
import { noteWriteSchema } from "../../../lib/schemas";

export function GET(request: Request) {
  const denied = checkRequest(request);
  if (denied) return denied;
  try {
    const db = getDatabase();
    return json({ notes: listNotes(db), last_visit_at: getLastVisitAt(db) }, 200, request);
  } catch {
    return errorResponse("DATABASE_ERROR", "Could not load saved notes.", 500, request);
  }
}

export async function POST(request: Request) {
  const denied = checkRequest(request, { write: true });
  if (denied) return denied;
  const body = await readJson(request);
  if (body.response) return body.response;
  const parsed = noteWriteSchema.safeParse(body.value);
  if (!parsed.success) return invalidBody(parsed.error, request);
  try {
    return json(saveNote(getDatabase(), parsed.data), 201, request);
  } catch {
    return errorResponse("DATABASE_ERROR", "Could not save the note.", 500, request);
  }
}

export function OPTIONS(request: Request) {
  return optionsResponse(request);
}
