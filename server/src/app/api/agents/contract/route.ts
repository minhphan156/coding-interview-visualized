import { SCHEMA_VERSION } from "../../../../lib/db";
import { examGuard, json, optionsResponse } from "../../../../lib/exam-http";

export const OPTIONS = optionsResponse;

export function GET(request: Request) {
  const denied = examGuard(request);
  if (denied) return denied;
  return json({ apiVersion: 1, schemaVersion: SCHEMA_VERSION, capabilities: [
    "read_context", "read_concept_history", "propose_concepts", "decide_concepts", "propose_questions",
    "review_questions", "create_exam", "start_exam", "submit_answers", "grade_exam", "revise_judgment",
    "read_schedule", "append_daily_note", "create_backup", "export_full",
  ], enums: { buckets: ["knows", "doesnt_know", "forgot", "doesnt_understand"], confidence: [25, 50, 75, 95], intervalsDays: [1, 3, 7, 14, 30, 60, 90] },
  restrictions: ["no_execute_sql", "no_set_mastery", "no_delete", "student_views_exclude_rubric_and_reference"] }, 200, request);
}
