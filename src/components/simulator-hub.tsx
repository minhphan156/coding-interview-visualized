"use client";

// Simulator hub: scenario picker over every API-design concept on the
// study page. Each scenario is deep-linkable via #<scenario-id>; the
// endpoints journey (the original simulator) is the first scenario.

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { JourneySimulator } from "@/components/api-simulator";
import { scenariosA } from "@/components/sim-scenarios-a";
import { scenariosB } from "@/components/sim-scenarios-b";
import { scenariosC } from "@/components/sim-scenarios-c";
import { scenariosD } from "@/components/sim-scenarios-d";
import { chipStyle, type ScenarioDef } from "@/components/sim-chrome";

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
      if (byId.has(id)) setActiveId(id);
    };
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, []);

  const pick = useCallback((id: string) => {
    setActiveId(id);
    window.history.replaceState(null, "", `#${id}`);
  }, []);

  const active = byId.get(activeId) ?? journey;
  const ActiveComponent = active.Component;
  const activeIndex = SCENARIOS.findIndex((s) => s.id === active.id);
  const prev = activeIndex > 0 ? SCENARIOS[activeIndex - 1] : null;
  const next =
    activeIndex < SCENARIOS.length - 1 ? SCENARIOS[activeIndex + 1] : null;

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
      <p className="font-mono text-[12px] tracking-[0.18em] text-violet-300 uppercase">
        System Design · API simulator
      </p>
      <h1 className="mt-1 text-[28px] font-extrabold tracking-tight text-zinc-50">
        Every API concept, tappable.
      </h1>
      <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-zinc-300">
        {SCENARIOS.length} scenarios covering the whole API Design study
        page. Each one: tap the phone, watch the fake network call on the
        wire, and see exactly what changed in server state.
      </p>
      <div className="mt-3">
        <Link
          href="/system-design/api-design"
          className="inline-flex min-h-11 items-center rounded-xl border border-white/15 bg-white/[0.04] px-4 text-[15px] font-semibold text-zinc-100 transition-colors hover:border-violet-400/50 hover:bg-violet-500/10 focus-visible:outline-2 focus-visible:outline-violet-300"
        >
          ← API Design study notes
        </Link>
      </div>

      <nav aria-label="Simulator scenarios" className="mt-5">
        <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {SCENARIOS.map((scenario, index) => {
            const isActive = scenario.id === active.id;
            return (
              <li key={scenario.id}>
                <button
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => pick(scenario.id)}
                  className="min-h-11 w-full rounded-xl border px-3 py-2.5 text-left focus-visible:outline-2 focus-visible:outline-violet-300"
                  style={chipStyle(isActive)}
                >
                  <span className="block font-mono text-[12px] tracking-wide text-violet-300 uppercase">
                    {String(index + 1).padStart(2, "0")} · {scenario.section}
                  </span>
                  <span className="mt-0.5 block text-[15px] font-semibold">
                    {scenario.title}
                  </span>
                  <span className="mt-0.5 block text-[13px] leading-snug text-zinc-400">
                    {scenario.blurb}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      <div className="mt-6 border-t border-white/10 pt-6">
        <p className="font-mono text-[12px] tracking-[0.18em] text-violet-300 uppercase">
          {active.section}
        </p>
        <h2 className="mt-1 text-[24px] font-extrabold tracking-tight text-zinc-50">
          {active.title}
        </h2>
        <p className="mt-1 max-w-2xl text-[15px] text-zinc-300">
          {active.blurb}
        </p>
        <div className="mt-5">
          {/* Key remounts the scenario so state never leaks across picks. */}
          <ActiveComponent key={active.id} />
        </div>
      </div>

      <div className="mt-8 flex flex-wrap gap-2 border-t border-white/10 pt-5">
        {prev && (
          <button
            type="button"
            onClick={() => pick(prev.id)}
            className="min-h-11 flex-1 rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2.5 text-left text-[14px] font-semibold text-zinc-100 hover:border-violet-400/50 focus-visible:outline-2 focus-visible:outline-violet-300"
          >
            ← {prev.title}
          </button>
        )}
        {next && (
          <button
            type="button"
            onClick={() => pick(next.id)}
            className="min-h-11 flex-1 rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2.5 text-right text-[14px] font-semibold text-zinc-100 hover:border-violet-400/50 focus-visible:outline-2 focus-visible:outline-violet-300"
          >
            {next.title} →
          </button>
        )}
      </div>
    </div>
  );
}
