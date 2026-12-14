# Networking study — Duolingo-style design + memory requirements

Status: approved by Minh 2026-12-14 ("looks good"). Implementer: DGX Spark local
model (Qwen4-35B-A3B-Unbound-NVFP4, text-only). Reviewer/final gate: Chopper.

## How to use this document (read first, Spark)

The Spark model is **text-only** — it cannot see PNG files. Therefore:

- `design/01-question.png`, `design/02-matching-pairs.png`,
  `design/03-feedback-combo.png`, `design/04-complete-daily-quest.png` are the
  approved mockup screenshots for Minh + Chopper visual QA only.
- **The text design spec in this file is the implementer's source of truth.**
  Every visual property needed is spelled out below: exact hex colors, sizes,
  radii, spacing, layout order top→bottom, and component states. Build blind
  from the spec; Chopper compares rendered screenshots against the mockups and
  sends back text corrections (element, property, expected value).
- Do NOT copy Duolingo's mascot, artwork, fonts, or branding. Patterns only.
  The character is an original simple robot/packet-bot (inline SVG or emoji-free
  CSS shape), never an owl.

## Goal

Restyle the existing study path at `/system-design/networking`
(`src/components/networking-study.tsx`, content in
`src/lib/networking-study/lessons.ts`, 6 lessons / 33 questions) into a
Duolingo-style game loop, and add memory-science mechanics so Minh actually
retains the concepts across days. Content baseline:
`conversation-2026-12-14.md` in this folder (verbatim; never edit it).
Definitions added anywhere must agree with that baseline.

Hard constraints:

- Keep all 6 lessons, 33 questions, teach cards, retry-missed, and existing
  localStorage progress working. Progress schema changes must be
  backward-compatible (old saved progress must still load).
- localStorage only. No backend, no API routes, static export must build.
- Mobile-first: primary viewport 390×844. Also correct on desktop (centered
  column, max-width ~560px for the game canvas).
- Respect `prefers-reduced-motion`: disable pop/shake/slide animations.
- Hearts must never gate or block learning (see Memory science §8).

## Text design spec (exact values)

### Palette

| Token | Hex | Use |
|---|---|---|
| ink | `#3c3c3c` | primary text on white |
| muted | `#afafaf` | disabled text, ✕ icon, week dots off |
| border | `#e5e5e5` | card borders, progress track, disabled button bg |
| green | `#58cc02` | primary button, progress fill, correct accents |
| green-dark | `#58a700` | primary button bottom shadow, correct text |
| green-pale | `#d7ffb8` | correct card bg, feedback tray bg |
| green-border | `#a5ed6e` | correct card border |
| green-highlight | `#8ee000` | progress fill highlight stripe |
| blue | `#1cb0f6` | secondary button, ribbon, selected accents |
| blue-dark | `#1899d6` | blue button shadow, selected card text |
| blue-pale | `#ddf4ff` | selected card bg |
| blue-border | `#84d8ff` | selected card border |
| red | `#ff4b4b` | hearts |
| red-pale | `#ffdfe0` | wrong card bg, wrong tray bg |
| red-border | `#ffb2b2` | wrong card border |
| red-text | `#ea2b2b` | wrong card/tray text |
| yellow | `#ffc800` | matching progress fill, quest bar, XP, combo |
| yellow-highlight | `#ffdb4d` | yellow fill highlight stripe |
| orange | `#ff9600` | combo text shadow, XP value, streak |
| purple | `#ce82ff` | ✦ NEW CONCEPT label |

Game canvas: white `#ffffff` background, ink text, inside the existing dark
site chrome. Rounded outer container on desktop (radius 24px); full-bleed on
mobile.

### Typography

- Font: inherit site sans (system-ui stack is fine). No webfont downloads.
- Question/headline: 24px, weight 800, line-height 1.25.
- Body/card text: 16px, weight 400–500, line-height 1.45.
- Button label: 16px, weight 800, letter-spacing 0.8px, UPPERCASE.
- ✦ NEW CONCEPT label: 13px, weight 800, letter-spacing 0.6px, purple.
- Combo: 36px, weight 900, yellow, `text-shadow: 2px 2px 0 #ff9600`.
- Complete headline: 38px, weight 900, yellow, centered.

### Components

1. **Top bar** (every lesson screen, top→bottom order starts here):
   row, gap 12px: ✕ close (22px, muted, exits to path) · progress bar
   (flex-1) · hearts `♥ N` (16px, weight 800, red).
   Progress bar: height 16px, track `#e5e5e5`, radius 99px. Fill: green
   (yellow `#ffc800` during matching rounds), radius 99px, with an inner
   highlight stripe: absolute, left/right 8px, top 3px, height 5px, radius
   99px, green-highlight (yellow-highlight on yellow). Fill width animates
   300ms ease (disabled under reduced-motion).
2. **Chunky 3D button**: full width, padding 16px, radius 14px, centered
   uppercase label, `box-shadow: 0 4px 0 <dark>` (green→green-dark,
   blue→blue-dark). Active/pressed: translateY(2px), shadow `0 2px 0`.
   Disabled: bg `#e5e5e5`, text `#afafaf`, no shadow, not clickable.
   Pinned to bottom of the game column (sticky bottom with white/tray bg).
   CHECK is disabled-gray until an answer is selected, then green.
3. **Answer card**: white bg, border 2px `#e5e5e5`, border-bottom 4px
   `#e5e5e5`, radius 14px, padding 15px 16px, margin-bottom 12px, 16px text.
   States:
   - selected: bg blue-pale, border blue-border (bottom 4px blue-border),
     text blue-dark.
   - correct (after CHECK): bg green-pale, border green-border, text
     green-dark.
   - wrong (after CHECK, the chosen one): bg red-pale, border red-border,
     text red-text. The correct card simultaneously shows correct state.
   - dimmed (non-chosen after CHECK / matched pair): opacity 0.35.
4. **Teach card**: ✦ NEW CONCEPT label (purple) above headline on first
   exposure of a concept; original robot character (~38px) above a speech
   bubble: border 2px `#e5e5e5`, radius 16px, padding 14px 16px, 16px/1.45.
   Dual-coding diagram inside/above bubble (see §5): simple client↔server
   arrow visual (inline SVG or styled text arrows), one-way arrow for SSE,
   two-way for WebSocket, SYN→SYN-ACK→ACK sequence, layer stack 4/5/7.
5. **Feedback tray**: slides up (translateY 100%→0, 250ms) pinned to bottom,
   full-bleed of game column, padding 18px 20px 22px.
   - Correct: bg green-pale; line 1 `✓ <praise>` 20px weight 800 green-dark,
     praise rotates: "Great job!" / "Nice job!" / "Excellent!" / "Way to go!";
     line 2 explanatory feedback 15px green-dark (why correct is correct);
     then green CONTINUE button.
   - Wrong: bg red-pale; line 1 `✕ Not quite` red-text; line 2 shows correct
     answer + why the chosen option is wrong (explanatory feedback, §7);
     then CONTINUE button (green).
6. **COMBO badge**: when correct streak ≥ 3, show centered `COMBO xN`
   (36px/900/yellow/orange shadow) with a pop scale animation (1→1.15→1,
   300ms). N = current streak.
7. **Matching pairs round** ("Tap the matching pairs"): headline, then
   2-column grid, gap 12px. Left column terms, right column definitions,
   shuffled. Pair cards: same card style, centered text 15px, padding 18px 8px.
   Tap term then definition (either order): selected = blue state; correct
   pair = both fade to dimmed/disabled, combo +1, +2 XP; wrong pair = both
   flash red state + shake (translateX ±4px, 300ms), then reset to default,
   streak resets. Bottom button disabled-gray `MATCH ALL 5 PAIRS` until all
   matched, then feedback tray. Yellow progress fill during matching.
   At least one 5-pair round per lesson, terms/definitions from that lesson's
   content, definitions agreeing with the verbatim baseline.
8. **Lesson-complete screen**: centered yellow headline "You're a learner!"
   (38px/900), subtitle "Lesson complete — <lesson title>" muted 16px.
   Three stat cards in a row, gap 10px, each: border 2px colored, radius
   14px, colored header band (white 10px/800 letterspaced label: TOTAL XP /
   ACCURACY / TIME), value 18px weight 800 colored (XP yellow/orange ⚡,
   accuracy green ◎ %, time blue ◷ m:ss). Then Daily Quest card (below).
   Blue CLAIM XP button pinned bottom → returns to path.
9. **Daily Quest card** (path view + complete screen): border 2px `#e5e5e5`,
   radius 16px, padding 16px. Blue ribbon chip `DAILY QUEST` (11px/800 white
   on blue, radius 6px, padding 4px 9px). Goal text 17px weight 700.
   Quest bar: height 20px, track border-gray, radius 99px, fill yellow with
   white 12px/800 fraction label right-aligned inside (e.g. `1/2`).
   Streak line: `🔥 N day streak` + Mon–Sun week dots (● done ink/orange,
   ○ muted). Quest counts due-review completion first (see §1/§8):
   e.g. "Clear today's review queue" or "Complete 2 lessons" fallback.
10. **Path view**: lesson cards chunky (card style, larger padding), next
    uncompleted lesson gets blue `RECOMMENDED` ribbon chip; completed lessons
    show ✓ green; "Review due" queue card at top when reviews are due
    (count + START REVIEW blue button). Daily Quest card above lessons.

### Screen layout order (top→bottom)

- Question: top bar → (✦ NEW CONCEPT) → headline → character + speech bubble
  (teach) or answer cards (question) → combo badge slot → pinned CHECK /
  feedback tray.
- Matching: top bar (yellow fill) → headline → pairs grid → pinned button /
  tray.
- Complete: headline → subtitle → stat cards → Daily Quest card → pinned
  CLAIM XP.

## Memory science (why these mechanics, ranked by evidence)

1. **Spaced retrieval across days — CORE.** Per-concept memory tracking in
   localStorage: `{ lastSeen, correctStreak/ease, nextDue }` per question/
   concept id. Leitner/SM-2-lite intervals: correct → next due in
   1d → 3d → 7d → 16d (advance a box each correct-on-due); miss → back to
   box 0, due next day (and retry same session). "Review due" queue on path
   view; Daily Quest tied to clearing due reviews. Evidence: Latimier et al.
   2021 meta-analysis, spaced vs massed retrieval g=0.74; Rowland 2014
   testing effect g=0.50, g=0.73 with feedback. (Duolingo's HLR/Birdbrain is
   the industrial version; this is the lite version.)
2. **Retrieval before reveal + explain why — SHOULD.** Some cards prompt
   free recall (type-or-say, self-graded "I got it / I missed it") before
   showing options; occasional "why?" elaboration prompt after answering.
   Elaborative interrogation + generation effect.
3. **Interleaving confusables — CORE.** Mixed review rounds discriminating
   SSE vs WebSocket vs REST vs GraphQL: scenario → pick protocol. Not only
   blocked per-lesson questions. Classroom interleaving meta-analysis g=0.40.
4. **Successive relearning — CORE.** Missed items return later in the same
   lesson (existing retry-missed) AND are scheduled next day; an item
   graduates only after correct recall on separate days (box advance requires
   a due-date crossing, not same-session repeats).
5. **Dual coding — SHOULD.** Small client↔server arrow diagrams / layer-stack
   visuals paired with text on teach cards.
6. **Scenario transfer — SHOULD.** Concrete cases (live dashboard, chat,
   ShotCoach-style camera coaching, stock ticker): choose protocol + justify.
7. **Explanatory feedback — CORE.** Tray explains why correct is correct and
   why the chosen wrong option is wrong, not praise alone. (Existing
   `explain` field is the seed; extend per-choice where feasible.)
8. **Gamification caution — CORE.** Hearts are cosmetic/feedback only; they
   must never block, gate, or end learning. Errors are desirable
   difficulties. Streak/quest = habit/attendance; Daily Quest counts
   due-review completion so the habit serves memory.
9. **Teach-back — STRETCH.** End-of-lesson "explain it in your own words"
   text prompt stored locally. Only if time remains after core+should.

## Acceptance criteria

- [ ] All 4 mockup screens reproduced per text spec at 390×844 (Chopper
      visual compare vs `design/*.png`, ≥1 correction round).
- [ ] 6 lessons / 33 questions / teach / retry-missed still work; old
      localStorage progress loads.
- [ ] Matching round ≥1 per lesson; wrong flash+shake; matched fade; combo.
- [ ] Feedback tray: rotating praise, explanatory why, correct answer on
      wrong; CHECK disabled until selection.
- [ ] Spaced review: per-concept nextDue persisted; Review-due queue appears
      when due (test by seeding localStorage with past nextDue); Daily Quest
      counts review completion; graduation only across days.
- [ ] Interleaved mixed round (SSE/WebSocket/REST/GraphQL scenarios).
- [ ] Hearts never block progress (0 hearts still allows continuing).
- [ ] Complete screen stat cards + Daily Quest + streak/week dots from
      localStorage; RECOMMENDED ribbon on path.
- [ ] `prefers-reduced-motion` disables animations.
- [ ] On Spark AND locally: typecheck, lint, production build pass;
      screenshot `/system-design/networking` mobile 390px + desktop; dev
      server stopped after verification.

## Task breakdown for Spark (serial, one at a time)

Definition of done per task: typecheck + lint pass on Spark; no unrelated
files changed; report files changed + command output summary. Build +
screenshot gate at the end (Task 8) and after Task 2 (first visual).

1. **Design tokens + shell**: white game canvas, palette/typography per spec,
   top bar (✕, progress w/ highlight stripe, hearts), chunky buttons
   (green/blue/disabled, pressed state), pinned bottom action area.
2. **Question + teach screens**: headline, ✦ NEW CONCEPT, speech bubble +
   original robot, dual-coding diagrams, answer card states, CHECK
   enable/disable. → screenshot gate.
3. **Feedback tray + combo**: slide-up tray, rotating praise, explanatory
   feedback (why correct / why chosen wrong), COMBO xN at streak ≥3,
   hearts cosmetic-only.
4. **Matching pairs**: MatchStep type + one 5-pair round per lesson from
   lesson content; tap logic, red flash+shake, fade, yellow progress.
5. **Complete screen + path**: stat cards, CLAIM XP, Daily Quest card,
   streak/week dots, RECOMMENDED ribbon, Review-due card shell.
6. **Spaced retrieval engine**: per-concept memory in localStorage
   (backward-compatible), Leitner intervals 1/3/7/16d, miss→next day,
   review queue session, Daily Quest counts due reviews, graduation across
   days only.
7. **Interleaving + scenarios + recall**: mixed confusables round
   (SSE/WebSocket/REST/GraphQL scenario→protocol), scenario-transfer
   questions, free-recall-before-reveal cards (self-graded), "why?" prompts.
8. **Verify**: typecheck, lint, build on Spark; screenshot route mobile +
   desktop if headless browser available; stop server; return diff.

Stretch (only after 1–8 pass review): teach-back prompt (§9).

## Out of scope

Backend/accounts/sync, Duolingo assets or branding, editing the verbatim
conversation doc, changing lesson facts, hearts-as-paywall.
