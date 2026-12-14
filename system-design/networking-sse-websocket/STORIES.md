# Networking study — autonomous story queue for DGX Spark

Context: Duolingo-style redesign + memory mechanics shipped to main via PR #4
(merge b2495c3, live). Requirements: REQUIREMENTS.md in this folder.
Mockups: design/01..04. Proof so far: design/proof/.
Coder: Qwen4-35B-A3B-Unbound-NVFP4 (text-only, build from text spec).
Vision judge: POST http://100.68.209.108:8001/v1/chat/completions,
model Qwen/Qwen3-VL-8B-Instruct, temperature 0, max 2 images, structured
checklist yes/no only (not free-form spatial). Queue status:
curl http://100.68.209.108:8010/ — if QUEUED, note it in STATUS and wait.

Rules for every story:
- Work in ~/coiv-spark on a branch named spark/stories-followup (create from
  origin/main after git pull). Never push to main, never merge.
- Acceptance: npm run build + tsc --noEmit + npx eslint all clean on Spark;
  runtime screenshots of /system-design/networking (390px mobile, desktop
  where relevant) saved under system-design/networking-sse-websocket/design/proof/;
  vision-judge checklist pass for the story's screen; max 3 fix rounds per
  story, then mark BLOCKED with evidence and move on.
- Log progress to ~/coiv-spark/STORIES-STATUS.md after every story/state
  change: story id, state (todo/doing/done/blocked), evidence paths,
  timestamps, check results, vision verdict summary.
- Stop any dev server you start. Hearts never block learning.

Stories (sequential):
- S1 Complete-screen proof: drive a full lesson to completion (scripted
  clicks incl. correct matching, or seeded localStorage if simpler and
  honest), screenshot lesson-complete screen, vision checklist vs
  design/04-complete-daily-quest.png (You're a learner, TOTAL XP / ACCURACY /
  TIME cards, Daily Quest, CLAIM XP). Fix defects, max 3 rounds.
- S2 Review-due proof: seed localStorage with per-concept memory nextDue in
  the past, screenshot path showing Review due queue + Daily Quest counting
  review completion, vision checklist. Also verify graduation only across
  days in code and note evidence in STATUS.
- S3 Combo proof: reach correct streak >=3, screenshot COMBO xN badge,
  vision checklist (COMBO text present, yellow/orange).
- S4 Teach-back (stretch, REQUIREMENTS §9): end-of-lesson "explain it in
  your own words" optional text prompt stored in localStorage, skippable,
  never blocks. Screenshot + vision checklist.
- S5 Submission: commit branch spark/stories-followup with code (S4 if done)
  + proof screenshots + vision verdict JSONs under design/proof/, push branch,
  open PR if gh auth allows (else leave branch pushed and note in STATUS).
  Do NOT merge. Final STATUS entry: PR/branch, evidence list, blocked items.
  Chopper independent verification gate applies before anything goes live.

## S6 — Mobile: bigger text, no dead white space (Minh feedback Dec 14 12:07 PT, screenshot)
On mobile question screen there is a large empty gap between the last answer card and the CHECK button, and text is too small. Fix: increase mobile font sizes (question, answer cards, labels) and make layout fill viewport height — answers area flexes/grows, CHECK pinned bottom with no dead gap; answer cards taller with larger text. Apply across teach/question/matching/feedback/complete mobile views, not just question. Acceptance: build/tsc/eslint clean, mobile 390x844 runtime screenshots of question + matching + feedback, vision checklist: text visibly larger, no large empty region between content and bottom button, nothing clipped/overlapping. Proof under design/proof/. Max 3 fix rounds then BLOCKED with evidence. Include in S5 submission PR (branch spark/stories-followup, no merge — Chopper gate).
Amendment (Minh Dec 14 12:07 PT): "i mainly use on my phone" — mobile is the PRIMARY viewport. Design/verify mobile first (390x844 and 393x852), desktop secondary. All proof screenshots mobile-first; text sized for phone reading, full-height layout, thumb-reach bottom button.

## S7 — Consolidate into ONE System Design session (Minh Dec 14 12:28 PT)
Consolidate "System design flash cards" (/system-design/flash-cards, deck.ts: 120 cards, 12 rounds; topics url-shortener/payments/realtime/http/net) and "Networking: SSE vs WebSocket" (/system-design/networking, 6 lessons/33 questions) into ONE session: a single System Design quiz+learning experience in the Duolingo design.
Requirements:
- One entry: /system-design/ session page (Duolingo path design, mobile-first, S6 text/space rules). Home page shows ONE link "System design quiz →" replacing the two separate links (infographics link stays).
- Units on one path: Networking unit (existing lessons) + flash-card units grouped by topic/round from deck.ts, converted to same lesson/question format (prompt=question, correct+distractors=options, hints, worked=explanatory feedback). No content loss: all 120 cards + 33 networking questions reachable.
- Unified state: one progress store, one streak, one Daily Quest, one review-due queue (spaced retrieval across BOTH contents), hearts/XP shared. Migrate existing localStorage progress where feasible; do not wipe.
- Old routes /system-design/flash-cards and /system-design/networking redirect/alias to the consolidated session (static-export compatible), no dead links.
- Acceptance: build/tsc/eslint clean; mobile-first runtime screenshots (path with units, networking question, flash-card question, complete); vision checklist incl. S6 assertions; content-count proof (120+33); proof under design/proof/; max 3 fix rounds then BLOCKED. Include in submission PR, no merge — Chopper gate.

## S8 — PWA install basics, Safari home-screen primary (Minh Dec 14 12:38 PT)
Minh will always use Safari home-screen app for this. Add: web app manifest (name "System Design", short_name, display standalone, theme/background matching design, start_url = consolidated /system-design/), app icons (192/512 + apple-touch-icon, original design, no Duolingo assets), apple-mobile-web-app meta, safe-area insets for standalone (notch/home indicator), navigator.storage.persist() request on first interaction. Acceptance: build/tsc/eslint clean; manifest/icons present in static export; mobile standalone-viewport screenshots (no browser chrome assumed, safe areas respected); vision checklist; proof under design/proof/. Max 3 fix rounds then BLOCKED. Submission PR, no merge — Chopper gate. Note: home-screen container storage is separate from Safari tab/Chrome; progress migration messaging if empty store detected is out of scope unless trivial.
