import { getDatabase } from "../../../lib/db";
import { checkRequest, json, optionsResponse } from "../../../lib/http";
import { exportDatabase } from "../../../lib/repository";

export function GET(request: Request) {
  const denied = checkRequest(request);
  if (denied) return denied;
  try {
    return json(exportDatabase(getDatabase()), 200, request);
  } catch {
    return json({ error: { code: "DATABASE_ERROR", message: "Could not export saved progress." } }, 500, request);
  }
}

export function OPTIONS(request: Request) {
  return optionsResponse(request);
}
