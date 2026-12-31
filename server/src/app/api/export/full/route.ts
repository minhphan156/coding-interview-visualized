import { getDatabase } from "../../../../lib/db";
import { requireAgent } from "../../../../lib/agent-auth";
import { checkRequest, json, optionsResponse } from "../../../../lib/http";
import { exportFullDatabase } from "../../../../lib/repository";

export function GET(request: Request) {
  const denied = checkRequest(request);
  if (denied) return denied;
  const auth = requireAgent(request, "export_full");
  if ("response" in auth) return auth.response;
  try {
    return json(exportFullDatabase(getDatabase()), 200, request);
  } catch {
    return json({ error: { code: "DATABASE_ERROR", message: "Could not export the full database." } }, 500, request);
  }
}

export function OPTIONS(request: Request) {
  return optionsResponse(request);
}
