#!/usr/bin/env node
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createHash } from "node:crypto";

const require = createRequire(import.meta.url);
const ts = require("typescript");
require.extensions[".ts"] = (module, filename) => {
  const source = readFileSync(filename, "utf8");
  module._compile(ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText, filename);
};
const { getDatabase } = require("./lib/db.ts");
const service = require("./lib/exam-service.ts");
const { attemptSchema, gradeSchema } = require("./lib/exam-schemas.ts");
const { saveNote } = require("./lib/repository.ts");
const agent = process.env.CIV_MCP_AGENT ?? "unconfigured";

function permissions() {
  try {
    const text = process.env.CIV_MCP_PERMISSIONS ?? readFileSync(resolve(process.env.CIV_MCP_PERMISSIONS_FILE ?? "server/mcp-permissions.json"), "utf8");
    const parsed = JSON.parse(text);
    const record = parsed[agent];
    return Array.isArray(record) ? record : Array.isArray(record?.tools) ? record.tools : [];
  } catch { return []; }
}
const tools = [
  { name: "get_learning_state", description: "Return current exam status, due counts, and open reteach items.", inputSchema: { type: "object", properties: { date: { type: "string" } }, additionalProperties: false } },
  { name: "read_daily_notes", description: "Read saved Markdown notes for an inclusive date range.", inputSchema: { type: "object", properties: { from: { type: "string" }, to: { type: "string" } }, required: ["from", "to"], additionalProperties: false } },
  { name: "get_concepts", description: "Read concepts by ids or title substring, including ledger state and schedule.", inputSchema: { type: "object", properties: { ids: { type: "array", items: { type: "string" } }, topic: { type: "string" } }, additionalProperties: false } },
  { name: "get_due_concepts", description: "Read concepts due by a given UTC date.", inputSchema: { type: "object", properties: { date: { type: "string" }, limit: { type: "integer", minimum: 1, maximum: 200 } }, required: ["date"], additionalProperties: false } },
  { name: "create_daily_exam", description: "Create a deterministic exam using approved questions and ledger priorities.", inputSchema: { type: "object", properties: { date: { type: "string" }, durationMin: { type: "integer", enum: [15, 30, 60] }, requestId: { type: "string" } }, required: ["date", "durationMin", "requestId"], additionalProperties: false } },
  { name: "propose_questions", description: "Propose source-grounded versioned questions. They remain hidden pending QC.", inputSchema: { type: "object", properties: { examId: { type: "string" }, questions: { type: "array", items: { type: "object" } }, requestId: { type: "string" } }, required: ["examId", "questions", "requestId"], additionalProperties: false } },
  { name: "start_exam", description: "Start or resume an exam and receive only student-safe questions.", inputSchema: { type: "object", properties: { examId: { type: "string" }, requestId: { type: "string" } }, required: ["examId", "requestId"], additionalProperties: false } },
  { name: "submit_answer", description: "Persist an answer, confidence, hintsUsed, and cueLevel before any feedback is shown.", inputSchema: { type: "object", properties: { examId: { type: "string" }, questionId: { type: "string" }, answer: { type: "string" }, confidence: { type: ["integer", "null"], enum: [25, 50, 75, 95, null] }, hintsUsed: { type: "integer", minimum: 0, maximum: 4 }, cueLevel: { type: "integer", minimum: 0, maximum: 4 }, requestId: { type: "string" } }, required: ["examId", "questionId", "answer", "confidence", "requestId"], additionalProperties: false } },
  { name: "submit_judgment", description: "Forward the exam-service grade contract for every concept on the attempt. The service derives independence from hints and cues and decides unfamiliar variants.", inputSchema: { type: "object", properties: { examId: { type: "string" }, requestId: { type: "string" }, judgments: { type: "array", minItems: 1, items: { type: "object", properties: { attemptId: { type: "string" }, conceptSlug: { type: "string" }, bucket: { type: "string", enum: ["knows", "doesnt_know", "forgot", "doesnt_understand"] }, score: { type: "integer", minimum: 0, maximum: 4 }, confidence: { type: ["integer", "null"] }, graderConfidence: { type: "number" }, rationale: { type: "string" }, grader: { type: "string" }, rubricVersion: { type: "integer" }, independent: { type: "boolean" }, variantPass: { type: "boolean" }, evidence: { type: "array", items: { type: "object" } } }, required: ["attemptId", "conceptSlug", "bucket", "score", "confidence", "rationale", "grader", "rubricVersion", "independent", "variantPass", "evidence"] } } }, required: ["examId", "requestId", "judgments"], additionalProperties: false } },
  { name: "review_judgment", description: "Append an appeal correction that supersedes the old judgment without deleting history.", inputSchema: { type: "object", properties: { judgmentId: { type: "string" }, decision: { type: "string", enum: ["uphold", "revise"] }, correction: { type: "object" }, reason: { type: "string" }, requestId: { type: "string" } }, required: ["judgmentId", "decision", "reason", "requestId"], additionalProperties: false } },
  { name: "finalize_exam", description: "Close a fully judged exam and return bucket counts, evidence, reteach, and next actions.", inputSchema: { type: "object", properties: { examId: { type: "string" }, requestId: { type: "string" } }, required: ["examId", "requestId"], additionalProperties: false } },
  { name: "get_schedule", description: "Read scheduled reviews in an inclusive UTC date range.", inputSchema: { type: "object", properties: { from: { type: "string" }, to: { type: "string" } }, required: ["from", "to"], additionalProperties: false } },
  { name: "append_daily_note", description: "Append one date-stamped Markdown artifact without arbitrary file access.", inputSchema: { type: "object", properties: { date: { type: "string" }, text: { type: "string" }, requestId: { type: "string" } }, required: ["date", "text", "requestId"], additionalProperties: false } },
];
const readTools = new Set(["get_learning_state", "read_daily_notes", "get_concepts", "get_due_concepts", "get_schedule"]);
function uuidFrom(value) {
  const hex = createHash("sha256").update(value).digest("hex").slice(0, 32).split("");
  hex[12] = "4";
  hex[16] = ((parseInt(hex[16], 16) & 3) | 8).toString(16);
  const s = hex.join("");
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20)}`;
}
function withResult(value, replayed) { return { ...value, replayed }; }
function schemaError(error) {
  return error.issues.map((issue) => `${issue.path.join(".") || "body"}: ${issue.message}`).join("; ");
}

function callTool(name, args) {
  const db = getDatabase();
  if (name === "get_learning_state") {
    const learning = require("./lib/repository.ts").listLearning(db);
    const activeExam = db.prepare("SELECT id, status, target_date AS targetDate FROM exam_sessions WHERE status IN ('planned','in_progress','submitted') ORDER BY created_at DESC LIMIT 1").get();
    return { dueCount: learning.due.length, counts: learning.counts, activeExam: activeExam ?? null, reteachCount: service.getReteachQueue(db).length };
  }
  if (name === "read_daily_notes") {
    return { notes: db.prepare("SELECT id, body_md AS text, created_at AS createdAt, updated_at AS updatedAt FROM notes WHERE deleted_at IS NULL AND substr(updated_at, 1, 10) BETWEEN ? AND ? ORDER BY updated_at").all(args.from, args.to) };
  }
  if (name === "get_concepts") {
    const clauses = [];
    const values = [];
    if (Array.isArray(args.ids) && args.ids.length) { clauses.push(`c.id IN (${args.ids.map(() => "?").join(",")})`); values.push(...args.ids); }
    if (args.topic) { clauses.push("c.title LIKE ?"); values.push(`%${args.topic}%`); }
    const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
    return { concepts: db.prepare(`SELECT c.id, c.title, c.state, cp.next_review_at AS nextReviewAt,
      cp.independent_passes AS independentPasses, cp.lapse_count AS lapseCount FROM concepts c
      LEFT JOIN concept_profile cp ON cp.concept_slug = c.id ${where} ORDER BY c.title`).all(...values) };
  }
  if (name === "get_due_concepts") {
    const end = `${args.date}T23:59:59.999Z`;
    return { concepts: db.prepare("SELECT id, title, state, next_review_at AS nextReviewAt FROM concepts WHERE next_review_at <= ? ORDER BY next_review_at LIMIT ?")
      .all(Date.parse(end), args.limit ?? 100) };
  }
  if (name === "create_daily_exam") {
    const result = service.createExam(db, { targetDate: args.date, budgetMinutes: args.durationMin, requestId: args.requestId });
    return withResult(result.response, result.replayed);
  }
  if (name === "propose_questions") {
    const result = service.importQuestions(db, args.examId, { requestId: args.requestId, questions: args.questions }, agent);
    return withResult(result.response, result.replayed);
  }
  if (name === "start_exam") {
    const exam = service.startExam(db, args.examId);
    service.audit(db, agent, name, "exam", args.examId, "ok", {});
    return exam;
  }
  if (name === "submit_answer") {
    const item = db.prepare("SELECT id FROM exam_items WHERE session_id = ? AND question_id = ? ORDER BY position LIMIT 1").get(args.examId, args.questionId);
    if (!item) throw new Error("Question is not part of this exam.");
    const parsed = attemptSchema.safeParse({ requestId: args.requestId, itemId: item.id, answer: args.answer,
      confidence: args.confidence, selfLabel: null, hintsUsed: args.hintsUsed ?? 0, cueLevel: args.cueLevel ?? 0 });
    if (!parsed.success) throw new Error(schemaError(parsed.error));
    const result = service.submitAttempt(db, args.examId, parsed.data);
    return withResult(result.response, result.replayed);
  }
  if (name === "submit_judgment") {
    const parsed = gradeSchema.safeParse({ requestId: args.requestId, judgments: args.judgments });
    if (!parsed.success) throw new Error(schemaError(parsed.error));
    const result = service.gradeExam(db, args.examId, parsed.data, agent);
    return withResult(result.response, result.replayed);
  }
  if (name === "review_judgment") {
    if (args.decision === "uphold") {
      service.audit(db, agent, "review_judgment_upheld", "judgment", args.judgmentId, "ok", { reason: args.reason });
      return { status: "upheld", judgmentId: args.judgmentId };
    }
    if (!args.correction) throw new Error("A correction payload is required when revising.");
    const result = service.reviseJudgment(db, args.judgmentId, { requestId: args.requestId, reason: args.reason, ...args.correction }, agent);
    return withResult(result.response, result.replayed);
  }
  if (name === "finalize_exam") return service.finalizeExam(db, args.examId);
  if (name === "get_schedule") {
    return { reviews: db.prepare("SELECT id AS conceptId, title, next_review_at AS dueAt, state FROM concepts WHERE next_review_at BETWEEN ? AND ? ORDER BY next_review_at, id")
      .all(Date.parse(`${args.from}T00:00:00.000Z`), Date.parse(`${args.to}T23:59:59.999Z`)) };
  }
  if (name === "append_daily_note") {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(args.date) || typeof args.text !== "string" || args.text.trim().length === 0 || args.text.length > 200_000) throw new Error("A valid date and non-empty note text are required.");
    const id = uuidFrom(args.requestId);
    const timestamp = new Date(`${args.date}T12:00:00.000Z`).toISOString();
    const result = serviceAppendNote(db, args.requestId, { id, body_md: args.text, created_at: timestamp, updated_at: timestamp });
    return result;
  }
  throw new Error(`Unknown tool: ${name}`);
}
function serviceAppendNote(db, requestId, note) {
  const hash = createHash("sha256").update(JSON.stringify(note)).digest("hex");
  const previous = db.prepare("SELECT request_hash, response_json FROM idempotency_keys WHERE key = ?").get(requestId);
  if (previous) {
    if (previous.request_hash !== hash) throw new Error("Idempotency key conflict.");
    return { ...JSON.parse(previous.response_json), replayed: true };
  }
  const saved = db.transaction(() => {
    const result = saveNote(db, note);
    const response = { revision: result.updated_at, entryId: result.id };
    db.prepare("INSERT INTO idempotency_keys (key, request_hash, response_json, created_at) VALUES (?, ?, ?, ?)")
      .run(requestId, hash, JSON.stringify(response), new Date().toISOString());
    service.audit(db, agent, "append_daily_note", "note", result.id, "ok", { date: note.updated_at.slice(0, 10) });
    return response;
  }).immediate();
  return { ...saved, replayed: false };
}

function send(message) { process.stdout.write(`${JSON.stringify(message)}\n`); }
async function handle(message) {
  const { id, method, params } = message;
  if (method === "notifications/initialized" || method === "notifications/cancelled") return;
  if (method === "initialize") return send({ jsonrpc: "2.0", id, result: { protocolVersion: "2025-03-26", capabilities: { tools: {} }, serverInfo: { name: "coding-interview-visualized", version: "1.0.0" } } });
  if (method === "ping") return send({ jsonrpc: "2.0", id, result: {} });
  if (method === "tools/list") return send({ jsonrpc: "2.0", id, result: { tools } });
  if (method === "tools/call") {
    const name = params?.name;
    const args = params?.arguments ?? {};
    const allowed = permissions();
    if (!allowed.includes(name)) {
      try { service.audit(getDatabase(), agent, name ?? "unknown_tool", "mcp", null, "denied", { reason: "permission_denied" }); } catch (error) { process.stderr.write(`${error}\n`); }
      return send({ jsonrpc: "2.0", id, result: { isError: true, content: [{ type: "text", text: "Permission denied by the local MCP agent policy." }] } });
    }
    try {
      const result = callTool(name, args);
      if (readTools.has(name)) service.audit(getDatabase(), agent, name, "mcp", null, "ok", {});
      return send({ jsonrpc: "2.0", id, result: { content: [{ type: "text", text: JSON.stringify(result) }] } });
    } catch (error) {
      try { service.audit(getDatabase(), agent, name, "mcp", null, "error", { message: error instanceof Error ? error.message : String(error) }); } catch { /* preserve protocol response */ }
      return send({ jsonrpc: "2.0", id, result: { isError: true, content: [{ type: "text", text: error instanceof Error ? error.message : String(error) }] } });
    }
  }
  if (id !== undefined) send({ jsonrpc: "2.0", id, error: { code: -32601, message: "Method not found" } });
}

let buffer = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  buffer += chunk;
  let index;
  while ((index = buffer.indexOf("\n")) >= 0) {
    const line = buffer.slice(0, index).trim();
    buffer = buffer.slice(index + 1);
    if (!line) continue;
    try { void handle(JSON.parse(line)); }
    catch (error) { process.stderr.write(`Invalid MCP message: ${error instanceof Error ? error.message : String(error)}\n`); }
  }
});
