"use client";

import { ArrowRight, Check, Search } from "lucide-react";
import Link from "next/link";
import { useMemo, useState, useSyncExternalStore } from "react";
import { DifficultyBadge } from "@/components/difficulty-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  getProblemSort,
  getServerProblemSort,
  setProblemSort,
  sortProblems,
  subscribeProblemSort,
  type ProblemSortMode,
} from "@/lib/problem-sort";
import { toggleDone, useDoneProblems } from "@/lib/progress";
import { cn } from "@/lib/utils";
import type { Difficulty, Problem } from "@/lib/viz/types";
import { problems } from "@/problems";

const FILTERS: ("All" | Difficulty)[] = ["All", "Easy", "Medium", "Hard"];

const SORTS: { id: ProblemSortMode; label: string }[] = [
  { id: "number", label: "Number" },
  { id: "learned-newest", label: "Last learned: newest" },
  { id: "learned-oldest", label: "Last learned: oldest" },
];

function formatDoneAt(at: number): string {
  const date = new Date(at);
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    ...(date.getFullYear() !== new Date().getFullYear() && { year: "numeric" }),
    hour: "numeric",
    minute: "2-digit",
  });
}

export function ProblemLibrary() {
  const [query, setQuery] = useState("");
  const [difficulty, setDifficulty] = useState<"All" | Difficulty>("All");
  const done = useDoneProblems();
  const sortMode = useSyncExternalStore(subscribeProblemSort, getProblemSort, getServerProblemSort);
  const learnedLabel = sortMode !== "number";
  const doneCount = problems.filter((p) => p.slug in done).length;
  const countFor = (f: "All" | Difficulty) =>
    f === "All" ? problems.length : problems.filter((p) => p.difficulty === f).length;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return problems.filter((p) => {
      if (difficulty !== "All" && p.difficulty !== difficulty) return false;
      if (!q) return true;
      return [p.title, String(p.number ?? ""), p.pattern, ...p.tags].some((s) => s.toLowerCase().includes(q));
    });
  }, [query, difficulty]);

  const visible = useMemo(() => sortProblems(filtered, sortMode, done), [filtered, sortMode, done]);

  return (
    <div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by title, number, pattern or tag"
            className="h-11 pl-8 sm:h-9"
            aria-label="Search problems"
          />
        </div>
        <div className="flex items-center gap-3">
          <span className="text-sm text-muted-foreground">
            <span className={cn("font-medium", doneCount > 0 ? "text-emerald-300" : "text-foreground")}>{doneCount}</span>{" "}
            / {problems.length} done
          </span>
          <div className="flex items-center gap-1 rounded-lg bg-muted/50 p-0.5" role="group" aria-label="Filter by difficulty">
            {FILTERS.map((f) => (
              <button
                key={f}
                type="button"
                aria-pressed={difficulty === f}
                onClick={() => setDifficulty(f)}
                className={cn(
                  "min-h-11 rounded-md px-3 py-1 text-sm transition-colors sm:min-h-0",
                  difficulty === f ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {f} <span className="text-xs opacity-70">({countFor(f)})</span>
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span id="problem-sort-label" className="text-sm text-muted-foreground">
          Sort
        </span>
        <div
          className="flex flex-wrap items-center gap-1 rounded-lg bg-muted/50 p-0.5"
          role="group"
          aria-labelledby="problem-sort-label"
        >
          {SORTS.map((option) => (
            <button
              key={option.id}
              type="button"
              aria-pressed={sortMode === option.id}
              onClick={() => setProblemSort(option.id)}
              className={cn(
                "min-h-11 rounded-md px-3 py-1 text-left text-sm transition-colors sm:min-h-0",
                sortMode === option.id
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="mt-6 rounded-xl border border-dashed border-border p-10 text-center">
          <p className="font-medium">
            {difficulty !== "All" && countFor(difficulty) === 0 && !query.trim()
              ? `No ${difficulty} problems yet`
              : "No problems match your search"}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {difficulty !== "All" && countFor(difficulty) === 0 && !query.trim()
              ? `There are no ${difficulty} problems in the library right now. Try Easy or Medium.`
              : "Try a different keyword or difficulty."}
          </p>
          <Button variant="outline" className="mt-4 min-h-11 sm:min-h-0" onClick={() => { setQuery(""); setDifficulty("All"); }}>
            Clear filters
          </Button>
        </div>
      ) : (
        <ul className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((p) => (
            <ProblemCard key={p.slug} problem={p} doneAt={done[p.slug]} learnedLabel={learnedLabel} />
          ))}
        </ul>
      )}
    </div>
  );
}

function ProblemCard({
  problem: p,
  doneAt,
  learnedLabel,
}: {
  problem: Problem;
  doneAt: number | undefined;
  learnedLabel: boolean;
}) {
  const isDone = doneAt !== undefined;
  return (
    <li
      className={cn(
        "flex flex-col rounded-xl border bg-card/40 transition-colors has-[>a:hover]:bg-card",
        isDone
          ? "border-emerald-400/40 has-[>a:hover]:border-emerald-400/70"
          : "border-border has-[>a:hover]:border-violet-400/50",
      )}
    >
      <Link href={`/problems/${p.slug}`} className="group flex flex-1 flex-col p-4 pb-3">
        <div className="flex items-start justify-between gap-3">
          <h2 className="font-semibold leading-snug">
            {p.number !== undefined && <span className="text-muted-foreground">{p.number}.</span>}{" "}
            {p.title}
          </h2>
          <DifficultyBadge difficulty={p.difficulty} className="shrink-0" />
        </div>
        <p className="mt-2 text-sm text-violet-200/90">{p.pattern}</p>
        <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{p.guide.what.summary}</p>
        <div className="mt-auto flex items-end justify-between gap-2 pt-4">
          <div className="flex flex-wrap gap-1">
            {p.tags.map((t) => (
              <Badge key={t} variant="secondary" className="text-xs">
                {t}
              </Badge>
            ))}
          </div>
          <ArrowRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
        </div>
      </Link>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-border/60 px-4 py-2">
        <button
          type="button"
          onClick={() => toggleDone(p.slug)}
          aria-pressed={isDone}
          aria-label={isDone ? `Mark ${p.title} as not done` : `Mark ${p.title} as done`}
          className={cn(
            "group/done flex min-h-11 items-center gap-2 rounded-md px-1 text-sm transition-colors sm:min-h-0 sm:text-xs",
            isDone ? "text-emerald-300" : "text-muted-foreground hover:text-foreground",
          )}
        >
          <span
            className={cn(
              "flex size-5 items-center justify-center rounded-full border transition-colors",
              isDone ? "border-emerald-400 bg-emerald-400 text-emerald-950" : "border-muted-foreground/50 group-hover/done:border-foreground",
            )}
          >
            <Check className={cn("size-3.5", !isDone && "opacity-0 group-hover/done:opacity-40")} strokeWidth={3} />
          </span>
          {isDone ? "Done" : "Mark as done"}
        </button>
        {isDone && (
          <time dateTime={new Date(doneAt).toISOString()} className="text-sm text-muted-foreground sm:text-xs">
            {learnedLabel ? `Last learned ${formatDoneAt(doneAt)}` : formatDoneAt(doneAt)}
          </time>
        )}
        {learnedLabel && !isDone && (
          <span className="text-sm text-muted-foreground sm:text-xs">Not learned yet</span>
        )}
      </div>
    </li>
  );
}
