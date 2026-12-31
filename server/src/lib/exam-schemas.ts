import { z } from "zod";

const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(120);
const confidence = z.union([z.literal(25), z.literal(50), z.literal(75), z.literal(95)]);

export const candidateProposalSchema = z.object({
  artifactId: z.string().uuid().optional(),
  noteId: z.string().uuid().optional(),
  candidates: z.array(z.object({
    slug,
    title: z.string().trim().min(1).max(240),
    evidenceQuote: z.string().trim().min(1).max(4000),
  }).strict()).min(1).max(100),
}).strict().refine((value) => value.artifactId || value.noteId, "artifactId or noteId is required");

export const candidateDecisionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("approve"), slug, title: z.string().trim().min(1).max(240) }).strict(),
  z.object({ action: z.literal("rename"), slug, title: z.string().trim().min(1).max(240) }).strict(),
  z.object({ action: z.literal("merge"), into: slug }).strict(),
  z.object({ action: z.literal("reject"), reason: z.string().trim().min(1).max(1000) }).strict(),
]);

export const rubricElementSchema = z.object({
  id: z.string().regex(/^[a-z0-9_-]+$/).max(80),
  detail: z.string().trim().min(1).max(1000),
  critical: z.boolean(),
  acceptable: z.array(z.string().max(200)).max(20).default([]),
}).strict();

export const questionProposalSchema = z.object({
  id: z.string().uuid().optional(),
  prompt: z.string().trim().min(8).max(8000),
  format: z.enum(["free_recall", "cued_short_answer", "application", "recognition", "coding", "system_design", "debugging", "behavioral_leadership", "behavioral_scope"]),
  difficulty: z.number().int().min(1).max(5),
  estimatedSeconds: z.number().int().min(30).max(3600),
  referenceAnswer: z.string().trim().min(1).max(12000),
  rubric: z.array(rubricElementSchema).min(1).max(30),
  misconceptions: z.array(z.string().trim().min(1).max(1000)).max(20).default([]),
  sources: z.array(z.object({
    artifactId: z.string().uuid(),
    conceptSlug: slug,
    quote: z.string().trim().min(1).max(4000),
    relationship: z.enum(["grounded", "transfer", "prerequisite"]).default("grounded"),
  }).strict()).min(1).max(10),
}).strict();

export const questionImportSchema = z.object({
  requestId: z.string().min(8).max(200),
  questions: z.array(questionProposalSchema).min(1).max(100),
}).strict();

export const questionQcSchema = z.object({
  action: z.enum(["approve", "reject", "request_revision"]),
  version: z.number().int().positive(),
  reviewer: z.string().trim().min(1).max(120).default("human"),
  reason: z.string().max(2000).optional(),
}).strict();

export const examCreateSchema = z.object({
  targetDate: z.string().date().optional(),
  budgetMinutes: z.union([z.literal(15), z.literal(30), z.literal(60)]).default(60),
  requestId: z.string().min(8).max(200),
}).strict();

export const attemptSchema = z.object({
  requestId: z.string().min(8).max(200),
  itemId: z.string().uuid(),
  answer: z.string().max(30000),
  confidence: confidence.nullable(),
  selfLabel: z.enum(["knows", "shaky", "forgot", "doesnt_understand"]).nullable().default(null),
  hintsUsed: z.number().int().min(0).max(4).default(0),
  cueLevel: z.number().int().min(0).max(4).default(0),
  durationSeconds: z.number().int().min(0).max(3600).optional(),
}).strict();

export const timingEventSchema = z.object({
  requestId: z.string().min(8).max(200),
  eventId: z.string().uuid(),
  itemId: z.string().uuid().nullable().default(null),
  eventType: z.enum([
    "item_shown", "first_input", "approach_stated", "hint_used", "confidence_selected", "submitted",
    "section_started", "section_completed", "coding_milestone", "system_design_phase", "verdict_recorded",
  ]),
  eventAt: z.string().datetime(),
  metadata: z.record(z.string(), z.unknown()).default({}),
}).strict().superRefine((event, context) => {
  const sessionEvent = event.eventType === "section_started" || event.eventType === "section_completed";
  if (!sessionEvent && !event.itemId) context.addIssue({ code: "custom", message: "This timing event requires an itemId." });
  if (sessionEvent && event.itemId) context.addIssue({ code: "custom", message: "Section timing events cannot include an itemId." });
  const metadata = event.metadata;
  const allowedMetadata = event.eventType === "hint_used" ? ["hintCount"]
    : event.eventType === "confidence_selected" ? ["confidence"]
      : sessionEvent ? ["section"]
        : event.eventType === "coding_milestone" ? ["milestone"]
          : event.eventType === "system_design_phase" ? ["phase", "action"]
            : event.eventType === "verdict_recorded" ? ["verdict"] : [];
  if (Object.keys(metadata).some((key) => !allowedMetadata.includes(key))) {
    context.addIssue({ code: "custom", message: "Timing event metadata contains an unsupported field." });
  }
  if (event.eventType === "hint_used" && (!Number.isInteger(metadata.hintCount) || Number(metadata.hintCount) < 1 || Number(metadata.hintCount) > 4)) {
    context.addIssue({ code: "custom", message: "Hint count must be between 1 and 4." });
  }
  if (event.eventType === "confidence_selected" && ![25, 50, 75, 95].includes(Number(metadata.confidence))) {
    context.addIssue({ code: "custom", message: "Confidence must be 25, 50, 75, or 95." });
  }
  if ((event.eventType === "section_started" || event.eventType === "section_completed") &&
    !["Today", "Learn", "Exam", "Progress"].includes(String(metadata.section))) {
    context.addIssue({ code: "custom", message: "Unknown exam section." });
  }
  if (event.eventType === "coding_milestone" &&
    !["approach", "first_code", "tests_passed", "self_check", "complexity_stated"].includes(String(metadata.milestone))) {
    context.addIssue({ code: "custom", message: "Unknown coding milestone." });
  }
  if (event.eventType === "system_design_phase" &&
    !( ["requirements", "api", "data_model", "high_level", "deep_dive", "tradeoffs", "bottlenecks", "observability", "rollout"].includes(String(metadata.phase)) &&
      ["started", "completed"].includes(String(metadata.action)))) {
    context.addIssue({ code: "custom", message: "System-design phase requires a known phase and started/completed action." });
  }
  if (event.eventType === "verdict_recorded" &&
    !["knows", "doesnt_know", "forgot", "doesnt_understand"].includes(String(metadata.verdict))) {
    context.addIssue({ code: "custom", message: "Unknown verdict." });
  }
});

export const evidenceSchema = z.object({
  finding: z.enum(["correct", "subtle", "missed", "not_understood"]),
  evidenceQuote: z.string().max(4000).nullable(),
  expectedDetail: z.string().trim().min(1).max(1000),
  explanation: z.string().trim().min(1).max(2000),
}).strict();

export const judgmentSchema = z.object({
  attemptId: z.string().uuid(),
  conceptSlug: slug,
  bucket: z.enum(["knows", "doesnt_know", "forgot", "doesnt_understand"]),
  score: z.number().int().min(0).max(4),
  confidence: confidence.nullable(),
  graderConfidence: z.number().min(0).max(1).default(1),
  rationale: z.string().trim().min(1).max(4000),
  grader: z.string().trim().min(1).max(120),
  rubricVersion: z.number().int().positive(),
  independent: z.boolean(),
  variantPass: z.boolean().default(false),
  evidence: z.array(evidenceSchema).min(1).max(30),
}).strict();

export const gradeSchema = z.object({
  requestId: z.string().min(8).max(200),
  judgments: z.array(judgmentSchema).min(1).max(200),
}).strict();

export const reviseJudgmentSchema = z.object({
  requestId: z.string().min(8).max(200),
  bucket: z.enum(["knows", "doesnt_know", "forgot", "doesnt_understand"]),
  score: z.number().int().min(0).max(4),
  rationale: z.string().trim().min(1).max(4000),
  reason: z.string().trim().min(1).max(2000),
  confidence: confidence.nullable(),
  evidence: z.array(evidenceSchema).min(1).max(30),
}).strict();

export type CandidateProposal = z.infer<typeof candidateProposalSchema>;
export type CandidateDecision = z.infer<typeof candidateDecisionSchema>;
export type QuestionProposal = z.infer<typeof questionProposalSchema>;
export type ExamCreate = z.infer<typeof examCreateSchema>;
export type AttemptInput = z.infer<typeof attemptSchema>;
export type TimingEventInput = z.infer<typeof timingEventSchema>;
export type GradeInput = z.infer<typeof gradeSchema>;
