# Exam V1 — reconciled design

**Status:** V1 implementation baseline, frozen after this release. **Design date:** 2026-12-30.

> **Freeze after V1:** keep this feature stable while Minh completes five real exams. Fix correctness, privacy, data-loss, and accessibility defects, but defer charts, push reminders, embeddings, gamification, coding sandboxes, FSRS, and broader multi-agent orchestration until the learning loop has been used and reviewed.

## Reconciled decisions

This document reconciles the Astra design consultation with the learning-science research. Where proposals differed, the user-approved Exam V1 brief is authoritative:

- Keep the diagnostic outcomes (`knows`, `doesnt_know`, `forgot`, `doesnt_understand`) separate from the concept lifecycle (`not_learned`, `seen`, `shaky`, `solid`). Unassessed is a lifecycle state, not a fifth outcome.
- Use the deterministic review ladder **1 → 3 → 7 → 14 → 30 → 60 → 90 days**. Keep raw events and policy-versioned scheduling decisions so a future scheduler can be evaluated and migrated. Do not launch with FSRS.
- A concept becomes `solid` only after **three independent passes on separate days**, including an unfamiliar variant. The server treats a pass as unfamiliar only when its question id or version differs from earlier independent passes; a grader `variantPass` flag cannot grant solid. Hints (`hints_used > 0`), a cue (`cue_level > 0`), same-session retries, and confidence alone cannot establish mastery. The server stores `independent` as false in those assisted cases even if the grader sends true. A first failure without prior success is not `forgot`.
- Keep an exam as interleaved blocks for yesterday's learning, older/due retrieval, application/transfer, and debrief. Offer 15-, 30-, and 60-minute plans; 60 minutes is the default, not a debt or pass/fail requirement.
- Capture confidence (25/50/75/95) before feedback; a blank answer may have null confidence. Confidence informs diagnosis and review priority but never substitutes for answer evidence.
- Require exact answer quotes for evidence-backed findings. A missed criterion must have a null quote and identify the expected detail. Never fabricate a quote or expose a rubric, reference answer, or source excerpt in the student exam payload.
- Preserve corrections as superseding judgments and retain the original evidence. Route `doesnt_understand` to a reteach queue rather than assigning it a normal spaced interval.
- Keep the model outside the authority boundary: agents propose concepts, questions, and judgments; server-side validation and deterministic service code decide what is committed. Low grader confidence (<0.8) or a dispute requests review.
- Expose the same core operations through HTTP and a 13-tool MCP stdio adapter. Permissions are per agent; write requests use request IDs and idempotency. No direct SQL, arbitrary mastery-setting, or delete tool.
- Offline work uses a student-safe cached exam, local drafts, and an IndexedDB answer outbox. SQLite remains authoritative when the local server is reachable. Backups use SQLite `VACUUM INTO` and must pass integrity and foreign-key checks when restored.

## Learning loop and evidence

```text
Write a learning note
        ↓
Propose atomic concepts (retain source link; human approves)
        ↓
Propose grounded question + hidden key/rubric + misconceptions
        ↓
Quality review → approved question bank
        ↓
Plan and cache an interleaved, timed exam
        ↓
Closed-book answer → confidence → persist before feedback
        ↓
Evidence-backed judgment → appeal/review if needed
        ↓
Deterministic state transition + review schedule + report
```

The app is the system of record: artifacts preserve what was written or answered, evidence records why a judgment was made, and the current concept profile answers what should happen next. These layers are linked, not interchangeable. Reading a note or claiming understanding does not grant `solid`.

### Four diagnostic outcomes

| Outcome | Meaning | V1 consequence |
|---|---|---|
| `knows` | Independent answer demonstrates the required idea (score ≥3) | Add a spaced pass; promote only after the solid threshold. |
| `doesnt_know` | No prior independent success and required knowledge is absent | Keep `seen`; schedule learning/next-day retrieval. |
| `forgot` | A previously successful concept fails independent retrieval | Mark `shaky`, increment lapse, and review the next day. |
| `doesnt_understand` | Evidence shows an incorrect mental model or persistent misunderstanding | Mark `shaky`, open a reteach item, and do not schedule a normal interval until repair. |

A grade that fails server validation is rejected transactionally. A blank answer may be graded as a gap, but a timeout or unsubmitted item should not be silently reclassified as forgetting. Each evidence item records a finding (`correct`, `subtle`, `missed`, or `not_understood`), a quote or null, the expected detail, and an explanation.

### Question quality and grading

A proposed question is versioned and remains unavailable until quality control approves it. It carries a prompt, format, difficulty, estimated time, reference answer, rubric, misconceptions, and one or more source links with an exact supporting quote. Formats include retrieval/application, coding/debugging, system design, leadership behavior, and scope behavior. Difficulty 3–5 targets Medium/Hard senior fluency. QC should reject unsupported claims, answer leakage, ambiguous prompts, and duplicates. New versions do not overwrite prior versions.

The student endpoint serializes only the prompt, timing, and concept labels. Grading context and exam-generation context are separate permission-controlled endpoints. The grader submits one judgment per concept, including bucket, coarse 0–4 score, confidence, rationale, evidence, and `variantPass`. The service checks confidence against the pre-feedback value, checks each quote against the persisted answer, forces `independent` false when the attempt used a hint or cue, and ignores `variantPass` when deciding whether the question is unfamiliar. A `forgot` judgment requires an earlier independent success. Grade writes, evidence, current state, event history, schedule decisions, and idempotency response share one transaction.

Appeals append a replacement judgment with `supersedes_id`, leave the old judgment and evidence in history, and recompute the current concept state from unsuperseded evidence. Reusing a request ID with the same body returns the stored result; using it with a different body returns a conflict.

## Scheduling and exam planning

Review intervals are 1, 3, 7, 14, 30, 60, and 90 days. Each decision stores the prior profile, proposed update, applied update, reason, policy version, and timestamp. A successful pass on the same day does not count as another spaced pass or advance the ladder. A confidence of 50% or less holds interval advancement. First-time misses remain `seen`; a miss after success is a lapse; misunderstanding is routed to reteaching.

The planner prefers eligible, approved questions and prioritizes recent learning, due/overdue concepts, weak concepts, and occasional solid audits within the selected time budget. It distributes unavailable pools rather than inventing learning history. The plan is persisted before the student starts so it can be cached and resumed. The accepted selection is a pragmatic V1 policy, not a claim that any exact minute ratio is experimentally optimal.

## Laptop-first exam workspace

The workspace follows **Today · Learn · Exam · Progress**, shows one item at a time, keeps 44px controls, and offers 15/30/60-minute modes. Coding-milestone and system-design phase buttons use that same 44px minimum. The laptop is the primary study surface: the learning home/notepad share a wider column, the exam has a generously sized answer editor, and notes support a keyboard save shortcut. Exam shortcuts stay visible. While an exam is in progress they work wherever focus is, including the document body. Moving to a question focuses the answer editor. The 390px phone layout is secondary and must remain free of horizontal overflow. Shortcuts: `⌘/Ctrl+Enter` submits; `⌘/Ctrl+⌥+←/→` moves between items; `⌘/Ctrl+⌥+1…4` sets confidence; `⌘/Ctrl+⌥+H` records hint use; `⌘/Ctrl+⌥+A` marks the approach stated. Progress loads the exam report: bucket counts, evidence, and three next actions. It also loads interview readiness from `GET /api/readiness`: domain rows, gates, phase medians, evidence counts, and a separate learning-health section. The score rules are in [`BENCHMARK-DESIGN.md`](./BENCHMARK-DESIGN.md).

Answers and progress are saved to localStorage as the immediate draft; answer submissions and raw timing events that cannot reach the server enter separate IndexedDB outboxes with stable IDs and sync on reconnection. A cached exam can continue without the server. Confidence and answer are persisted before any grading feedback is available to the student view.

No streaks, XP, leaderboard, hearts, penalty, or catch-up debt. The readiness panel is an evidence estimate, not points. Short sessions are valid but cover less. The Mac service binds to loopback; a phone cannot reach the Mac's `127.0.0.1`, so offline phone work remains local until an explicit transfer/connectivity path is implemented. Do not put server credentials into the static site.

## Senior interview calibration

Exam questions target senior interview performance: difficulty 3 is Medium, 4 Hard, and 5 a senior stretch; planning prioritizes difficulty 3–5 while preserving due/retrieval needs. The question format enum includes coding, system design, debugging, `behavioral_leadership`, and `behavioral_scope`; the planner prioritizes system-design and leadership/scope coverage when approved questions exist and records actual coverage rather than inventing missing question types. System-design prompts should require decisive requirements, APIs/data models, a high-level design, a justified deep dive, trade-offs, bottlenecks, observability, and rollout. Behavioral prompts test leadership, ownership, scope, influence, and measurable outcomes. Explanations and teaching feedback should remain plain-language and junior-friendly while the question bar remains senior-calibrated. This is a target bar, not a score or evidence of readiness.

## Timing instrumentation and raw events

Timing is captured from day one as append-only `exam_timing_events`, not reconstructed from a final duration. Item events include `item_shown` (shown_at), `first_input`, optional `approach_stated`, each `hint_used` with count and timestamp, `confidence_selected`, `submitted`, and server-recorded `verdict_recorded`; question format and difficulty are snapshotted on each item event. Coding/debugging items record approach, first code, tests passed, self-check, and complexity stated. System-design phase start/completion events cover requirements, API, data model, high-level design, deep dive, trade-offs, bottlenecks, observability, and rollout. `section_started`/`section_completed` events preserve session-section timing. Browser timestamps are retained for queued offline events; the IndexedDB timing outbox replays them with event IDs for deduplication.

`GET /api/exams/timing` reports raw events and medians grouped by type/difficulty; `GET /api/exams/:id/timing` reads one session and `POST` appends an event. `requestId` is the idempotency key: the same body replays, and a different body conflicts. `eventId` remains the primary key, so the same event under another request id does not create a second row. The exam report contains its session timing data. Medians include shown-to-first-input, shown-to-approach, first-input-to-submit, shown-to-submit, and hint count. Those samples stay descriptive. The separate readiness estimate is defined in [`BENCHMARK-DESIGN.md`](./BENCHMARK-DESIGN.md). It does not replace this timing ledger, and it does not invent a score when evidence is missing.

## Architecture and trust boundaries

```text
Static UI / local exam workspace
   ├─ localStorage draft + IndexedDB answer/timing outboxes
   └─ HTTP Route Handlers (127.0.0.1:4780)
          ├─ Zod request contracts + per-agent authorization
          ├─ shared exam service and existing learning repository
          └─ SQLite v5 (foreign keys, UTC timestamps, raw timing ledger)

Agent clients ── HTTP API or 13-tool MCP stdio adapter ── same services
```

SQLite is authoritative. The MCP adapter translates tool requests into existing service functions; it does not implement a second scheduler or grading pipeline. `submit_answer` forwards `hintsUsed` and `cueLevel`. `submit_judgment` forwards the grade contract for every concept, including `variantPass`; the exam service derives `independent` and the unfamiliar-variant check. Unauthorized MCP calls are denied and audited. Per-agent permission files are local configuration and must not be committed with credentials. Loopback/CORS/custom headers are a single-user local boundary, not internet-grade authentication.

The v4 extension adds artifacts, versioned questions and source links, exam sessions/items, attempts/answers, judgments/evidence, concept profiles, schedule decisions, agent runs, request idempotency, concept candidates, reteach queue, and audit log, with foreign keys and supporting indexes. Schema v5 adds append-only raw timing events and extends the versioned question format enum for leadership/scope behavioral questions. Existing concept and learning-event tables remain intact.

## HTTP capability inventory

All paths below are under `http://127.0.0.1:4780/api`. Existing learning, progress, and notes routes remain in place.

| Method and path | Purpose |
|---|---|
| `GET /exams/context` | Agent-only generation context: learning evidence and planning inputs. Requires `read_context`. |
| `GET /exams`, `POST /exams` | List recent sessions; create a deterministic plan. |
| `GET /exams/:id` | Student-safe session view; excludes reference answers and rubrics. |
| `POST /exams/:id/start` | Start or resume session and return deadline. |
| `POST /exams/:id/items` | Import proposed, source-grounded question versions. |
| `POST /exams/:id/attempts` | Store answer, confidence, hints/cue level using an idempotent request ID. |
| `GET /exams/:id/grading-context` | Authorized grader-only answers, source/rubric materials, and relevant history. |
| `POST /exams/:id/grade` | Validate and transactionally record evidence-backed judgments. |
| `GET /exams/:id/report` | Bucket report, evidence history, reteach queue, next actions, and session timing section. |
| `GET /exams/timing` | Raw timing events and medians grouped by question type and difficulty. |
| `GET /readiness` | Provisional Senior Full-Stack readiness from existing judgments and timing. Missing evidence stays null. |
| `GET /exams/:id/timing`, `POST /exams/:id/timing` | Read one session's timing events or append one. `requestId` replays or conflicts; `eventId` dedupes the row. |
| `GET /concepts/candidates`, `POST /concepts/candidates` | Read or propose note-grounded concept extractions. |
| `POST /concepts/candidates/:id` | Approve, rename, merge, or reject a candidate. |
| `POST /questions/:id/qc` | Approve/reject a question version or request revision. |
| `POST /judgments/:id/revise` | Appeal: append a superseding judgment without deleting history. Requires `revise_judgment`. |
| `GET /reviews/today` | Due concepts and open reteach items. |
| `GET /agents/contract`, `GET /capabilities` | Agent contract and server capability/schema version information. |
| `POST /backup` | Create a SQLite backup with `VACUUM INTO`. |

Agent-facing writes, exam-generation context, judgment appeals, and the full database export require the configured identity and permission. Unauthorized calls fail closed and are audited. Student `GET /api/export` omits rubrics, reference answers, judgments, evidence, idempotency keys, and the audit log; `GET /api/export/full` requires `export_full`. Student and grader views are intentionally separate; do not add an endpoint that returns grading context to the exam UI.

## MCP tools (13)

`get_learning_state`, `read_daily_notes`, `get_concepts`, `get_due_concepts`, `create_daily_exam`, `propose_questions`, `start_exam`, `submit_answer`, `submit_judgment`, `review_judgment`, `finalize_exam`, `get_schedule`, and `append_daily_note`.

Configure each agent's allowed tool names using `server/mcp-permissions.json` (copy the example file locally) or `CIV_MCP_PERMISSIONS` / `CIV_MCP_PERMISSIONS_FILE`; set `CIV_MCP_AGENT` to the configured identity. Run with `npm run mcp`. The adapter uses newline-delimited JSON-RPC over stdio. `submit_answer` and `submit_judgment` call the same Zod contracts and exam service as HTTP; they do not score, bucket, or derive independence themselves. Tools are narrowly scoped; there is no SQL, mastery-setting, or deletion capability. Failed authorization is returned as an error and written to `audit_log`.

## Research rationale and limits

The learning-science synthesis favors active retrieval before reopening notes, corrective feedback after an attempt, spaced and interleaved review, explanation/application over recognition alone, confidence before reveal, and non-punitive low-stakes practice. Meta-analyses and experiments cited in the research report support retrieval practice, feedback, spacing, and transfer effects across studied tasks. They do **not** establish that the chosen 1/3/7/14/30/60/90 ladder, exam timing ratios, or coding/system-design outcomes are optimal. Much of the evidence comes from verbal/factual material and student samples; transfer to engineering interviews is plausible but needs direct product use and measurement.

The implementation therefore favors transparent rules and inspectable evidence. Three spaced passes including a variant is a conservative product threshold, not a universal scientific definition of mastery. Confidence is diagnostic, not calibrated truth. LLM output is a proposal, not proof of question validity or grading correctness; review, appeals, source grounding, and audits remain necessary.

The source consultation recommends borrowing Duolingo's low-friction daily cue and immediate correction, while rejecting streak pressure and recognition-only exercise as the core. It also recommends generation, explanation, changed-scenario transfer, atomic concepts, and a deterministic first scheduler. The research explicitly cautions against overstating effect sizes, applying the “85% rule” directly to conceptual exams, or treating FSRS prediction benchmarks as proof of learning outcomes.

### Source notes

- **Astra Exam Design Consultation**, 2026-12-30, supplied at `/tmp/ASTRA-EXAM-DESIGN.md`: product loop, data model, authority boundaries, API/MCP design, and delivery phases.
- **Learning-Science Research: 1-Hour Daily Exam**, 2026-12-30, supplied at `/tmp/LEARNING-SCIENCE-EXAM-RESEARCH.md`: evidence summary, question formats, feedback and scheduling cautions, UX and measurable acceptance criteria. The report links the primary studies and reviews, including Rowland (2014), Adesope et al. (2017), Cepeda et al. (2006, 2008), Karpicke & Roediger (2008), Dunlosky et al. (2013), Brunmair & Richter (2019), and Pan & Rickard (2018).
- **Exam V1 brief**, `/tmp/civ-exam-brief.md`, is authoritative for the reconciled choices and V1 acceptance scope recorded above.

The supplied research report is a design input, not a substitute for checking a technical source when a generated question makes a factual claim. Do not present its effect sizes as direct proof that this app improves interview performance.
