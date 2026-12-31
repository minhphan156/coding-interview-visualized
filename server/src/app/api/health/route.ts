import { getDatabase, SCHEMA_VERSION } from "../../../lib/db";
import { checkRequest, json, optionsResponse } from "../../../lib/http";

export function OPTIONS(request: Request) {
  return optionsResponse(request);
}

export function GET(request: Request) {
  const denied = checkRequest(request);
  if (denied) return denied;
  try {
    getDatabase();
    return json({ ok: true, schemaVersion: SCHEMA_VERSION }, 200, request);
  } catch {
    return json({ error: { code: "DATABASE_UNAVAILABLE", message: "The local database could not be opened." } }, 500, request);
  }
}
