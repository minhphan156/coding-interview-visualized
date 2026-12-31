import { getDatabase } from "../../../../lib/db";
import { checkRequest, errorResponse, invalidBody, json, optionsResponse, readJson } from "../../../../lib/http";
import { saveProgress } from "../../../../lib/repository";
import { progressKeySchema, progressWriteSchema } from "../../../../lib/schemas";

type RouteContext = { params: Promise<{ key: string }> };

export async function PUT(request: Request, { params }: RouteContext) {
  const denied = checkRequest(request, { write: true });
  if (denied) return denied;
  const { key: rawKey } = await params;
  let key: string;
  try {
    key = decodeURIComponent(rawKey);
  } catch {
    return errorResponse("INVALID_KEY", "The progress key is not valid URL encoding.", 400, request);
  }
  const parsedKey = progressKeySchema.safeParse(key);
  if (!parsedKey.success) return errorResponse("INVALID_KEY", "The progress key is not allowed.", 400, request);
  const body = await readJson(request);
  if (body.response) return body.response;
  const parsed = progressWriteSchema.safeParse(body.value);
  if (!parsed.success) return invalidBody(parsed.error, request);
  try {
    return json(saveProgress(getDatabase(), key, parsed.data), 200, request);
  } catch {
    return errorResponse("DATABASE_ERROR", "Could not save progress.", 500, request);
  }
}

export function OPTIONS(request: Request) {
  return optionsResponse(request);
}
