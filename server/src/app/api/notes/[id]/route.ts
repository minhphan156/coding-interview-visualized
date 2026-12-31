import { getDatabase } from "../../../../lib/db";
import { checkRequest, errorResponse, invalidBody, json, optionsResponse, readJson } from "../../../../lib/http";
import { deleteNote, saveNote } from "../../../../lib/repository";
import { noteWriteSchema } from "../../../../lib/schemas";

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = checkRequest(request, { write: true });
  if (denied) return denied;
  const { id } = await params;
  const body = await readJson(request);
  if (body.response) return body.response;
  const parsed = noteWriteSchema.safeParse(body.value);
  if (!parsed.success) return invalidBody(parsed.error, request);
  if (parsed.data.id !== id) return errorResponse("NOTE_ID_MISMATCH", "The note id must match the URL.", 400, request);
  try {
    return json(saveNote(getDatabase(), parsed.data), 200, request);
  } catch {
    return errorResponse("DATABASE_ERROR", "Could not update the note.", 500, request);
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = checkRequest(request, { write: true });
  if (denied) return denied;
  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    return errorResponse("INVALID_NOTE_ID", "The note id must be a UUID.", 400, request);
  }
  try {
    const note = deleteNote(getDatabase(), id);
    return note ? json(note, 200, request) : errorResponse("NOTE_NOT_FOUND", "The note does not exist.", 404, request);
  } catch {
    return errorResponse("DATABASE_ERROR", "Could not delete the note.", 500, request);
  }
}

export function OPTIONS(request: Request) {
  return optionsResponse(request);
}
