import { getDatabase } from "../../../lib/db";
import { checkRequest, json, optionsResponse } from "../../../lib/http";
import { listProgress } from "../../../lib/repository";

export function OPTIONS(request: Request) {
  return optionsResponse(request);
}

export function GET(request: Request) {
  const denied = checkRequest(request);
  if (denied) return denied;
  try {
    return json(listProgress(getDatabase()), 200, request);
  } catch {
    return json({ error: { code: "DATABASE_ERROR", message: "Could not read saved progress." } }, 500, request);
  }
}
