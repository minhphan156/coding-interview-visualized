"use client";

export type ReadinessDomain = {
  id: string;
  label: string;
  weight: number;
  score: number | null;
  independentCount: number;
  minimumIndependent: number;
  distinctConcepts: number;
  sufficient: boolean;
};

export type ReadinessGate = {
  id: string;
  label: string;
  status: "open" | "clear";
  reason: string;
};

export type ReadinessPhase = {
  id: string;
  label: string;
  medianSeconds: number | null;
  medianHintCount: number | null;
  completionRate: number | null;
  completed: number;
  sampled: number;
};

export type ReadinessReport = {
  framing: "provisional" | "verified";
  framingDetail: string;
  profile: { id: string; label: string; frontendNote: string; weights: Record<string, number> };
  composite: { headline: number | null; verified: number | null };
  band: { id: string; label: string };
  readyBandBlocked: boolean;
  uncertainty: { low: number | null; high: number | null };
  evidence: {
    windowDays: number;
    judgments: number;
    independentJudgments: number;
    novelCoding: number;
    freshness: "none" | "fresh" | "aging" | "stale";
    freshnessDays: number | null;
  };
  domains: ReadinessDomain[];
  gates: ReadinessGate[];
  phases: ReadinessPhase[];
  gradedExams: number;
  deferredUntilGradedExams: number;
  learningHealth: {
    note: string;
    retention: { solidConcepts: number; independentPasses: number; lapses: number };
    due: { count: number };
    misconceptions: { openReteach: number };
    coverage: { assessedConcepts: number; totalConcepts: number; rate: number | null };
  };
};

function formatDuration(seconds: number | null) {
  if (seconds === null) return "—";
  const rounded = Math.round(seconds);
  const minutes = Math.floor(rounded / 60);
  const remainder = Math.abs(rounded % 60);
  if (minutes === 0) return `${remainder}s`;
  return `${minutes}m ${remainder.toString().padStart(2, "0")}s`;
}

function formatRate(phase: ReadinessPhase) {
  if (phase.completionRate === null) return "—";
  return `${Math.round(phase.completionRate * 100)}% · ${phase.completed}/${phase.sampled}`;
}

function formatPhaseValue(phase: ReadinessPhase) {
  if (phase.id === "hints") return phase.medianHintCount === null ? "—" : `${Number.isInteger(phase.medianHintCount) ? phase.medianHintCount : phase.medianHintCount.toFixed(1)} median`;
  return formatDuration(phase.medianSeconds);
}

const freshnessLabel = { none: "No evidence yet", fresh: "Fresh", aging: "Aging", stale: "Stale" } as const;

export function ReadinessPanel({ report, status }: { report: ReadinessReport | null; status: "loading" | "unavailable" | "ready" }) {
  if (status !== "ready" || !report) {
    return <article aria-label="Interview readiness" className="min-w-0 max-w-full rounded-2xl border border-white/10 bg-zinc-900/60 p-4 sm:p-5">
      <h2 className="text-xl font-semibold">Interview readiness</h2>
      <p className="mt-2 break-words text-sm text-zinc-400">{status === "loading" ? "Loading the readiness estimate." : "Readiness cannot be loaded from the local server. No score is assumed."}</p>
    </article>;
  }
  const headline = report.composite.headline;
  const bandText = headline === null ? "No verified score" : `Plausible ${report.uncertainty.low ?? "—"}–${report.uncertainty.high ?? "—"}`;
  return <div className="min-w-0 max-w-full space-y-4">
    <article aria-label="Interview readiness" className="min-w-0 max-w-full rounded-2xl border border-white/10 bg-zinc-900/60 p-4 sm:p-5">
      <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-xl font-semibold">Interview readiness</h2>
        <p className="text-sm text-zinc-400">{report.profile.label}</p>
      </div>
      <p className="mt-2 break-words text-sm text-zinc-400">{report.profile.frontendNote}</p>
      <div className="mt-4 grid min-w-0 gap-4 min-[800px]:grid-cols-2">
        <div className="min-w-0">
          <p className="text-xs tracking-wide text-zinc-500 uppercase">{report.framing === "verified" ? "Verified estimate" : "Provisional"}</p>
          <p className="mt-1 text-5xl font-semibold tabular-nums tracking-tight" aria-label="Readiness headline">{headline === null ? "—" : headline}</p>
          <p className="mt-2 break-words text-sm text-zinc-200">{report.band.label}</p>
          <p className="mt-1 break-words text-sm text-zinc-400">{bandText}</p>
          <p className="mt-3 break-words text-sm text-zinc-400">{report.framingDetail}</p>
        </div>
        <div className="min-w-0">
          <h3 className="text-sm font-medium text-zinc-300">Gates {report.readyBandBlocked ? "· ready band blocked" : "· ready band open"}</h3>
          <ul className="mt-2 space-y-2">
            {report.gates.map((gate) => <li key={gate.id} className={`min-w-0 break-words rounded-xl border p-3 ${gate.status === "open" ? "border-amber-300/40" : "border-white/10"}`}>
              <p className="text-sm font-medium">{gate.status === "open" ? "Open" : "Clear"} · {gate.label}</p>
              <p className="mt-1 break-words text-sm text-zinc-400">{gate.reason}</p>
            </li>)}
          </ul>
        </div>
      </div>
      <h3 className="mt-6 text-sm font-medium text-zinc-300">Domains</h3>
      <ul className="mt-2 min-w-0">
        {report.domains.map((domain) => <li key={domain.id} className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-white/5 py-3 last:border-b-0">
          <div className="min-w-0">
            <p className="break-words font-medium">{domain.label} <span className="text-sm text-zinc-500">{Math.round(domain.weight * 100)}%</span></p>
            <p className="break-words text-xs text-zinc-500">{domain.independentCount} of {domain.minimumIndependent} independent · {domain.distinctConcepts} concepts{domain.sufficient ? "" : " · not enough evidence"}</p>
          </div>
          <p className="text-2xl font-semibold tabular-nums">{domain.score === null ? "—" : domain.score}</p>
        </li>)}
      </ul>
      <h3 className="mt-6 text-sm font-medium text-zinc-300">Phase breakdown</h3>
      <p className="mt-1 break-words text-xs text-zinc-500">Medians use only items that recorded the phase. The rate beside each time is how many shown coding items reached it.</p>
      <ul className="mt-2 min-w-0">
        {report.phases.map((phase) => <li key={phase.id} className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-b border-white/5 py-2 last:border-b-0">
          <p className="min-w-0 break-words text-sm">{phase.label}</p>
          <p className="text-sm tabular-nums text-zinc-200">{formatPhaseValue(phase)} <span className="text-zinc-500">{formatRate(phase)}</span></p>
        </li>)}
      </ul>
      <p className="mt-4 break-words text-sm text-zinc-400">
        {report.evidence.judgments} judgments · {report.evidence.independentJudgments} independent · {report.evidence.novelCoding} novel coding · {freshnessLabel[report.evidence.freshness]}
        {report.evidence.freshnessDays === null ? "" : ` · ${report.evidence.freshnessDays}d`} · last {report.evidence.windowDays} days
      </p>
      <p className="mt-2 break-words text-xs text-zinc-500">{report.gradedExams} graded exam{report.gradedExams === 1 ? "" : "s"}. Velocity lab, gap map, story bank, mocks, and the cockpit stay deferred until {report.deferredUntilGradedExams} real graded exams.</p>
    </article>
    <article aria-label="Learning health" className="min-w-0 max-w-full rounded-2xl border border-white/10 bg-zinc-900/60 p-4 sm:p-5">
      <h2 className="text-xl font-semibold">Learning health</h2>
      <p className="mt-2 break-words text-sm text-zinc-400">{report.learningHealth.note}</p>
      <dl className="mt-4 grid min-w-0 grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="min-w-0 rounded-xl border border-white/10 p-3"><dt className="text-xs text-zinc-400">Retention</dt><dd className="mt-1 break-words text-sm">{report.learningHealth.retention.solidConcepts} solid · {report.learningHealth.retention.independentPasses} passes · {report.learningHealth.retention.lapses} lapses</dd></div>
        <div className="min-w-0 rounded-xl border border-white/10 p-3"><dt className="text-xs text-zinc-400">Due</dt><dd className="mt-1 text-2xl font-semibold tabular-nums">{report.learningHealth.due.count}</dd></div>
        <div className="min-w-0 rounded-xl border border-white/10 p-3"><dt className="text-xs text-zinc-400">Misconceptions</dt><dd className="mt-1 text-2xl font-semibold tabular-nums">{report.learningHealth.misconceptions.openReteach}</dd></div>
        <div className="min-w-0 rounded-xl border border-white/10 p-3"><dt className="text-xs text-zinc-400">Coverage</dt><dd className="mt-1 break-words text-sm">{report.learningHealth.coverage.rate === null ? "—" : `${report.learningHealth.coverage.assessedConcepts}/${report.learningHealth.coverage.totalConcepts}`}</dd></div>
      </dl>
    </article>
  </div>;
}
