"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  createBackup,
  getProgressSyncServerSnapshot,
  getProgressSyncStatus,
  LOCAL_BACKEND_URL,
  restoreBackup,
  subscribeProgressSync,
} from "@/lib/progress-store";

type Concept = {
  id: string;
  title: string;
  kind: "problem" | "system-design" | "concept";
  state: "not_learned" | "seen" | "shaky" | "solid";
  lastLearnedAt: number | null;
  nextReviewAt: number | null;
  updatedAt: number;
};
type LearningResponse = {
  concepts: Concept[];
  counts: Record<Concept["state"], number>;
  due: Concept[];
  recentlyLearned: Concept[];
};

async function fetchLearning(): Promise<LearningResponse> {
  const response = await fetch(`${LOCAL_BACKEND_URL}/api/learning`, { cache: "no-store", mode: "cors", credentials: "omit" });
  if (!response.ok) throw new Error(`Backend returned ${response.status}`);
  return response.json() as Promise<LearningResponse>;
}

function formatDate(value: number | null) {
  if (value === null) return "Not studied yet";
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(value);
}

function problemHref(concept: Concept) {
  return concept.kind === "problem" ? `/problems/${concept.id}` : "/system-design";
}

function ConceptLink({ concept, onRecall }: { concept: Concept; onRecall: (id: string, pass: boolean) => void }) {
  return (
    <li className="flex min-w-0 flex-wrap items-center gap-2 border-t border-white/10 py-3 first:border-0">
      <Link className="min-w-0 flex-1 text-sm font-medium text-zinc-100 underline-offset-4 hover:text-violet-200 hover:underline" href={problemHref(concept)}>
        {concept.title}
      </Link>
      <span className="text-xs text-zinc-400">{formatDate(concept.lastLearnedAt)}</span>
      <button type="button" onClick={() => onRecall(concept.id, false)} className="min-h-11 rounded-lg border border-amber-300/30 px-3 text-xs font-medium text-amber-200 hover:bg-amber-300/10 focus-visible:outline-2 focus-visible:outline-amber-200">
        Shaky
      </button>
      <button type="button" onClick={() => onRecall(concept.id, true)} className="min-h-11 rounded-lg border border-emerald-300/30 px-3 text-xs font-medium text-emerald-200 hover:bg-emerald-300/10 focus-visible:outline-2 focus-visible:outline-emerald-200">
        Recalled
      </button>
    </li>
  );
}

export function LearningDashboard() {
  const connection = useSyncExternalStore(subscribeProgressSync, getProgressSyncStatus, getProgressSyncServerSnapshot);
  const [data, setData] = useState<LearningResponse | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    if (connection !== "connected") return;
    try {
      setData(await fetchLearning());
      setMessage("");
    } catch {
      setMessage("Learning ledger is temporarily unavailable. Browser progress is still saved.");
    }
  }, [connection]);

  useEffect(() => {
    if (connection !== "connected") return;
    let active = true;
    void fetchLearning().then((next) => {
      if (active) setData(next);
    }).catch(() => {
      if (active) setMessage("Learning ledger is temporarily unavailable. Browser progress is still saved.");
    });
    return () => { active = false; };
  }, [connection]);

  const recordRecall = async (conceptId: string, passed: boolean) => {
    setBusy(true);
    try {
      const response = await fetch(`${LOCAL_BACKEND_URL}/api/learning/events`, {
        method: "POST",
        mode: "cors",
        credentials: "omit",
        headers: { "Content-Type": "application/json", "X-CIV-Client": "1" },
        body: JSON.stringify({ conceptId, eventType: passed ? "recall_pass" : "recall_fail" }),
      });
      if (!response.ok) throw new Error("Could not record recall result.");
      await load();
    } catch {
      setMessage("Could not save the recall result. Your browser progress is still safe.");
    } finally {
      setBusy(false);
    }
  };

  const exportBackup = async () => {
    setBusy(true);
    try {
      const backup = await createBackup();
      const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" }));
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `coding-interview-visualized-${new Date().toISOString().slice(0, 10)}.json`;
      anchor.click();
      URL.revokeObjectURL(url);
      setMessage(backup.learning ? "Backup downloaded with the learning ledger. Keep it somewhere private." : "Backup downloaded. The local backend was offline, so ledger history was not included.");
    } catch {
      setMessage("Could not create the backup. Check browser storage permissions and try again.");
    } finally {
      setBusy(false);
    }
  };

  const importBackup = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      if (file.size > 10_000_000) throw new Error("Backup must be 10 MB or smaller.");
      const input: unknown = JSON.parse(await file.text());
      await restoreBackup(input);
      setMessage("Backup validated and merged. Existing non-empty progress was preserved.");
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Backup could not be restored.");
    } finally {
      setBusy(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  };

  const counts = data?.counts ?? { solid: 0, shaky: 0, seen: 0, not_learned: 0 };
  return (
    <section aria-labelledby="learning-progress-title" className="my-8 rounded-2xl border border-white/10 bg-zinc-900/60 p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-mono text-xs tracking-[0.18em] text-violet-300 uppercase">Study partner</p>
          <h2 id="learning-progress-title" className="mt-1 text-xl font-semibold">Learning progress</h2>
          <p className="mt-1 text-sm text-zinc-400">
            {connection === "connected" ? "Recall results are tracked in your local learning ledger." : "Ledger tracking needs the local backend; browser progress still saves offline."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={busy} onClick={() => void exportBackup()} className="min-h-11 rounded-lg border border-white/15 px-3 text-sm hover:bg-white/5 disabled:opacity-50">Export backup</button>
          <button type="button" disabled={busy} onClick={() => fileInput.current?.click()} className="min-h-11 rounded-lg border border-white/15 px-3 text-sm hover:bg-white/5 disabled:opacity-50">Restore backup</button>
          <input ref={fileInput} className="sr-only" type="file" accept="application/json,.json" aria-label="Choose a progress backup" onChange={(event) => void importBackup(event.currentTarget.files?.[0])} />
        </div>
      </div>

      {connection === "connected" ? (
        <>
          <dl className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-5">
            {([["solid", "Solid"], ["shaky", "Shaky"], ["seen", "Seen"], ["not_learned", "Not learned"]] as const).map(([key, label]) => (
              <div key={key} className="rounded-xl border border-white/10 bg-black/15 px-3 py-2.5">
                <dt className="text-xs text-zinc-400">{label}</dt><dd className="mt-1 text-xl font-semibold">{counts[key]}</dd>
              </div>
            ))}
            <div className="rounded-xl border border-violet-300/20 bg-violet-300/5 px-3 py-2.5">
              <dt className="text-xs text-violet-200">Due now</dt><dd className="mt-1 text-xl font-semibold">{data?.due.length ?? 0}</dd>
            </div>
          </dl>
          <div className="mt-5 grid gap-5 md:grid-cols-2">
            <div>
              <h3 className="font-semibold">Due for review</h3>
              {data?.due.length ? <ul className="mt-2">{data.due.slice(0, 8).map((concept) => <ConceptLink key={concept.id} concept={concept} onRecall={(id, pass) => void recordRecall(id, pass)} />)}</ul> : <p className="mt-2 text-sm text-zinc-400">{data ? "Nothing is due. Mark a problem done or study it to begin." : "Loading your ledger…"}</p>}
            </div>
            <div>
              <h3 className="font-semibold">Recently learned</h3>
              {data?.recentlyLearned.length ? <ul className="mt-2">{data.recentlyLearned.slice(0, 8).map((concept) => <li key={concept.id} className="flex min-h-11 items-center justify-between gap-3 border-t border-white/10 py-2 first:border-0"><Link className="min-w-0 text-sm text-zinc-200 underline-offset-4 hover:text-violet-200 hover:underline" href={problemHref(concept)}>{concept.title}</Link><span className="shrink-0 text-xs text-zinc-400">{formatDate(concept.lastLearnedAt)}</span></li>)}</ul> : <p className="mt-2 text-sm text-zinc-400">{data ? "No study activity yet." : " "}</p>}
            </div>
          </div>
        </>
      ) : (
        <p className="mt-5 rounded-xl border border-white/10 bg-black/15 p-3 text-sm text-zinc-300">
          Start the local server with <code className="text-violet-200">npm run server:dev</code> to see review counts and record recall. This page never sends learning data to a hosted service.
        </p>
      )}
      {message && <p role="status" className="mt-3 text-sm text-zinc-300">{message}</p>}
    </section>
  );
}
