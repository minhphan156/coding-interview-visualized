import { z } from "zod";

export const PROGRESS_PREFIX = "coding-interview-visualized:";
const knownKeys = new Set([
  "coding-interview-visualized:done",
  "coding-interview-visualized:done-tombstones:v1",
  "coding-interview-visualized:networking-study:v1",
  "coding-interview-visualized:networking-study:v1:why",
  "coding-interview-visualized:flash-cards:v1",
  "coding-interview-visualized:problem-sort",
  "coding-interview-visualized:sidebar-collapsed:v1",
  "coding-interview-visualized:nav-groups:v1",
  "coding-interview-visualized:stride:v1",
]);

export function isAllowedProgressKey(key: string): boolean {
  if (knownKeys.has(key)) return true;
  const note = /^coding-interview-visualized:notes:[a-z0-9]+(?:-[a-z0-9]+)*$/;
  return note.test(key) && key.length <= 160;
}

export const progressKeySchema = z.string().refine(isAllowedProgressKey, "Unknown progress key");
export const progressWriteSchema = z.object({
  value: z.unknown(),
  updatedAt: z.number().int().nonnegative().optional(),
}).strict();

export const conceptInputSchema = z.object({
  slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(120),
  title: z.string().trim().min(1).max(240),
  kind: z.enum(["problem", "system-design", "concept"]).default("problem"),
});
export const seedSchema = z.object({
  concepts: z.array(conceptInputSchema).max(2000),
  done: z.record(z.string(), z.number().int().nonnegative()).default({}),
}).strict();
export const learningEventSchema = z.object({
  conceptId: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(120),
  eventType: z.enum(["marked_done", "recall_pass", "recall_fail", "studied", "note"]),
  detail: z.string().max(4000).optional(),
  createdAt: z.number().int().nonnegative().optional(),
}).strict();

const noteRecordSchema = z.object({
  id: z.string().uuid(),
  body_md: z.string().max(200_000).refine((value) => value.trim().length > 0, "Note cannot be empty"),
  created_at: z.string().datetime().optional(),
  updated_at: z.string().datetime().optional(),
  deleted_at: z.string().datetime().nullable().optional(),
}).strict();
export const noteWriteSchema = noteRecordSchema;
export const noteRestoreSchema = z.object({
  notes: z.array(noteRecordSchema).max(10000),
  last_visit_at: z.string().datetime().nullable(),
}).strict();
export const visitSchema = z.object({
  fallback_last_visit_at: z.string().datetime().nullable().optional(),
}).strict();

export type ProgressWrite = z.infer<typeof progressWriteSchema>;
export type SeedInput = z.infer<typeof seedSchema>;
export type LearningEventInput = z.infer<typeof learningEventSchema>;
export type NoteWrite = z.infer<typeof noteWriteSchema>;
export type NoteRestore = z.infer<typeof noteRestoreSchema>;

const conceptStateSchema = z.enum(["not_learned", "seen", "shaky", "solid"]);
const conceptKindSchema = z.enum(["problem", "system-design", "concept"]);
export const learningBackupSchema = z.object({
  concepts: z.array(z.object({
    id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(120),
    title: z.string().trim().min(1).max(240),
    kind: conceptKindSchema,
    state: conceptStateSchema,
    lastLearnedAt: z.number().int().nonnegative().nullable(),
    nextReviewAt: z.number().int().nonnegative().nullable(),
    updatedAt: z.number().int().nonnegative(),
  }).strict()).max(2000),
  events: z.array(z.object({
    eventKey: z.string().min(1).max(240),
    conceptId: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(120).nullable(),
    eventType: z.enum(["marked_done", "recall_pass", "recall_fail", "studied", "note"]),
    detail: z.string().max(4000).nullable(),
    createdAt: z.number().int().nonnegative(),
  }).strict()).max(10000),
}).strict();
export type LearningBackup = z.infer<typeof learningBackupSchema>;
