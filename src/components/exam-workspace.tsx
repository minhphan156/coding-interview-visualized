"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getExamShortcutAction } from "@/lib/exam-keyboard";
import { ReadinessPanel, type ReadinessReport } from "@/components/readiness-panel";

const API = `${process.env.NEXT_PUBLIC_CIV_API_BASE ?? "http://127.0.0.1:4780"}/api`;
const CACHE_KEY = "civ-exam-v1:cache";
const DRAFT_KEY = "civ-exam-v1:draft";
const OUTBOX_DB = "civ-exam-outbox-v1";
const OUTBOX_STORE = "submissions";
const tabs = ["Today", "Learn", "Exam", "Progress"] as const;
type Tab = typeof tabs[number];
type Exam = {
  id: string;
  targetDate: string;
  status: string;
  budgetSeconds: number;
  startedAt: string | null;
  deadline: string | null;
  items: { itemId: string; position: number; question: { prompt: string; format: string; difficulty: number; estimatedSeconds: number }; concepts: { conceptSlug: string; title: string }[] }[];
};
type OutboxEntry = { id: string; examId: string; itemId: string; answer: string; confidence: number | null; hintsUsed: number; selfLabel: string | null; requestId: string; queuedAt: string };
type TimingEntry = { id: string; examId: string; eventId: string; itemId: string | null; eventType: string; eventAt: string; metadata: Record<string, string | number | boolean>; requestId: string };
type AnswerDraft = { text: string; confidence: number | null; attemptId?: string; firstInputAt?: string; approachStatedAt?: string; hintsUsed?: number; codingMilestones?: string[] };
type ExamReport = {
  counts: { knows: number; doesnt_know: number; forgot: number; doesnt_understand: number };
  nextActions: string[];
  judgments: { id: string; title: string; bucket: string; isSuperseded: number; evidence: { finding: string; evidenceQuote: string | null; expectedDetail: string; explanation: string }[] }[];
};
const TIMING_STORE = "timing-events";

function id() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}
function outboxDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(OUTBOX_DB, 2);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(OUTBOX_STORE)) request.result.createObjectStore(OUTBOX_STORE, { keyPath: "id" });
      if (!request.result.objectStoreNames.contains(TIMING_STORE)) request.result.createObjectStore(TIMING_STORE, { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
async function queueSubmission(entry: OutboxEntry) {
  const db = await outboxDatabase();
  await new Promise<void>((resolve, reject) => {
    const request = db.transaction(OUTBOX_STORE, "readwrite").objectStore(OUTBOX_STORE).put(entry);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
  db.close();
}
async function readOutbox(): Promise<OutboxEntry[]> {
  const db = await outboxDatabase();
  const entries = await new Promise<OutboxEntry[]>((resolve, reject) => {
    const request = db.transaction(OUTBOX_STORE, "readonly").objectStore(OUTBOX_STORE).getAll();
    request.onsuccess = () => resolve(request.result as OutboxEntry[]);
    request.onerror = () => reject(request.error);
  });
  db.close();
  return entries;
}
async function removeOutbox(idToRemove: string) {
  const db = await outboxDatabase();
  await new Promise<void>((resolve, reject) => {
    const request = db.transaction(OUTBOX_STORE, "readwrite").objectStore(OUTBOX_STORE).delete(idToRemove);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
  db.close();
}
async function queueTiming(entry: TimingEntry) {
  const db = await outboxDatabase();
  await new Promise<void>((resolve, reject) => {
    const request = db.transaction(TIMING_STORE, "readwrite").objectStore(TIMING_STORE).put(entry);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
  db.close();
}
async function readTiming(): Promise<TimingEntry[]> {
  const db = await outboxDatabase();
  const entries = await new Promise<TimingEntry[]>((resolve, reject) => {
    const request = db.transaction(TIMING_STORE, "readonly").objectStore(TIMING_STORE).getAll();
    request.onsuccess = () => resolve(request.result as TimingEntry[]);
    request.onerror = () => reject(request.error);
  });
  db.close();
  return entries;
}
async function removeTiming(idToRemove: string) {
  const db = await outboxDatabase();
  await new Promise<void>((resolve, reject) => {
    const request = db.transaction(TIMING_STORE, "readwrite").objectStore(TIMING_STORE).delete(idToRemove);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
  db.close();
}
async function api(path: string, init: RequestInit = {}) {
  const response = await fetch(`${API}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", "X-CIV-Client": "1", ...init.headers },
    cache: "no-store",
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body?.error?.message ?? `Server returned ${response.status}`);
  return body;
}
function localDraft(): { examId: string | null; index: number; answers: Record<string, AnswerDraft>; tab: Tab; minutes: number } {
  try {
    const value = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? "null");
    if (value && typeof value === "object") return { examId: null, index: 0, answers: {}, tab: "Today", minutes: 60, ...value };
  } catch { /* browser storage can be unavailable */ }
  return { examId: null, index: 0, answers: {}, tab: "Today", minutes: 60 };
}

export function ExamWorkspace() {
  const [tab, setTab] = useState<Tab>("Today");
  const [minutes, setMinutes] = useState<15 | 30 | 60>(60);
  const [exam, setExam] = useState<Exam | null>(null);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, AnswerDraft>>({});
  const [ledger, setLedger] = useState<{ concepts: { id: string; title: string; state: string; nextReviewAt: number | null }[]; exam?: { completedExams: number; concepts: { conceptSlug: string; title: string; state: string; latestBucket: string | null; nextReviewAt: string | null; latestEvidence: string | null; independentPasses: number | null; lapseCount: number | null }[]; reteachQueue: { id: string; conceptSlug: string; title: string; action: string }[] } } | null>(null);
  const [candidates, setCandidates] = useState<{ id: string; slug: string; title: string; evidenceQuote: string; status: string }[]>([]);
  const [candidateEdits, setCandidateEdits] = useState<Record<string, { slug: string; title: string; mergeInto: string }>>({});
  const [online, setOnline] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [remaining, setRemaining] = useState<number | null>(null);
  const [dueCount, setDueCount] = useState(0);
  const [timingSummary, setTimingSummary] = useState<{ format: string; difficulty: number; sampleCount: number; medians: { shownToFirstInputSeconds: number | null; shownToApproachSeconds: number | null; firstInputToSubmitSeconds: number | null; shownToSubmitSeconds: number | null; hintCount: number | null } }[]>([]);
  const [activeDesignPhase, setActiveDesignPhase] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [examReport, setExamReport] = useState<ExamReport | null>(null);
  const [readiness, setReadiness] = useState<ReadinessReport | null>(null);
  const [readinessStatus, setReadinessStatus] = useState<"loading" | "unavailable" | "ready">("loading");
  const answerRef = useRef<HTMLTextAreaElement>(null);
  const shortcutRef = useRef<((event: KeyboardEvent) => void) | null>(null);
  const shownItemsRef = useRef(new Set<string>());
  const currentItem = exam?.items[index];
  const currentAnswer = currentItem ? answers[currentItem.itemId] : undefined;

  const saveDraft = useCallback((patch: Partial<{ examId: string | null; index: number; answers: typeof answers; tab: Tab; minutes: number }>) => {
    try {
      const current = localDraft();
      localStorage.setItem(DRAFT_KEY, JSON.stringify({ ...current, examId: exam?.id ?? current.examId, index, answers, tab, minutes, ...patch }));
    } catch { /* UI remains usable; server remains authoritative when connected */ }
  }, [answers, exam, index, minutes, tab]);

  const recordTiming = useCallback(async (eventType: string, itemId: string | null, metadata: TimingEntry["metadata"] = {}, sessionId = exam?.id) => {
    if (!sessionId) return;
    const eventId = id();
    const entry: TimingEntry = { id: eventId, eventId, requestId: id(), examId: sessionId, itemId, eventType, eventAt: new Date().toISOString(), metadata };
    try {
      await queueTiming(entry);
      if (online) {
        await api(`/exams/${sessionId}/timing`, { method: "POST", body: JSON.stringify({
          eventId, requestId: entry.requestId, itemId, eventType, eventAt: entry.eventAt, metadata,
        }) });
        await removeTiming(entry.id);
      }
    } catch {
      setOnline(false);
      setMessage("Timing was kept in the local outbox and will sync when the server is reachable.");
    }
  }, [exam?.id, online]);

  const refreshLedger = useCallback(async () => {
    const [progress, proposed, reviews, timing] = await Promise.all([
      api("/learning"), api("/concepts/candidates"), api("/reviews/today"), api("/exams/timing"),
    ]);
    setLedger(progress);
    setCandidates(proposed.candidates ?? []);
    setDueCount(reviews.due?.length ?? 0);
    setTimingSummary(timing.mediansByTypeDifficulty ?? []);
    try {
      setReadiness(await api("/readiness") as ReadinessReport);
      setReadinessStatus("ready");
    } catch {
      setReadiness(null);
      setReadinessStatus("unavailable");
    }
  }, []);

  const hydrateCachedExam = useCallback(() => {
    try {
      const cached = JSON.parse(localStorage.getItem(CACHE_KEY) ?? "null") as Exam | null;
      if (cached) setExam(cached);
      const draft = localDraft();
      setExam((existing) => existing?.id === draft.examId ? existing : cached?.id === draft.examId ? cached : existing);
      setTab(draft.tab);
      setMinutes(draft.minutes as 15 | 30 | 60);
      setIndex(draft.index);
      setAnswers(draft.answers);
    } catch { /* fall back to the server */ }
    setHydrated(true);
  }, []);

  const syncOutbox = useCallback(async () => {
    try {
      const pending = await readOutbox();
      for (const entry of pending) {
        const response = await api(`/exams/${entry.examId}/attempts`, { method: "POST", body: JSON.stringify({
          requestId: entry.requestId, itemId: entry.itemId, answer: entry.answer, confidence: entry.confidence,
          selfLabel: entry.selfLabel, hintsUsed: entry.hintsUsed, cueLevel: 0,
        }) });
        setAnswers((current) => ({ ...current, [entry.itemId]: { ...current[entry.itemId], attemptId: response.attemptId } }));
        await removeOutbox(entry.id);
      }
      const pendingTiming = await readTiming();
      for (const entry of pendingTiming) {
        await api(`/exams/${entry.examId}/timing`, { method: "POST", body: JSON.stringify({
          eventId: entry.eventId, requestId: entry.requestId, itemId: entry.itemId, eventType: entry.eventType,
          eventAt: entry.eventAt, metadata: entry.metadata,
        }) });
        await removeTiming(entry.id);
      }
      if (pending.length || pendingTiming.length) setMessage(`${pending.length} offline answer${pending.length === 1 ? "" : "s"} and ${pendingTiming.length} timing event${pendingTiming.length === 1 ? "" : "s"} synced.`);
    } catch { setOnline(false); }
  }, []);

  useEffect(() => {
    const hydration = window.requestAnimationFrame(hydrateCachedExam);
    const saved = localDraft();
    if (saved.examId) void api(`/exams/${saved.examId}`).then((value) => {
      const next = value as Exam;
      setExam(next);
      localStorage.setItem(CACHE_KEY, JSON.stringify(next));
    }).catch(() => {});
    const check = async () => {
      try {
        const health = await api("/health");
        setOnline(Boolean(health.ok));
        await refreshLedger();
        await syncOutbox();
      } catch { setOnline(false); }
    };
    void check();
    const onOnline = () => { void check(); };
    window.addEventListener("online", onOnline);
    return () => {
      window.cancelAnimationFrame(hydration);
      window.removeEventListener("online", onOnline);
    };
  }, [hydrateCachedExam, refreshLedger, syncOutbox]);

  useEffect(() => {
    if (hydrated) saveDraft({});
  }, [hydrated, saveDraft]);

  useEffect(() => {
    if (!exam?.deadline) return;
    const tick = () => setRemaining(Math.max(0, Math.ceil((Date.parse(exam.deadline!) - Date.now()) / 1000)));
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [exam?.deadline]);

  useEffect(() => {
    if (!exam?.startedAt || tab !== "Exam" || !currentItem || shownItemsRef.current.has(currentItem.itemId)) return;
    shownItemsRef.current.add(currentItem.itemId);
    void recordTiming("item_shown", currentItem.itemId);
  }, [currentItem, exam?.startedAt, recordTiming, tab]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => shortcutRef.current?.(event);
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (!exam?.startedAt || tab !== "Exam" || !currentItem) return;
    const frame = window.requestAnimationFrame(() => answerRef.current?.focus({ preventScroll: true }));
    return () => window.cancelAnimationFrame(frame);
  }, [currentItem, exam?.startedAt, index, tab]);

  useEffect(() => {
    if (!hydrated || tab !== "Progress") return;
    let cancelled = false;
    void (async () => {
      try {
        let examId = exam?.id ?? null;
        if (!examId) {
          const listed = await api("/exams") as { sessions?: { id: string }[] };
          examId = listed.sessions?.[0]?.id ?? null;
        }
        if (!examId) {
          if (!cancelled) setExamReport(null);
          return;
        }
        const next = await api(`/exams/${examId}/report`) as ExamReport;
        if (!cancelled) setExamReport(next);
      } catch { /* Progress still shows the ledger when the report cannot load. */ }
    })();
    return () => { cancelled = true; };
  }, [exam?.id, hydrated, tab]);

  async function createSession(budget = minutes) {
    setBusy(true); setMessage("");
    try {
      const created = await api("/exams", { method: "POST", body: JSON.stringify({ budgetMinutes: budget, requestId: id() }) });
      const next = await api(`/exams/${created.examId}`) as Exam;
      void recordTiming("section_completed", null, { section: tab }, next.id);
      void recordTiming("section_started", null, { section: "Exam" }, next.id);
      setExam(next); setIndex(0); setAnswers({}); setTab("Exam"); setActiveDesignPhase(null);
      localStorage.setItem(CACHE_KEY, JSON.stringify(next));
      saveDraft({ examId: next.id, index: 0, answers: {}, tab: "Exam", minutes: budget });
      setMessage(next.items.length ? `Your ${budget}-minute session is ready.` : "No quality-approved questions are available yet. Ask an agent to propose grounded questions, then review their quality before the next exam.");
    } catch (error) { setMessage(error instanceof Error ? `${error.message} Cached study content remains available.` : "Local server unavailable. You can continue a cached exam."); }
    finally { setBusy(false); }
  }

  async function startExam() {
    if (!exam) return;
    setBusy(true);
    try {
      const next = await api(`/exams/${exam.id}/start`, { method: "POST", body: "{}" }) as Exam;
      setExam(next); setTab("Exam"); localStorage.setItem(CACHE_KEY, JSON.stringify(next));
      setMessage("Session started. Your answer and confidence are saved before feedback is available.");
    } catch { setMessage("Server unavailable. Continue from this cached question; submissions will queue for sync."); setTab("Exam"); }
    finally { setBusy(false); }
  }

  function editAnswer(text: string) {
    if (!currentItem) return;
    const firstInputAt = currentAnswer?.firstInputAt ?? (text.trim() ? new Date().toISOString() : undefined);
    setAnswers((current) => ({ ...current, [currentItem.itemId]: { ...current[currentItem.itemId], text, firstInputAt } }));
    if (firstInputAt && !currentAnswer?.firstInputAt) void recordTiming("first_input", currentItem.itemId);
  }
  function chooseConfidence(confidence: number | null) {
    if (!currentItem) return;
    setAnswers((current) => ({ ...current, [currentItem.itemId]: { ...current[currentItem.itemId], confidence } }));
    if (confidence !== null) void recordTiming("confidence_selected", currentItem.itemId, { confidence });
  }
  function logHint() {
    if (!currentItem) return;
    const hintCount = currentAnswer?.hintsUsed ?? 0;
    if (hintCount >= 4) { setMessage("This session supports up to four self-reported hint uses per item."); return; }
    const nextCount = hintCount + 1;
    setAnswers((current) => ({ ...current, [currentItem.itemId]: { ...current[currentItem.itemId], hintsUsed: nextCount } }));
    void recordTiming("hint_used", currentItem.itemId, { hintCount: nextCount });
    setMessage(`Hint use ${nextCount} recorded. This is a self-report; no hint content is revealed.`);
  }
  function markApproach() {
    if (!currentItem || currentAnswer?.approachStatedAt) return;
    const approachStatedAt = new Date().toISOString();
    setAnswers((current) => ({ ...current, [currentItem.itemId]: { ...current[currentItem.itemId], approachStatedAt } }));
    void recordTiming("approach_stated", currentItem.itemId);
    if (["coding", "debugging"].includes(currentItem.question.format)) void recordTiming("coding_milestone", currentItem.itemId, { milestone: "approach" });
  }
  function markCodingMilestone(milestone: string) {
    if (!currentItem || currentAnswer?.codingMilestones?.includes(milestone)) return;
    const codingMilestones = [...(currentAnswer?.codingMilestones ?? []), milestone];
    setAnswers((current) => ({ ...current, [currentItem.itemId]: { ...current[currentItem.itemId], codingMilestones } }));
    if (milestone === "approach") {
      markApproach();
      void recordTiming("coding_milestone", currentItem.itemId, { milestone });
    } else void recordTiming("coding_milestone", currentItem.itemId, { milestone });
  }
  function toggleDesignPhase(phase: string) {
    if (!currentItem) return;
    if (activeDesignPhase === phase) {
      void recordTiming("system_design_phase", currentItem.itemId, { phase, action: "completed" });
      setActiveDesignPhase(null);
    } else {
      if (activeDesignPhase) void recordTiming("system_design_phase", currentItem.itemId, { phase: activeDesignPhase, action: "completed" });
      setActiveDesignPhase(phase);
      void recordTiming("system_design_phase", currentItem.itemId, { phase, action: "started" });
    }
  }
  function navigateTo(nextIndex: number) {
    const next = Math.max(0, Math.min(nextIndex, exam?.items.length ?? 0));
    if (activeDesignPhase && currentItem) {
      void recordTiming("system_design_phase", currentItem.itemId, { phase: activeDesignPhase, action: "completed" });
      setActiveDesignPhase(null);
    }
    setIndex(next);
    saveDraft({ index: next });
  }
  shortcutRef.current = (event: KeyboardEvent) => {
    const action = getExamShortcutAction({ key: event.key, ctrlKey: event.ctrlKey, metaKey: event.metaKey, altKey: event.altKey, isComposing: event.isComposing });
    if (!action || tab !== "Exam" || !exam?.startedAt) return;
    event.preventDefault();
    if (action.type === "submit") void submitCurrent(false);
    else if (action.type === "previous") navigateTo(index - 1);
    else if (action.type === "next") navigateTo(index + 1);
    else if (action.type === "confidence") chooseConfidence(action.value);
    else if (action.type === "hint") logHint();
    else if (action.type === "approach") markApproach();
  };

  async function submitCurrent(blank = false) {
    if (!exam || !currentItem) return;
    const answer = blank ? "" : currentAnswer?.text ?? "";
    const confidence = blank ? null : currentAnswer?.confidence ?? null;
    if (!blank && !answer.trim()) { setMessage("Write an answer or choose “I don't know.”"); return; }
    if (!blank && confidence === null) { setMessage("Rate your confidence before submitting."); return; }
    setBusy(true); setMessage("");
    if (activeDesignPhase) {
      await recordTiming("system_design_phase", currentItem.itemId, { phase: activeDesignPhase, action: "completed" });
      setActiveDesignPhase(null);
    }
    await recordTiming("submitted", currentItem.itemId);
    const outboxId = id();
    const entry: OutboxEntry = { id: outboxId, examId: exam.id, itemId: currentItem.itemId, answer, confidence,
      hintsUsed: currentAnswer?.hintsUsed ?? 0, selfLabel: null, requestId: id(), queuedAt: new Date().toISOString() };
    try {
      await queueSubmission(entry);
      if (online) {
        const response = await api(`/exams/${exam.id}/attempts`, { method: "POST", body: JSON.stringify({
          requestId: entry.requestId, itemId: entry.itemId, answer: entry.answer, confidence: entry.confidence,
          selfLabel: entry.selfLabel, hintsUsed: entry.hintsUsed, cueLevel: 0,
        }) });
        setAnswers((current) => ({ ...current, [entry.itemId]: { ...current[entry.itemId], text: answer, confidence, attemptId: response.attemptId } }));
        await removeOutbox(outboxId);
      } else setMessage("Saved on this device. It will sync when the local server is reachable.");
    } catch {
      setMessage("Saved in the offline outbox. It will sync when the connection returns.");
    }
    const nextIndex = Math.min(index + 1, exam.items.length);
    setIndex(nextIndex);
    saveDraft({ index: nextIndex });
    setBusy(false);
  }

  async function resolveCandidate(candidateId: string, action: "approve" | "rename" | "merge" | "reject", slug?: string, title?: string, into?: string) {
    setBusy(true);
    try {
      await api(`/concepts/candidates/${candidateId}`, { method: "POST", body: JSON.stringify(action === "approve" || action === "rename"
        ? { action, slug, title }
        : action === "merge" ? { action, into } : { action, reason: "Rejected during concept review." }) });
      await refreshLedger(); setMessage(`Concept proposal ${action}d.`);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not update this concept."); }
    finally { setBusy(false); }
  }

  function selectTab(next: Tab) {
    if (next === tab) return;
    if (activeDesignPhase && currentItem) {
      void recordTiming("system_design_phase", currentItem.itemId, { phase: activeDesignPhase, action: "completed" });
      setActiveDesignPhase(null);
    }
    void recordTiming("section_completed", null, { section: tab });
    void recordTiming("section_started", null, { section: next });
    setTab(next);
    saveDraft({ tab: next });
  }
  const formatTime = (seconds: number) => `${Math.floor(seconds / 60).toString().padStart(2, "0")}:${(seconds % 60).toString().padStart(2, "0")}`;
  const formatMedian = (seconds: number | null) => seconds === null ? "—" : `${Math.round(seconds)}s`;

  return <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-10">
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div><p className="font-mono text-xs tracking-[0.18em] text-violet-300 uppercase">Practice, not pressure</p><h1 className="mt-2 text-3xl font-semibold tracking-tight">Your learning exam</h1><p className="mt-2 max-w-xl text-sm text-zinc-400">Closed-book recall, evidence-backed feedback, and review timing based on demonstrated learning.</p></div>
      <p className="flex items-center gap-2 text-sm text-zinc-400" role="status"><span className={`size-2 rounded-full ${online ? "bg-emerald-400" : "bg-amber-300"}`} />{online ? "Local server connected" : "Device cache · waiting for server"}</p>
    </div>
    <nav aria-label="Learning sections" className="mt-6 grid grid-cols-4 gap-2 rounded-xl border border-white/10 bg-white/[0.03] p-1">
      {tabs.map((name) => <button key={name} type="button" aria-current={tab === name ? "page" : undefined} onClick={() => selectTab(name)} className={`min-h-11 rounded-lg px-2 text-sm font-medium ${tab === name ? "bg-violet-500/20 text-violet-100" : "text-zinc-400 hover:bg-white/5 hover:text-white"}`}>{name}</button>)}
    </nav>
    {message && <p role="status" className="mt-4 rounded-xl border border-violet-400/20 bg-violet-400/10 px-4 py-3 text-sm text-violet-100">{message}</p>}

    {tab === "Today" && <section className="mt-5 grid gap-4 sm:grid-cols-[1.3fr_0.7fr]">
      <article className="rounded-2xl border border-white/10 bg-zinc-900/70 p-5 sm:p-7"><p className="text-sm text-zinc-400">Today&apos;s focus</p><h2 className="mt-2 text-2xl font-semibold">A fresh retrieval session</h2><p className="mt-2 text-sm leading-6 text-zinc-300">Yesterday’s learning, due reviews, shaky concepts and application questions—interleaved with no catch-up debt.</p><div className="mt-5 flex flex-wrap items-center gap-3"><label className="text-sm text-zinc-300" htmlFor="exam-length">Time</label><select id="exam-length" value={minutes} onChange={(event) => setMinutes(Number(event.target.value) as 15 | 30 | 60)} className="min-h-11 rounded-lg border border-white/15 bg-zinc-950 px-3 text-sm text-white"><option value={15}>15 min · quick review</option><option value={30}>30 min · focused</option><option value={60}>60 min · full exam</option></select><button type="button" disabled={busy} onClick={() => void createSession(minutes)} className="min-h-11 rounded-lg bg-violet-500 px-5 font-semibold text-white hover:bg-violet-400 disabled:opacity-50">{exam?.status === "in_progress" ? "Resume exam" : "Prepare today's exam"}</button></div>
      </article>
      <article className="rounded-2xl border border-white/10 bg-zinc-900/50 p-5"><h2 className="font-semibold">In the queue</h2><dl className="mt-3 space-y-3 text-sm"><div className="flex justify-between gap-2"><dt className="text-zinc-400">Reviews due</dt><dd>{dueCount}</dd></div><div className="flex justify-between gap-2"><dt className="text-zinc-400">Reteach items</dt><dd>{ledger?.exam?.reteachQueue.length ?? 0}</dd></div><div className="flex justify-between gap-2"><dt className="text-zinc-400">Approved questions</dt><dd>{exam?.items.length ?? "—"}</dd></div></dl><p className="mt-4 text-xs leading-5 text-zinc-500">No streak, points or penalty for a missed day.</p></article>
    </section>}

    {tab === "Learn" && <section className="mt-5 space-y-4">
      <article className="rounded-2xl border border-white/10 bg-zinc-900/60 p-5"><h2 className="text-xl font-semibold">Concept proposals</h2><p className="mt-1 text-sm text-zinc-400">Review each proposed concept against its exact source quote. Approving adds it to the ledger; it does not mark it as learned.</p>
      {candidates.filter((candidate) => candidate.status === "pending").length === 0 ? <p className="mt-4 rounded-lg bg-white/[0.03] p-4 text-sm text-zinc-400">No pending extraction proposals. An agent can submit candidates from one of your saved notes.</p> : <ul className="mt-4 space-y-3">{candidates.filter((candidate) => candidate.status === "pending").map((candidate) => {
        const edit = candidateEdits[candidate.id] ?? { slug: candidate.slug, title: candidate.title, mergeInto: "" };
        const update = (field: keyof typeof edit, value: string) => setCandidateEdits((current) => ({ ...current, [candidate.id]: { ...edit, [field]: value } }));
        return <li key={candidate.id} className="rounded-xl border border-white/10 p-4"><p className="font-medium">Proposed: {candidate.title} <span className="font-mono text-xs text-zinc-500">{candidate.slug}</span></p><blockquote className="mt-2 border-l-2 border-violet-400/50 pl-3 text-sm text-zinc-300">“{candidate.evidenceQuote}”</blockquote><div className="mt-3 grid gap-2 sm:grid-cols-2"><label className="text-xs text-zinc-400">Concept title<input value={edit.title} onChange={(event) => update("title", event.target.value)} className="mt-1 min-h-11 w-full rounded-lg border border-white/10 bg-zinc-950 px-3 text-sm text-white" /></label><label className="text-xs text-zinc-400">Concept slug<input value={edit.slug} onChange={(event) => update("slug", event.target.value)} className="mt-1 min-h-11 w-full rounded-lg border border-white/10 bg-zinc-950 px-3 text-sm text-white" /></label></div><div className="mt-3 flex flex-wrap gap-2"><button type="button" onClick={() => void resolveCandidate(candidate.id, "approve", edit.slug, edit.title)} className="min-h-11 rounded-lg bg-violet-500/20 px-4 text-sm text-violet-100">Approve</button><button type="button" onClick={() => void resolveCandidate(candidate.id, "rename", edit.slug, edit.title)} className="min-h-11 rounded-lg border border-white/10 px-4 text-sm text-zinc-300">Rename + approve</button><input aria-label="Merge into concept slug" placeholder="merge into existing slug" value={edit.mergeInto} onChange={(event) => update("mergeInto", event.target.value)} className="min-h-11 min-w-0 flex-1 rounded-lg border border-white/10 bg-zinc-950 px-3 text-sm text-white" /><button type="button" disabled={!edit.mergeInto} onClick={() => void resolveCandidate(candidate.id, "merge", undefined, undefined, edit.mergeInto)} className="min-h-11 rounded-lg border border-white/10 px-4 text-sm text-zinc-300 disabled:opacity-40">Merge</button><button type="button" onClick={() => void resolveCandidate(candidate.id, "reject")} className="min-h-11 rounded-lg border border-white/10 px-4 text-sm text-zinc-300">Reject</button></div></li>;
      })}</ul>}</article>
      <p className="text-xs text-zinc-500">Notes remain in the daily notepad on the home page. Concept approval preserves the source link and never awards mastery.</p>
    </section>}

    {tab === "Exam" && <section className="mt-5 w-full rounded-2xl border border-white/10 bg-zinc-900/70 p-4 sm:p-8 xl:p-10">
      {!exam ? <><h2 className="text-xl font-semibold">No cached exam yet</h2><p className="mt-2 text-sm text-zinc-400">Connect once to prepare and cache a student-safe exam. Cached questions can then open in under ten seconds without the backend.</p><button type="button" onClick={() => void createSession(minutes)} className="mt-5 min-h-11 rounded-lg bg-violet-500 px-5 font-semibold">Prepare exam</button></> : exam.items.length === 0 ? <><h2 className="text-xl font-semibold">Question bank needs review</h2><p className="mt-2 text-sm text-zinc-400">There are no approved questions in this session. Proposed items stay hidden until reviewed.</p></> : !exam.startedAt ? <><p className="font-mono text-xs tracking-widest text-violet-300 uppercase">{exam.budgetSeconds / 60} minute session · senior interview bar</p><h2 className="mt-2 text-2xl font-semibold">Ready when you are</h2><p className="mt-2 max-w-3xl text-sm leading-6 text-zinc-400">Prioritize clear reasoning, Medium/Hard fluency, decisive system design, and concise leadership and scope examples. Questions and source material stay closed until you submit your answer and confidence.</p><button type="button" disabled={busy} onClick={() => void startExam()} className="mt-5 min-h-11 rounded-lg bg-violet-500 px-5 font-semibold">Start exam</button></> : currentItem ? <>
        <div className="flex flex-wrap items-center justify-between gap-3"><p className="font-mono text-xs text-violet-300">QUESTION {index + 1} / {exam.items.length}</p><p aria-label="Time remaining" className="rounded-lg border border-white/10 px-3 py-2 font-mono text-sm tabular-nums">{!exam?.deadline || remaining === null ? "--:--" : formatTime(remaining)}</p></div>
        <div className="mt-5 flex flex-wrap items-center gap-2 text-xs text-zinc-300"><span className="rounded-full border border-white/10 px-3 py-1">{currentItem.question.format.replaceAll("_", " ")}</span><span className="rounded-full border border-white/10 px-3 py-1">Difficulty {currentItem.question.difficulty}/5 · {currentItem.question.difficulty <= 2 ? "Foundational" : currentItem.question.difficulty === 3 ? "Medium" : currentItem.question.difficulty === 4 ? "Hard" : "Senior stretch"}</span>{currentItem.concepts.map((concept) => <span key={concept.conceptSlug} className="rounded-full bg-violet-400/10 px-3 py-1 text-violet-200">{concept.title}</span>)}</div>
        <h2 className="mt-5 break-words text-xl leading-8 font-semibold sm:text-2xl">{currentItem.question.prompt}</h2>
        <div className="mt-5 flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-black/10 p-3 text-xs text-zinc-400" aria-label="Keyboard shortcuts"><span className="mr-1 font-medium text-zinc-300">Keyboard</span><span><kbd className="rounded border border-white/15 px-1.5 py-0.5">⌘/Ctrl ↵</kbd> submit</span><span><kbd className="rounded border border-white/15 px-1.5 py-0.5">⌘/Ctrl ⌥ ←/→</kbd> prev/next</span><span><kbd className="rounded border border-white/15 px-1.5 py-0.5">⌘/Ctrl ⌥ 1–4</kbd> confidence</span><span><kbd className="rounded border border-white/15 px-1.5 py-0.5">⌘/Ctrl ⌥ H</kbd> log hint</span><span><kbd className="rounded border border-white/15 px-1.5 py-0.5">⌘/Ctrl ⌥ A</kbd> approach stated</span></div>
        <div className="mt-5 flex flex-wrap gap-2"><button type="button" onClick={logHint} className="min-h-11 rounded-lg border border-white/10 px-4 text-sm text-zinc-300">Log hint used · {currentAnswer?.hintsUsed ?? 0}</button><button type="button" disabled={Boolean(currentAnswer?.approachStatedAt)} onClick={markApproach} aria-keyshortcuts="Control+Alt+A Meta+Alt+A" className="min-h-11 rounded-lg border border-white/10 px-4 text-sm text-zinc-300 disabled:opacity-60">{currentAnswer?.approachStatedAt ? "Approach stated" : "Mark approach stated"}</button></div>
        {(["coding", "debugging"].includes(currentItem.question.format)) && <fieldset className="mt-5 rounded-xl border border-white/10 p-4"><legend className="px-2 text-sm font-medium text-zinc-300">Coding milestones</legend><div className="flex flex-wrap gap-2">{[["approach","Approach"],["first_code","First code"],["tests_passed","Tests passed"],["self_check","Self-check"],["complexity_stated","Complexity stated"]].map(([milestone,label]) => <button key={milestone} type="button" aria-pressed={currentAnswer?.codingMilestones?.includes(milestone) ?? false} onClick={() => markCodingMilestone(milestone)} className="min-h-11 rounded-lg border border-white/10 px-3 text-sm text-zinc-300 aria-pressed:border-violet-300 aria-pressed:bg-violet-500/20">{label}</button>)}</div></fieldset>}
        {currentItem.question.format === "system_design" && <fieldset className="mt-5 rounded-xl border border-white/10 p-4"><legend className="px-2 text-sm font-medium text-zinc-300">System-design phases · click to start/complete</legend><div className="flex flex-wrap gap-2">{[["requirements","Requirements"],["api","API"],["data_model","Data model"],["high_level","High-level design"],["deep_dive","Deep dive"],["tradeoffs","Trade-offs"],["bottlenecks","Bottlenecks"],["observability","Observability"],["rollout","Rollout"]].map(([phase,label]) => <button key={phase} type="button" aria-pressed={activeDesignPhase === phase} onClick={() => toggleDesignPhase(phase)} className="min-h-11 rounded-lg border border-white/10 px-3 text-sm text-zinc-300 aria-pressed:border-violet-300 aria-pressed:bg-violet-500/20">{activeDesignPhase === phase ? `Complete ${label}` : label}</button>)}</div></fieldset>}
        <label className="mt-6 block text-sm font-medium text-zinc-300" htmlFor="answer">Your answer · saved as you type</label><textarea ref={answerRef} id="answer" value={currentAnswer?.text ?? ""} onChange={(event) => editAnswer(event.target.value)} placeholder="Explain your reasoning in your own words…" className="mt-2 min-h-56 w-full resize-y rounded-xl border border-white/15 bg-zinc-950 p-4 text-base leading-7 text-white placeholder:text-zinc-600 focus:border-violet-300 focus:outline-none focus:ring-2 focus:ring-violet-400/30 xl:min-h-[28rem]" />
        <fieldset className="mt-5"><legend className="text-sm font-medium text-zinc-300">How confident are you? Choose before feedback. Shortcut: ⌘/Ctrl + ⌥ + 1–4.</legend><div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">{[[25,"Guessing"],[50,"Unsure"],[75,"Fairly sure"],[95,"Certain"]].map(([value,label],choiceIndex) => <button key={value} type="button" aria-pressed={currentAnswer?.confidence === value} aria-keyshortcuts={`Control+Alt+${choiceIndex + 1} Meta+Alt+${choiceIndex + 1}`} onClick={() => chooseConfidence(Number(value))} className={`min-h-12 rounded-lg border px-2 text-sm ${currentAnswer?.confidence === value ? "border-violet-300 bg-violet-500/20 text-violet-100" : "border-white/10 text-zinc-300"}`}><span className="block font-semibold">{value}%</span><span className="text-xs">{label}</span></button>)}</div></fieldset>
        <div className="mt-6 flex flex-col gap-3 border-t border-white/10 pt-5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between"><div className="flex flex-wrap gap-2"><button type="button" disabled={index === 0} onClick={() => navigateTo(index - 1)} aria-keyshortcuts="Control+Alt+ArrowLeft Meta+Alt+ArrowLeft" className="min-h-11 rounded-lg border border-white/10 px-4 text-sm text-zinc-300 disabled:opacity-40">Previous</button><button type="button" onClick={() => navigateTo(index + 1)} aria-keyshortcuts="Control+Alt+ArrowRight Meta+Alt+ArrowRight" className="min-h-11 rounded-lg border border-white/10 px-4 text-sm text-zinc-300">Next · keep draft</button></div><div className="flex flex-wrap gap-2"><button type="button" disabled={busy} onClick={() => void submitCurrent(true)} className="min-h-11 rounded-lg border border-white/10 px-4 text-sm text-zinc-300">I don&apos;t know</button><button type="button" disabled={busy} onClick={() => void submitCurrent(false)} aria-keyshortcuts="Control+Enter Meta+Enter" className="min-h-11 rounded-lg bg-violet-500 px-5 font-semibold text-white disabled:opacity-50">Submit answer <span className="ml-1 text-xs text-violet-100">⌘/Ctrl ↵</span></button></div></div>
      </> : <><p className="font-mono text-xs tracking-widest text-emerald-300 uppercase">Answers saved</p><h2 className="mt-2 text-2xl font-semibold">You reached the end</h2><p className="mt-2 text-sm text-zinc-400">Drafts remain on this device; only submitted answers are in the grading queue. No answers are graded until an authorized grader submits evidence against the hidden rubric.</p><div className="mt-5 flex flex-wrap gap-3"><button type="button" onClick={() => navigateTo(Math.max(0, exam.items.length - 1))} className="min-h-11 rounded-lg border border-white/10 px-4 text-sm">Back to last question</button><button type="button" onClick={() => selectTab("Progress")} className="min-h-11 rounded-lg bg-violet-500 px-5 font-semibold">View progress</button></div></>}
    </section>}

    {tab === "Progress" && <section className="mt-5 min-w-0 space-y-4">
      <ReadinessPanel report={readiness} status={readinessStatus} />
      <article className="rounded-2xl border border-white/10 bg-zinc-900/60 p-5" aria-label="Exam report">
        <h2 className="text-xl font-semibold">Exam report</h2>
        {examReport ? <>
          <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label="Bucket counts">
            {([["knows", "Knows"], ["doesnt_know", "Doesn't know"], ["forgot", "Forgot"], ["doesnt_understand", "Doesn't understand"]] as const).map(([key, label]) => <div key={key} className="rounded-xl border border-white/10 p-3"><dt className="text-xs text-zinc-400">{label}</dt><dd className="mt-1 text-2xl font-semibold">{examReport.counts[key]}</dd></div>)}
          </dl>
          <h3 className="mt-5 text-sm font-medium text-zinc-300">Next actions</h3>
          <ol className="mt-2 list-decimal space-y-2 pl-5 text-sm text-zinc-200">{examReport.nextActions.slice(0, 3).map((action, actionIndex) => <li key={`${actionIndex}-${action}`}>{action}</li>)}</ol>
          <h3 className="mt-5 text-sm font-medium text-zinc-300">Evidence</h3>
          {examReport.judgments.some((judgment) => !judgment.isSuperseded) ? <ul className="mt-2 space-y-3">{examReport.judgments.filter((judgment) => !judgment.isSuperseded).map((judgment) => <li key={judgment.id} className="rounded-xl border border-white/10 p-3"><p className="font-medium">{judgment.title} <span className="text-xs text-zinc-400">{judgment.bucket.replaceAll("_", " ")}</span></p><ul className="mt-2 space-y-1 text-sm text-zinc-300">{judgment.evidence.map((item, evidenceIndex) => <li key={`${judgment.id}-${evidenceIndex}`}>{item.finding}: {item.evidenceQuote ?? item.expectedDetail}. {item.explanation}</li>)}</ul></li>)}</ul> : <p className="mt-2 text-sm text-zinc-400">No current judgment evidence for this exam.</p>}
        </> : <p className="mt-3 text-sm text-zinc-400">No exam report yet. Prepare a session, then open Progress while the local server is connected.</p>}
      </article>
      <article className="rounded-2xl border border-white/10 bg-zinc-900/60 p-5"><div className="flex flex-wrap items-baseline justify-between gap-2"><h2 className="text-xl font-semibold">Concept ledger</h2><span className="text-sm text-zinc-400">{ledger?.exam?.completedExams ?? 0} completed exams</span></div><p className="mt-1 text-sm text-zinc-400">Unassessed concepts remain explicit; notes alone do not grant mastery.</p><div className="mt-4 grid gap-3 sm:grid-cols-2">{(ledger?.exam?.concepts ?? []).map((concept) => <article key={concept.conceptSlug} className="rounded-xl border border-white/10 p-4"><div className="flex items-start justify-between gap-3"><h3 className="font-medium">{concept.title}</h3><span className="rounded-full bg-white/5 px-2 py-1 text-xs text-zinc-300">{concept.latestBucket ?? "unassessed"}</span></div><p className="mt-2 text-xs text-zinc-400">Ledger: {concept.state} · independent passes: {concept.independentPasses ?? 0} · lapses: {concept.lapseCount ?? 0}</p>{concept.latestEvidence && <p className="mt-2 text-sm text-zinc-300">{concept.latestEvidence}</p>}{concept.nextReviewAt && <p className="mt-2 text-xs text-violet-200">Next review {new Date(concept.nextReviewAt).toLocaleDateString()}</p>}</article>)}</div></article>
      <article className="rounded-2xl border border-white/10 bg-zinc-900/60 p-5"><h2 className="text-xl font-semibold">Timing patterns · descriptive only</h2><p className="mt-1 text-sm text-zinc-400">Raw timestamps, milestones, hints, confidence and verdicts are stored for review. These medians are grouped by question type and difficulty. The readiness panel above is the separate estimate.</p>{timingSummary.length ? <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">{timingSummary.map((row) => <article key={`${row.format}-${row.difficulty}`} className="rounded-xl border border-white/10 p-4"><h3 className="font-medium">{row.format.replaceAll("_", " ")} · difficulty {row.difficulty}</h3><p className="mt-1 text-xs text-zinc-500">{row.sampleCount} shown</p><dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm"><dt className="text-zinc-400">Shown → first input</dt><dd>{formatMedian(row.medians.shownToFirstInputSeconds)}</dd><dt className="text-zinc-400">Shown → approach</dt><dd>{formatMedian(row.medians.shownToApproachSeconds)}</dd><dt className="text-zinc-400">First input → submit</dt><dd>{formatMedian(row.medians.firstInputToSubmitSeconds)}</dd><dt className="text-zinc-400">Hints used</dt><dd>{row.medians.hintCount === null ? "—" : row.medians.hintCount}</dd></dl></article>)}</div> : <p className="mt-4 rounded-lg bg-white/[0.03] p-4 text-sm text-zinc-400">No completed timing samples yet. Item timing begins when an exam question is shown.</p>}</article>
      <article className="rounded-2xl border border-amber-300/20 bg-amber-300/[0.05] p-5"><h2 className="text-lg font-semibold">Reteach queue</h2>{ledger?.exam?.reteachQueue.length ? <ul className="mt-3 space-y-3">{ledger.exam.reteachQueue.map((item) => <li key={item.id} className="rounded-lg bg-white/[0.03] p-3"><p className="font-medium">{item.title}</p><p className="mt-1 text-sm text-zinc-300">{item.action}</p></li>)}</ul> : <p className="mt-2 text-sm text-zinc-400">Nothing is waiting for reteaching.</p>}</article>
    </section>}
  </main>;
}
