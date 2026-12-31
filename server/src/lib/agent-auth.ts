import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { timingSafeEqual } from "node:crypto";
import { getDatabase } from "./db";
import { audit } from "./exam-service";
import { errorResponse } from "./http";

type Agent = { token: string; permissions: string[] };
type AgentConfig = Record<string, Agent>;

function loadConfig(): AgentConfig {
  try {
    const raw = process.env.CIV_AGENT_CONFIG ?? readFileSync(resolve(process.env.CIV_AGENT_CONFIG_FILE ?? "server/agent-permissions.json"), "utf8");
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return parsed as AgentConfig;
  } catch { return {}; }
}
function sameSecret(left: string, right: string) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function requireAgent(request: Request, permission: string): { agent: string } | { response: Response } {
  const agent = request.headers.get("x-civ-agent") ?? "unknown";
  const token = request.headers.get("x-civ-agent-token") ?? "";
  const config = loadConfig();
  const record = config[agent];
  const authorized = Boolean(record && Array.isArray(record.permissions) && record.permissions.includes(permission) &&
    typeof record.token === "string" && sameSecret(record.token, token));
  if (!authorized) {
    try { audit(getDatabase(), agent, "unauthorized", "api", new URL(request.url).pathname, "denied", { permission }); } catch { /* auth denial still fails closed if audit storage is unavailable */ }
    return { response: errorResponse("AGENT_UNAUTHORIZED", "This agent is not authorized for the requested operation.", 403, request) };
  }
  return { agent };
}
