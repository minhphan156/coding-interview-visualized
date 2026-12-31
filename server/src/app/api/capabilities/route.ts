import { SCHEMA_VERSION } from "../../../lib/db";
import { checkRequest, json, optionsResponse } from "../../../lib/http";

export function GET(request: Request) {
  const denied = checkRequest(request);
  if (denied) return denied;
  return json({ apiVersion: 1, schemaVersion: SCHEMA_VERSION, features: ["concept-candidates", "versioned-questions", "timed-exams", "evidence-grading", "appeals", "reteach-queue", "interview-readiness", "mcp-stdio", "sqlite-backups"] }, 200, request);
}
export function OPTIONS(request: Request) { return optionsResponse(request); }
