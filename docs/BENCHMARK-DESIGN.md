# Interview readiness — smaller V1

Date: 2026-12-30. Policy version 1.

This is the reconciled smaller V1. It uses the interview research in the benchmark notes and the senior-calibrated Astra design, narrowed to data the exam already stores. The daily exam, concept ledger, and timing ledger stay as they are.

## Freeze

Velocity lab, senior gap map, story bank, mock interview modes, and the readiness cockpit stay deferred until **5 real graded exams** (`exam_sessions.status = 'graded'`). Do not build those surfaces, a new navigation item, live pace HUD, trend arrows, or an EWMA before that review. The panel may show the graded-exam count. It does not create mock sessions.

No XP, streaks, hearts, rankings, or hiring probabilities.

## What this version answers

On Exam Progress, for a **Senior Full-Stack** target:

- Is there enough recent evidence for a score?
- If yes, what is the geometric-mean estimate, and which gates block the interview-ready band?
- Where does coding time go (approach, first complete solution, debugging, hints)?
- Separately: is learning healthy (retention, due reviews, misconceptions, coverage)?

Frontend engineering is an existing professional strength. The panel says so. It is **not** a scored domain on this profile.

## Profile and weights

| Domain | Weight | Question formats | Independent judgments | Distinct concepts |
|---|---:|---|---:|---:|
| Coding | 40% | `coding`, `debugging` | 20 | 1 |
| System design | 30% | `system_design` | 4 | 2 |
| Backend | 20% | `free_recall`, `cued_short_answer`, `application`, `recognition` | 12 | 4 |
| Behavioral | 10% | `behavioral_leadership`, `behavioral_scope` | 4 | 4 |

Window: 28 days, current judgments only (a superseded judgment does not count). Assisted attempts (`independent = 0`) count as evidence of assistance and do not enter a domain mean.

These minimums are the Astra evidence floors, not a claim that 20 coding attempts make someone interview-ready. Distinct concepts stand in for competency groups until a real map exists. System-design families use the same proxy.

An item score is `(judgment.score / 4) × 100`. A domain raw score is the mean of its independent item scores. It is null when that count is zero. The displayed domain score is that mean rounded to the nearest 5, and only after the domain meets its minimum. Below the minimum the cell is `—`, with the count beside it (`3 of 20`).

## Composite

Weighted geometric mean of the four **raw** domain scores, using the weights above:

`100 × (coding/100)^0.40 × (systemDesign/100)^0.30 × (backend/100)^0.20 × (behavioral/100)^0.10`

- A missing domain is null. The composite is null. Do not substitute zero and do not renormalize the remaining weights.
- A real domain mean of zero stays zero and pulls the composite to zero.
- The headline is the composite rounded to the nearest 5. Round once, after the mean. Do not average the already-rounded domain cells.
- The headline exists only when every domain meets its evidence minimum. Otherwise headline, raw composite, and verified score are null and the framing is provisional.
- `verified` equals the headline only when every gate below is clear. Otherwise it stays null even if the headline is a number.

## Gates

Gates are non-compensatory. Any open gate blocks `interview-ready` and `strong`. A high composite with an open gate is shown as approaching (or lower), with the gates beside the score.

| Gate | Clears when |
|---|---|
| Evidence | Every domain meets the table above |
| Novel coding | At least 6 independent novel coding attempts in the window, mean at least 70 |
| Design fundamentals | System-design raw score at least 60, and at least one completed `deep_dive` or `tradeoffs` phase event |
| Hint dependency | At least one shown-and-submitted coding item, median `hint_used` events below 2, and at most half of those items used 2 or more hints |
| Mock | A graded or submitted session in the window whose `plan_json.mode` is `"mock"` |
| Behavioral | Behavioral domain meets its minimum and its raw score is at least 60 |

Novel means the first submitted attempt of that question id and version, a `transfer` source, or `concept_judgments.variant_pass = 1` (the service's unfamiliar-variant flag). Repeats of the same question version are not novel.

V1 never writes `mode: "mock"`. The mock gate stays open on ordinary exams, so the ready band stays blocked until mock mode exists. That is intentional.

## Bands

Internal coaching labels, not employer cutoffs.

| Headline | Gates clear | Label |
|---|---|---|
| null | — | Establishing baseline |
| 85–100 | yes | Strong demonstrated preparation |
| 70–84 | yes | Interview-ready |
| 55 or higher, or 70+ with a gate open | no, when a number exists | Approaching interview conditions |
| 40–54 | — | Developing |
| 0–39 | — | Foundational gaps |

## Uncertainty, evidence, freshness

When the headline is null, the band is null. When it exists, the half-width is the Wilson 95% interval of the mean independent item score (score/4), drawn around the headline and rounded to the nearest 5. It is a display of how thin the evidence is. It is not a chance of passing an interview.

The panel always shows judgment count, independent count, novel-coding count, and freshness. Freshness uses the newest current judgment or timing event, including evidence outside the scoring window:

- fresh: 0–14 days
- aging: 15–28 days
- stale: older than 28 days
- none: no evidence

Stale evidence does not lower a score by itself. It also does not count inside the 28-day window, so the headline stays null until new evidence arrives.

## Phase breakdown

Computed from `exam_timing_events` on coding and debugging items whose `item_shown` falls in the window. Medians skip items that never recorded the marker. A completion rate is always shown beside the time: items that recorded the marker, over items shown. Hint median uses submitted items only, so an abandoned item is not treated as zero hints. A submitted item with no `hint_used` event counts as zero hints.

| Row | Duration | Completed when |
|---|---|---|
| Time to approach | shown → `approach_stated`, else coding milestone `approach` | an approach time exists |
| First complete | shown → coding milestone `tests_passed` | that milestone exists |
| Debugging | milestone `first_code` → `tests_passed` | both exist and tests are not earlier |
| Hints | median `hint_used` count | the item was submitted |

These rows do not add up to one interview. They are separate medians.

## Learning health

A separate section, not a term in the geometric mean and not a gate:

- Retention: solid concepts, summed independent passes, summed lapses
- Due: concepts whose `next_review_at` is at or before now
- Misconceptions: open reteach-queue rows
- Coverage: concepts with a current judgment over all concepts. The rate is null when there are no concepts

Changing due reviews or the reteach queue must not move the readiness composite.

## API and UI

`GET /api/readiness` returns this policy. The Exam Progress tab shows it above the exam report:

- Laptop is the primary layout. At 800px and wider, gates sit beside the headline. Narrower widths stack.
- At 390px the panel wraps. It does not use nowrap rows or a horizontal scroll.
- Domain rows, gates, phase breakdown, and evidence counts are visible together.
- Insufficient evidence renders as `—`, never as 0.
- Learning health is its own card.

`GET /api/exams/timing` remains the raw ledger and the per-type medians. It is not this score.

## Later, after 5 graded exams

Revisit the deferred surfaces and retune minimums, the Wilson band, and the mock flag against the real exams. Do not treat this policy version as a validated hiring model.
