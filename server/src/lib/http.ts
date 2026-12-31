import { z } from "zod";

export const MAX_BODY_BYTES = 1024 * 1024;
const allowedFixedOrigins = new Set(["https://minhphan156.github.io"]);

export function isAllowedOrigin(origin: string | null): boolean {
  if (origin === null) return true;
  if (allowedFixedOrigins.has(origin)) return true;
  try {
    const parsed = new URL(origin);
    return parsed.protocol === "http:" &&
      (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1") &&
      parsed.username === "" && parsed.password === "";
  } catch {
    return false;
  }
}

export function json(data: unknown, status = 200, request?: Request, extraHeaders: HeadersInit = {}): Response {
  const headers = new Headers(extraHeaders);
  headers.set("Content-Type", "application/json; charset=utf-8");
  headers.set("Cache-Control", "no-store");
  headers.append("Vary", "Origin");
  const origin = request?.headers.get("origin") ?? null;
  if (origin && isAllowedOrigin(origin)) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Allow-Methods", "GET, PUT, POST, DELETE, OPTIONS");
    headers.set("Access-Control-Allow-Headers", "Content-Type, X-CIV-Client, X-CIV-Agent, X-CIV-Agent-Token");
    headers.set("Access-Control-Max-Age", "600");
    if (request?.headers.get("access-control-request-private-network") === "true") {
      headers.set("Access-Control-Allow-Private-Network", "true");
    }
  }
  return Response.json(data, { status, headers });
}

export function errorResponse(code: string, message: string, status: number, request?: Request): Response {
  return json({ error: { code, message } }, status, request);
}

export function checkRequest(request: Request, options: { write?: boolean } = {}): Response | null {
  const origin = request.headers.get("origin");
  if (!isAllowedOrigin(origin)) {
    return errorResponse("ORIGIN_NOT_ALLOWED", "This origin is not allowed.", 403, request);
  }
  if (options.write && request.headers.get("x-civ-client") !== "1") {
    return errorResponse("CLIENT_HEADER_REQUIRED", "Writes require X-CIV-Client: 1.", 403, request);
  }
  return null;
}

export function optionsResponse(request: Request): Response {
  const denied = checkRequest(request);
  if (denied) return denied;
  const response = json({ ok: true }, 200, request, { Allow: "GET, PUT, POST, DELETE, OPTIONS" });
  response.headers.delete("Content-Type");
  return new Response(null, { status: 204, headers: response.headers });
}

export async function readJson(request: Request): Promise<{ value?: unknown; response?: Response }> {
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
    return { response: errorResponse("PAYLOAD_TOO_LARGE", "Request bodies must be 1 MB or smaller.", 413, request) };
  }
  const text = await request.text();
  if (new TextEncoder().encode(text).byteLength > MAX_BODY_BYTES) {
    return { response: errorResponse("PAYLOAD_TOO_LARGE", "Request bodies must be 1 MB or smaller.", 413, request) };
  }
  try {
    return { value: JSON.parse(text) as unknown };
  } catch {
    return { response: errorResponse("INVALID_JSON", "Request body must be valid JSON.", 400, request) };
  }
}

export function invalidBody(error: z.ZodError, request: Request): Response {
  const message = error.issues.map((issue) => `${issue.path.join(".") || "body"}: ${issue.message}`).join("; ");
  return errorResponse("VALIDATION_ERROR", message, 400, request);
}
