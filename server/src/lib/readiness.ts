import type { CivDatabase } from "./db";

/** Policy v1. See docs/BENCHMARK-DESIGN.md. Weights are a product choice, not a hiring formula. */
export const READINESS_POLICY_VERSION = 1;
export const WINDOW_DAYS = 28;
export const FRESH_DAYS = 14;
export const DEFERRED_UNTIL_GRADED_EXAMS = 5;

export const DOMAIN_WEIGHTS = {
  coding: 0.4,
  systemDesign: 0.3,
  backend: 0.2,
  behavioral: 0.1,
} as const;

const DOMAIN_ORDER = ["coding", "systemDesign", "backend", "behavioral"] as const;
export type DomainId = (typeof DOMAIN_ORDER)[number];

const DOMAIN_LABEL: Record<DomainId, string> = {
  coding: "Coding",
  systemDesign: "System design",
  backend: "Backend",
  behavioral: "Behavioral",
};

const MINIMUM_INDEPENDENT: Record<DomainId, number> = {
  coding: 20,
  systemDesign: 4,
  backend: 12,
  behavioral: 4,
};

const MINIMUM_DISTINCT: Record<DomainId, number> = {
  coding: 1,
  systemDesign: 2,
  backend: 4,
  behavioral: 4,
};

const NOVEL_CODING_COUNT = 6;
const NOVEL_CODING_FLOOR = 70;
const DESIGN_FLOOR = 60;
const BEHAVIORAL_FLOOR = 60;
const HINT_MEDIAN_LIMIT = 2;
const HINT_SHARE_LIMIT = 0.5;
const DAY_MS = 24 * 60 * 60 * 1000;

const BACKEND_FORMATS = new Set(["free_recall", "cued_short_answer", "application", "recognition"]);

export type DomainScore = {
  id: DomainId;
  label: string;
  weight: number;
  /** Rounded score once the evidence minimum is met. Null when evidence is short. Never a stand-in zero. */
  score: number | null;
  /** Unrounded mean of independent item scores. Null when this domain has no independent judgments. */
  rawScore: number | null;
  independentCount: number;
  judgmentCount: number;
  distinctConcepts: number;
  minimumIndependent: number;
  minimumDistinct: number;
  sufficient: boolean;
};

export type ReadinessGate = {
  id: "insufficient_evidence" | "novel_coding" | "design_fundamentals" | "hint_dependency" | "no_mock" | "behavioral";
  label: string;
  status: "open" | "clear";
  blocking: boolean;
  reason: string;
};

export type PhaseRow = {
  id: "time_to_approach" | "first_complete" | "debugging" | "hints";
  label: string;
  medianSeconds: number | null;
  medianHintCount: number | null;
  completionRate: number | null;
  completed: number;
  sampled: number;
};

export type ReadinessReport = {
  policyVersion: number;
  profile: {
    id: "senior-full-stack";
    label: "Senior Full-Stack";
    frontendNote: string;
    weights: { coding: number; systemDesign: number; backend: number; behavioral: number };
  };
  framing: "provisional" | "verified";
  framingDetail: string;
  composite: { raw: number | null; headline: number | null; verified: number | null };
  band: { id: string; label: string };
  readyBandBlocked: boolean;
  uncertainty: { low: number | null; high: number | null; method: string };
  evidence: {
    windowDays: number;
    judgments: number;
    independentJudgments: number;
    novelCoding: number;
    freshness: "none" | "fresh" | "aging" | "stale";
    freshnessDays: number | null;
    newestEvidenceAt: string | null;
  };
  domains: DomainScore[];
  gates: ReadinessGate[];
  phases: PhaseRow[];
  gradedExams: number;
  deferredUntilGradedExams: number;
  learningHealth: {
    separated: true;
    note: string;
    retention: { solidConcepts: number; independentPasses: number; lapses: number };
    due: { count: number };
    misconceptions: { openReteach: number };
    coverage: { assessedConcepts: number; totalConcepts: number; rate: number | null };
  };
};

type JudgmentRow = {
  score: number;
  independent: number;
  variantPass: number;
  createdAt: string;
  conceptSlug: string;
  format: string;
  questionId: string;
  questionVersion: number;
  itemId: string;
  transfer: number;
  repeatAttempt: number;
};

type TimingRow = {
  itemId: string | null;
  eventType: string;
  eventAt: string;
  format: string | null;
  metadataJson: string;
};

export function roundToNearest5(value: number): number {
  return Math.min(100, Math.max(0, Math.round(value / 5) * 5));
}

/** Weighted geometric mean. A null part means missing evidence and the result is null. A real zero stays zero. */
export function seniorFullStackGeometricMean(scores: Record<DomainId, number | null>): number | null {
  const parts: [number | null, number][] = DOMAIN_ORDER.map((id) => [scores[id], DOMAIN_WEIGHTS[id]]);
  if (parts.some(([score]) => score === null || Number.isNaN(score))) return null;
  if (parts.some(([score]) => (score as number) <= 0)) return 0;
  const logSum = parts.reduce((sum, [score, weight]) => sum + weight * Math.log((score as number) / 100), 0);
  return 100 * Math.exp(logSum);
}

export function wilsonBounds(proportion: number, sampleSize: number, z = 1.96): { low: number; high: number } | null {
  if (sampleSize <= 0 || proportion < 0 || proportion > 1) return null;
  const z2 = z * z;
  const denominator = 1 + z2 / sampleSize;
  const center = (proportion + z2 / (2 * sampleSize)) / denominator;
  const margin = (z * Math.sqrt((proportion * (1 - proportion) + z2 / (4 * sampleSize)) / sampleSize)) / denominator;
  return { low: Math.max(0, center - margin), high: Math.min(1, center + margin) };
}

function average(values: number[]): number | null {
  if (!values.length) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function domainOf(format: string): DomainId | null {
  if (format === "coding" || format === "debugging") return "coding";
  if (format === "system_design") return "systemDesign";
  if (format === "behavioral_leadership" || format === "behavioral_scope") return "behavioral";
  if (BACKEND_FORMATS.has(format)) return "backend";
  return null;
}

function bandFor(headline: number | null, readyAllowed: boolean): { id: string; label: string } {
  if (headline === null) return { id: "establishing-baseline", label: "Establishing baseline" };
  if (headline >= 85 && readyAllowed) return { id: "strong", label: "Strong demonstrated preparation" };
  if (headline >= 70 && readyAllowed) return { id: "interview-ready", label: "Interview-ready" };
  if (headline >= 55) return { id: "approaching", label: "Approaching interview conditions" };
  if (headline >= 40) return { id: "developing", label: "Developing" };
  return { id: "foundational", label: "Foundational gaps" };
}

function secondsBetween(start: string | null, end: string | null): number | null {
  if (!start || !end) return null;
  const delta = (Date.parse(end) - Date.parse(start)) / 1000;
  if (!Number.isFinite(delta) || delta < 0) return null;
  return delta;
}

function parseMetadata(metadataJson: string): Record<string, unknown> {
  try {
    const value = JSON.parse(metadataJson) as unknown;
    return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
  } catch {
    return {};
  }
}

export function phaseRowsFromEvents(events: { itemId: string; eventType: string; eventAt: string; metadata: Record<string, unknown> }[]): PhaseRow[] {
  const byItem = new Map<string, typeof events>();
  for (const event of events) {
    const list = byItem.get(event.itemId) ?? [];
    list.push(event);
    byItem.set(event.itemId, list);
  }
  const approach: number[] = [];
  const firstComplete: number[] = [];
  const debugging: number[] = [];
  const hintCounts: number[] = [];
  let approachDone = 0;
  let completeDone = 0;
  let debugDone = 0;
  let submitted = 0;
  let sampled = 0;
  for (const itemEvents of byItem.values()) {
    const ordered = [...itemEvents].sort((left, right) => left.eventAt.localeCompare(right.eventAt) || left.eventType.localeCompare(right.eventType));
    const shown = ordered.find((event) => event.eventType === "item_shown")?.eventAt ?? null;
    if (!shown) continue;
    sampled += 1;
    const milestoneAt = (name: string) => ordered.find((event) => event.eventType === "coding_milestone" && event.metadata.milestone === name)?.eventAt ?? null;
    const approachAt = ordered.find((event) => event.eventType === "approach_stated")?.eventAt ?? milestoneAt("approach");
    const completeAt = milestoneAt("tests_passed");
    const codeAt = milestoneAt("first_code");
    const approachSeconds = secondsBetween(shown, approachAt);
    const completeSeconds = secondsBetween(shown, completeAt);
    const debugSeconds = secondsBetween(codeAt, completeAt);
    if (approachSeconds !== null) {
      approach.push(approachSeconds);
      approachDone += 1;
    }
    if (completeSeconds !== null) {
      firstComplete.push(completeSeconds);
      completeDone += 1;
    }
    if (debugSeconds !== null) {
      debugging.push(debugSeconds);
      debugDone += 1;
    }
    const didSubmit = ordered.some((event) => event.eventType === "submitted");
    if (didSubmit) {
      submitted += 1;
      hintCounts.push(ordered.filter((event) => event.eventType === "hint_used").length);
    }
  }
  const rate = (completed: number) => sampled === 0 ? null : completed / sampled;
  return [
    { id: "time_to_approach", label: "Time to approach", medianSeconds: median(approach), medianHintCount: null, completionRate: rate(approachDone), completed: approachDone, sampled },
    { id: "first_complete", label: "First complete", medianSeconds: median(firstComplete), medianHintCount: null, completionRate: rate(completeDone), completed: completeDone, sampled },
    { id: "debugging", label: "Debugging", medianSeconds: median(debugging), medianHintCount: null, completionRate: rate(debugDone), completed: debugDone, sampled },
    { id: "hints", label: "Hints", medianSeconds: null, medianHintCount: median(hintCounts), completionRate: rate(submitted), completed: submitted, sampled },
  ];
}

function learningHealth(db: CivDatabase, nowMs: number): ReadinessReport["learningHealth"] {
  const concepts = db.prepare(`SELECT COUNT(*) AS total,
    COALESCE(SUM(CASE WHEN state = 'solid' THEN 1 ELSE 0 END), 0) AS solid,
    COALESCE(SUM(CASE WHEN next_review_at IS NOT NULL AND next_review_at <= ? THEN 1 ELSE 0 END), 0) AS due
    FROM concepts`).get(nowMs) as { total: number; solid: number; due: number };
  const profile = db.prepare(`SELECT COALESCE(SUM(independent_passes), 0) AS passes, COALESCE(SUM(lapse_count), 0) AS lapses
    FROM concept_profile`).get() as { passes: number; lapses: number };
  const reteach = db.prepare("SELECT COUNT(*) AS open FROM reteach_queue WHERE status = 'open'").get() as { open: number };
  const assessed = db.prepare(`SELECT COUNT(DISTINCT concept_slug) AS count FROM concept_judgments j
    WHERE NOT EXISTS (SELECT 1 FROM concept_judgments child WHERE child.supersedes_id = j.id)`).get() as { count: number };
  return {
    separated: true,
    note: "Learning health tracks retention, review, misconceptions, and coverage. It is not an input to interview readiness.",
    retention: { solidConcepts: concepts.solid, independentPasses: profile.passes, lapses: profile.lapses },
    due: { count: concepts.due },
    misconceptions: { openReteach: reteach.open },
    coverage: {
      assessedConcepts: assessed.count,
      totalConcepts: concepts.total,
      rate: concepts.total === 0 ? null : assessed.count / concepts.total,
    },
  };
}

export function getReadiness(db: CivDatabase, now = new Date()): ReadinessReport {
  const nowMs = now.getTime();
  const windowStart = new Date(nowMs - WINDOW_DAYS * DAY_MS).toISOString();
  const judgments = db.prepare(`SELECT j.score, j.independent, j.variant_pass AS variantPass, j.created_at AS createdAt,
    j.concept_slug AS conceptSlug, q.format, q.id AS questionId, q.version AS questionVersion, i.id AS itemId,
    EXISTS (SELECT 1 FROM question_sources qs WHERE qs.question_id = q.id AND qs.question_version = q.version AND qs.relationship = 'transfer') AS transfer,
    EXISTS (SELECT 1 FROM attempts earlier JOIN exam_items earlier_item ON earlier_item.id = earlier.item_id
      WHERE earlier_item.question_id = i.question_id AND earlier_item.question_version = i.question_version
        AND earlier.id <> a.id AND earlier.submitted_at IS NOT NULL AND earlier.submitted_at < a.submitted_at) AS repeatAttempt
    FROM concept_judgments j
    JOIN attempts a ON a.id = j.attempt_id
    JOIN exam_items i ON i.id = a.item_id
    JOIN question_bank q ON q.id = i.question_id AND q.version = i.question_version
    WHERE NOT EXISTS (SELECT 1 FROM concept_judgments child WHERE child.supersedes_id = j.id)
      AND j.created_at >= ?`).all(windowStart) as JudgmentRow[];
  const newestJudgment = db.prepare(`SELECT MAX(created_at) AS createdAt FROM concept_judgments j
    WHERE NOT EXISTS (SELECT 1 FROM concept_judgments child WHERE child.supersedes_id = j.id)`).get() as { createdAt: string | null };
  const newestTiming = db.prepare("SELECT MAX(event_at) AS eventAt FROM exam_timing_events").get() as { eventAt: string | null };
  const timing = db.prepare(`SELECT item_id AS itemId, event_type AS eventType, event_at AS eventAt, format, metadata_json AS metadataJson
    FROM exam_timing_events
    WHERE event_at >= ? AND format IN ('coding', 'debugging') AND item_id IS NOT NULL`).all(windowStart) as TimingRow[];
  const designPhases = db.prepare(`SELECT metadata_json AS metadataJson FROM exam_timing_events
    WHERE event_at >= ? AND event_type = 'system_design_phase'`).all(windowStart) as { metadataJson: string }[];
  const sessions = db.prepare(`SELECT plan_json AS planJson, status, created_at AS createdAt FROM exam_sessions WHERE created_at >= ?`).all(windowStart) as
    { planJson: string; status: string; createdAt: string }[];
  const graded = db.prepare("SELECT COUNT(*) AS count FROM exam_sessions WHERE status = 'graded'").get() as { count: number };

  const grouped = new Map<DomainId, JudgmentRow[]>();
  for (const id of DOMAIN_ORDER) grouped.set(id, []);
  for (const row of judgments) {
    const domain = domainOf(row.format);
    if (domain) grouped.get(domain)?.push(row);
  }

  const domains: DomainScore[] = DOMAIN_ORDER.map((id) => {
    const rows = grouped.get(id) ?? [];
    const independent = rows.filter((row) => row.independent === 1);
    const raw = average(independent.map((row) => (row.score / 4) * 100));
    const distinct = new Set(independent.map((row) => row.conceptSlug)).size;
    const sufficient = independent.length >= MINIMUM_INDEPENDENT[id] && distinct >= MINIMUM_DISTINCT[id] && raw !== null;
    return {
      id,
      label: DOMAIN_LABEL[id],
      weight: DOMAIN_WEIGHTS[id],
      score: sufficient && raw !== null ? roundToNearest5(raw) : null,
      rawScore: raw,
      independentCount: independent.length,
      judgmentCount: rows.length,
      distinctConcepts: distinct,
      minimumIndependent: MINIMUM_INDEPENDENT[id],
      minimumDistinct: MINIMUM_DISTINCT[id],
      sufficient,
    };
  });

  const codingRows = (grouped.get("coding") ?? []).filter((row) => row.independent === 1);
  const novelRows = codingRows.filter((row) => row.variantPass === 1 || row.transfer === 1 || row.repeatAttempt === 0);
  const novelMean = average(novelRows.map((row) => (row.score / 4) * 100));
  const designRaw = domains.find((domain) => domain.id === "systemDesign")?.rawScore ?? null;
  const completedDesignPhase = designPhases.some((row) => {
    const metadata = parseMetadata(row.metadataJson);
    return metadata.action === "completed" && (metadata.phase === "deep_dive" || metadata.phase === "tradeoffs");
  });
  const phaseEvents = timing.map((row) => ({
    itemId: row.itemId as string,
    eventType: row.eventType,
    eventAt: row.eventAt,
    metadata: parseMetadata(row.metadataJson),
  }));
  const phases = phaseRowsFromEvents(phaseEvents);
  const hintPhase = phases.find((phase) => phase.id === "hints");
  const hintMedian = hintPhase?.medianHintCount ?? null;
  const submittedCoding = hintPhase?.completed ?? 0;
  const hintEventsByItem = new Map<string, number>();
  const submittedItems = new Set<string>();
  const shownItems = new Set<string>();
  for (const event of phaseEvents) {
    if (event.eventType === "item_shown") shownItems.add(event.itemId);
    if (event.eventType === "submitted") submittedItems.add(event.itemId);
    if (event.eventType === "hint_used") hintEventsByItem.set(event.itemId, (hintEventsByItem.get(event.itemId) ?? 0) + 1);
  }
  const submittedShown = [...submittedItems].filter((itemId) => shownItems.has(itemId));
  const substantialHints = submittedShown.filter((itemId) => (hintEventsByItem.get(itemId) ?? 0) >= HINT_MEDIAN_LIMIT).length;
  const hintShare = submittedShown.length === 0 ? null : substantialHints / submittedShown.length;
  const mockRecorded = sessions.some((session) => {
    if (session.status !== "graded" && session.status !== "submitted") return false;
    try {
      const plan = JSON.parse(session.planJson) as { mode?: unknown };
      return plan.mode === "mock";
    } catch {
      return false;
    }
  });
  const behavioral = domains.find((domain) => domain.id === "behavioral");
  const behavioralRaw = behavioral?.rawScore ?? null;

  const shortDomains = domains.filter((domain) => !domain.sufficient).map((domain) => domain.label);
  const gates: ReadinessGate[] = [
    {
      id: "insufficient_evidence",
      label: "Evidence",
      status: shortDomains.length ? "open" : "clear",
      blocking: shortDomains.length > 0,
      reason: shortDomains.length
        ? `${shortDomains.join(", ")} ${shortDomains.length === 1 ? "is" : "are"} below the evidence minimum. No verified score.`
        : "Every domain has the minimum recent independent evidence.",
    },
    {
      id: "novel_coding",
      label: "Novel coding",
      status: novelRows.length >= NOVEL_CODING_COUNT && (novelMean ?? 0) >= NOVEL_CODING_FLOOR ? "clear" : "open",
      blocking: !(novelRows.length >= NOVEL_CODING_COUNT && (novelMean ?? 0) >= NOVEL_CODING_FLOOR),
      reason: novelRows.length >= NOVEL_CODING_COUNT && (novelMean ?? 0) >= NOVEL_CODING_FLOOR
        ? `${novelRows.length} independent novel coding attempts average ${Math.round(novelMean ?? 0)}.`
        : `${novelRows.length} independent novel coding attempt${novelRows.length === 1 ? "" : "s"}. The ready band needs ${NOVEL_CODING_COUNT} averaging at least ${NOVEL_CODING_FLOOR}.`,
    },
    {
      id: "design_fundamentals",
      label: "Design fundamentals",
      status: designRaw !== null && designRaw >= DESIGN_FLOOR && completedDesignPhase ? "clear" : "open",
      blocking: !(designRaw !== null && designRaw >= DESIGN_FLOOR && completedDesignPhase),
      reason: designRaw === null
        ? "No independent system-design judgments in this window."
        : designRaw < DESIGN_FLOOR
          ? `System-design score is ${Math.round(designRaw)}, below ${DESIGN_FLOOR}.`
          : completedDesignPhase
            ? "System design is at or above the floor and includes a completed deep dive or trade-off."
            : "No completed deep-dive or trade-off phase in this window.",
    },
    {
      id: "hint_dependency",
      label: "Hint dependency",
      status: submittedCoding > 0 && hintMedian !== null && hintMedian < HINT_MEDIAN_LIMIT && (hintShare ?? 1) <= HINT_SHARE_LIMIT ? "clear" : "open",
      blocking: !(submittedCoding > 0 && hintMedian !== null && hintMedian < HINT_MEDIAN_LIMIT && (hintShare ?? 1) <= HINT_SHARE_LIMIT),
      reason: submittedCoding === 0
        ? "No submitted coding timing in this window."
        : hintMedian !== null && hintMedian >= HINT_MEDIAN_LIMIT
          ? `Median hints on submitted coding items is ${hintMedian}.`
          : (hintShare ?? 0) > HINT_SHARE_LIMIT
            ? "More than half of submitted coding items used two or more hints."
            : "Submitted coding items are not hint-dependent.",
    },
    {
      id: "no_mock",
      label: "Mock",
      status: mockRecorded ? "clear" : "open",
      blocking: !mockRecorded,
      reason: mockRecorded
        ? "A mock session is recorded in this window."
        : "No mock interview is recorded. Readiness stays unverified.",
    },
    {
      id: "behavioral",
      label: "Behavioral",
      status: (behavioral?.sufficient ?? false) && behavioralRaw !== null && behavioralRaw >= BEHAVIORAL_FLOOR ? "clear" : "open",
      blocking: !((behavioral?.sufficient ?? false) && behavioralRaw !== null && behavioralRaw >= BEHAVIORAL_FLOOR),
      reason: !(behavioral?.sufficient)
        ? "Behavioral evidence is below the ownership minimum."
        : behavioralRaw !== null && behavioralRaw < BEHAVIORAL_FLOOR
          ? `Behavioral score is ${Math.round(behavioralRaw)}, below ${BEHAVIORAL_FLOOR}.`
          : "Behavioral evidence meets the ownership minimum.",
    },
  ];

  const evidenceSufficient = gates.every((gate) => gate.id !== "insufficient_evidence" || !gate.blocking);
  const rawParts = Object.fromEntries(domains.map((domain) => [domain.id, domain.rawScore])) as Record<DomainId, number | null>;
  const raw = evidenceSufficient ? seniorFullStackGeometricMean(rawParts) : null;
  const headline = raw === null ? null : roundToNearest5(raw);
  const readyBandBlocked = gates.some((gate) => gate.blocking);
  const verified = headline !== null && !readyBandBlocked ? headline : null;
  const proportions = judgments.filter((row) => row.independent === 1 && domainOf(row.format)).map((row) => row.score / 4);
  let uncertainty: ReadinessReport["uncertainty"] = { low: null, high: null, method: "wilson-half-width-around-headline" };
  if (headline !== null && proportions.length > 0) {
    const mean = average(proportions) ?? 0;
    const bounds = wilsonBounds(mean, proportions.length);
    if (bounds) {
      const half = ((bounds.high - bounds.low) / 2) * 100;
      uncertainty = {
        low: Math.min(headline, roundToNearest5(Math.max(0, headline - half))),
        high: Math.max(headline, roundToNearest5(Math.min(100, headline + half))),
        method: "wilson-half-width-around-headline",
      };
    }
  }

  const newest = [newestJudgment.createdAt, newestTiming.eventAt].filter((value): value is string => Boolean(value)).sort().at(-1) ?? null;
  const freshnessDays = newest ? Math.max(0, Math.floor((nowMs - Date.parse(newest)) / DAY_MS)) : null;
  const freshness = freshnessDays === null ? "none" : freshnessDays <= FRESH_DAYS ? "fresh" : freshnessDays <= WINDOW_DAYS ? "aging" : "stale";
  const framing = verified === null ? "provisional" : "verified";

  return {
    policyVersion: READINESS_POLICY_VERSION,
    profile: {
      id: "senior-full-stack",
      label: "Senior Full-Stack",
      frontendNote: "Frontend engineering is an existing professional strength. It is not a scored domain on the Senior Full-Stack profile.",
      weights: { ...DOMAIN_WEIGHTS },
    },
    framing,
    framingDetail: verified === null
      ? "Provisional practice estimate. This is not a verified interview-ready score and not a hiring probability."
      : "Verified only against this app's gates. This is still not a hiring probability.",
    composite: { raw, headline, verified },
    band: bandFor(headline, !readyBandBlocked),
    readyBandBlocked,
    uncertainty,
    evidence: {
      windowDays: WINDOW_DAYS,
      judgments: judgments.length,
      independentJudgments: judgments.filter((row) => row.independent === 1).length,
      novelCoding: novelRows.length,
      freshness,
      freshnessDays,
      newestEvidenceAt: newest,
    },
    domains,
    gates,
    phases,
    gradedExams: graded.count,
    deferredUntilGradedExams: DEFERRED_UNTIL_GRADED_EXAMS,
    learningHealth: learningHealth(db, nowMs),
  };
}
