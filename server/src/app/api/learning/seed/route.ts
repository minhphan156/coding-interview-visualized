import { getDatabase } from "../../../../lib/db";
import { checkRequest, invalidBody, json, optionsResponse, readJson } from "../../../../lib/http";
import { seedConcepts } from "../../../../lib/repository";
import { seedSchema } from "../../../../lib/schemas";

export async function POST(request: Request) {
  const denied = checkRequest(request, { write: true });
  if (denied) return denied;
  const body = await readJson(request);
  if (body.response) return body.response;
  const parsed = seedSchema.safeParse(body.value);
  if (!parsed.success) return invalidBody(parsed.error, request);
  try {
    seedConcepts(getDatabase(), parsed.data);
    return json({ ok: true, seeded: parsed.data.concepts.length }, 200, request);
  } catch {
    return json({ error: { code: "DATABASE_ERROR", message: "Could not seed the learning registry." } }, 500, request);
  }
}

export function OPTIONS(request: Request) {
  return optionsResponse(request);
}
