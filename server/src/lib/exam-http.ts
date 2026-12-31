import { z } from "zod";
import { ExamError } from "./exam-service";
import { checkRequest, errorResponse, invalidBody, json, optionsResponse, readJson } from "./http";

export function examGuard(request: Request, write = false) {
  return checkRequest(request, { write });
}

export async function examBody<T>(request: Request, schema: z.ZodType<T>): Promise<{ data?: T; response?: Response }> {
  const body = await readJson(request);
  if (body.response) return { response: body.response };
  const parsed = schema.safeParse(body.value);
  if (!parsed.success) return { response: invalidBody(parsed.error, request) };
  return { data: parsed.data };
}

export function examError(error: unknown, request: Request) {
  if (error instanceof ExamError) return errorResponse(error.code, error.message, error.status, request);
  console.error("Exam API operation failed", error);
  return errorResponse("DATABASE_ERROR", "Exam operation could not be completed.", 500, request);
}

export { json, optionsResponse };
