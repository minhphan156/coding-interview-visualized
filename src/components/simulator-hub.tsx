"use client";

// Simulator hub: scenario picker over every API-design concept on the
// study page. Each scenario is deep-linkable via #<scenario-id>; the
// endpoints journey (the original simulator) is the first scenario.

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { JourneySimulator } from "@/components/api-simulator";
import { scenariosA } from "@/components/sim-scenarios-a";
import { scenariosB } from "@/components/sim-scenarios-b";
import { scenariosC } from "@/components/sim-scenarios-c";
import { scenariosD } from "@/components/sim-scenarios-d";
import { type ScenarioDef } from "@/components/sim-chrome";
import { useRegisterPageToc } from "@/components/app-shell";

const journey: ScenarioDef = {
  id: "journey",
  title: "Endpoints journey: buy a ticket",
  section: "05 · Visualize the endpoints",
  blurb:
    "Tap through the ticket app — every screen is one endpoint, and the DB shows what changed.",
  Component: JourneySimulator,
};

// Study-page order, not builder-group order.
const byId = new Map(
  [journey, ...scenariosA, ...scenariosB, ...scenariosC, ...scenariosD].map(
    (scenario) => [scenario.id, scenario],
  ),
);

const ORDER = [
  "api-types",
  "grpc",
  "resources",
  "request-parts",
  "journey",
  "graphql",
  "idempotent-methods",
  "pagination",
  "versioning",
  "errors",
  "status-codes",
  "auth",
  "rate-limit",
  "stateless",
  "principles",
  "realtime",
  "interview",
];

const SCENARIOS = ORDER.map((id) => byId.get(id)).filter(
  (scenario): scenario is ScenarioDef => Boolean(scenario),
);

export function SimulatorHub() {
  const [activeId, setActiveId] = useState<string>("journey");

  useEffect(() => {
    const fromHash = () => {
      const id = window.location.hash.replace("#", "");
      setActiveId(byId.has(id) ? id : journey.id);
    };
    fromHash();
    window.addEventListener("hashchange", fromHash);
    window.addEventListener("popstate", fromHash);
    return () => {
      window.removeEventListener("hashchange", fromHash);
      window.removeEventListener("popstate", fromHash);
    };
  }, []);

  const pick = useCallback((id: string) => {
    setActiveId(id);
    if (window.location.hash !== `#${id}`) {
      window.history.pushState(null, "", `#${id}`);
    }
  }, []);

  const active = byId.get(activeId) ?? journey;
  const toc = useMemo(() => ({
    kind: "api-scenarios" as const,
    items: SCENARIOS.map(({ id, title }, index) => ({
      id,
      number: String(index + 1),
      title,
    })),
    activeId: active.id,
    onJump: pick,
  }), [active.id, pick]);
  useRegisterPageToc(toc);
  const ActiveComponent = active.Component;
  const activeIndex = SCENARIOS.findIndex((s) => s.id === active.id);
  const prev = activeIndex > 0 ? SCENARIOS[activeIndex - 1] : null;
  const next =
    activeIndex < SCENARIOS.length - 1 ? SCENARIOS[activeIndex + 1] : null;

  return (
    <div className="api-simulator-page w-full px-4 py-4 sm:px-6">
      <header className="api-simulator-header mb-3 flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-mono text-[12px] tracking-[0.18em] text-violet-300 uppercase">
            {active.section}
          </p>
          <h1 className="mt-1 text-[24px] font-extrabold tracking-tight text-zinc-50">
            {active.title}
          </h1>
          <p className="mt-1 max-w-2xl text-[14px] text-zinc-300">{active.blurb}</p>
        </div>
        <Link
          href="/system-design/api-design"
          className="inline-flex min-h-10 items-center rounded-lg px-2 text-[13px] text-zinc-300 underline underline-offset-4 hover:text-white focus-visible:outline-2 focus-visible:outline-violet-300"
        >
          API Design study notes
        </Link>
      </header>

      <div className="api-simulator-content min-w-0">
        {/* A different scenario starts with fresh simulation state. */}
        <ActiveComponent key={active.id} />
      </div>

      <nav aria-label="Previous and next API scenarios" className="api-simulator-footer mt-3 flex flex-wrap gap-2 border-t border-white/10 pt-2">
        {prev && (
          <button
            type="button"
            onClick={() => pick(prev.id)}
            className="min-h-10 flex-1 rounded-lg px-2 text-left text-[13px] font-semibold text-zinc-200 hover:bg-white/[0.04] focus-visible:outline-2 focus-visible:outline-violet-300"
          >
            ← {prev.title}
          </button>
        )}
        {next && (
          <button
            type="button"
            onClick={() => pick(next.id)}
            className="min-h-10 flex-1 rounded-lg px-2 text-right text-[13px] font-semibold text-zinc-200 hover:bg-white/[0.04] focus-visible:outline-2 focus-visible:outline-violet-300"
          >
            {next.title} →
          </button>
        )}
      </nav>
    </div>
  );
}
