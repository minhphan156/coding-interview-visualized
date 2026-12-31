"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { MarkdownView } from "@/components/markdown-view";
import {
  LAST_VISIT_STORAGE_KEY,
  getDailyNotepadServerSnapshot,
  getDailyNotepadSnapshot,
  publishDailyNotes,
  publishLastVisitAt,
  subscribeDailyNotepad,
  MAX_DAILY_NOTE_CHARS,
  mergeDailyNotes,
  readDailyNotes,
  syncDailyNotes,
  validateDailyNote,
  writeDailyNotes,
  type DailyNote,
} from "@/lib/daily-notes";
import {
  getProgressSyncServerSnapshot,
  getProgressSyncStatus,
  LOCAL_BACKEND_URL,
  subscribeProgressSync,
} from "@/lib/progress-store";

type NotesResponse = { notes: DailyNote[]; last_visit_at: string | null };
type VisitResponse = { previous_at: string | null; current_at: string };

const CLIENT_HEADERS = { "Content-Type": "application/json", "X-CIV-Client": "1" };

function parseNotes(value: unknown): NotesResponse {
  if (!value || typeof value !== "object" || !Array.isArray((value as { notes?: unknown }).notes)) {
    throw new Error("The notes response was invalid.");
  }
  const response = value as { notes: unknown[]; last_visit_at?: unknown };
  return {
    notes: response.notes.filter(validateDailyNote),
    last_visit_at: typeof response.last_visit_at === "string" ? response.last_visit_at : null,
  };
}

async function requestJson(path: string, init?: RequestInit) {
  const response = await fetch(`${LOCAL_BACKEND_URL}${path}`, {
    ...init,
    cache: "no-store",
    mode: "cors",
    credentials: "omit",
  });
  if (!response.ok) throw new Error(`Local backend returned ${response.status}`);
  return response.json() as Promise<unknown>;
}

function formatTimestamp(value: string | null) {
  if (!value) return "No previous visit recorded";
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(new Date(value));
}

export function DailyNotepad() {
  const connection = useSyncExternalStore(subscribeProgressSync, getProgressSyncStatus, getProgressSyncServerSnapshot);
  const snapshot = useSyncExternalStore(subscribeDailyNotepad, getDailyNotepadSnapshot, getDailyNotepadServerSnapshot);
  const [body, setBody] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const notesRef = useRef<DailyNote[]>([]);
  const previousVisitRef = useRef<string | null>(null);
  const visitStarted = useRef(false);
  const visitSynced = useRef(false);

  const commitNotes = useCallback((next: DailyNote[]) => {
    notesRef.current = next;
    try {
      writeDailyNotes(window.localStorage, next);
    } catch {
      setMessage("Browser storage is full. Keep a backup before leaving this page.");
    }
    publishDailyNotes(next);
  }, []);

  const syncNotes = useCallback(async () => {
    const remote = parseNotes(await requestJson("/api/notes"));
    commitNotes(mergeDailyNotes(readDailyNotes(window.localStorage), remote.notes));
    const merged = await syncDailyNotes(remote.notes, () => readDailyNotes(window.localStorage), async (note) =>
      requestJson("/api/notes", {
        method: "POST",
        headers: CLIENT_HEADERS,
        body: JSON.stringify(note),
      }),
    );
    commitNotes(merged);
    setMessage("");
  }, [commitNotes]);

  useEffect(() => {
    notesRef.current = snapshot.notes;
  }, [snapshot.notes]);

  useEffect(() => {
    if (!snapshot.ready) return;
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      if (!visitStarted.current) {
        visitStarted.current = true;
        previousVisitRef.current = getDailyNotepadSnapshot().lastVisitAt;
        const now = new Date().toISOString();
        try {
          window.localStorage.setItem(LAST_VISIT_STORAGE_KEY, JSON.stringify({ last_visit_at: now }));
        } catch {
          // The previous visit remains available in the in-memory snapshot.
        }
      }
      if (connection !== "connected") return;
      if (!visitSynced.current) {
        visitSynced.current = true;
        void requestJson("/api/notes/visit", {
          method: "POST",
          headers: CLIENT_HEADERS,
          body: JSON.stringify({ fallback_last_visit_at: previousVisitRef.current }),
        }).then((value) => {
          const visit = value as VisitResponse;
          if (!active || typeof visit.current_at !== "string") return;
          publishLastVisitAt(visit.previous_at);
          window.localStorage.setItem(LAST_VISIT_STORAGE_KEY, JSON.stringify({ last_visit_at: visit.current_at }));
        }).catch(() => {
          if (active) setMessage("Notes are saved in this browser. Visit time will sync when the local server returns.");
        });
      }
      void Promise.resolve().then(syncNotes).catch(() => {
        if (active) setMessage("Notes are saved in this browser. They will sync when the local server returns.");
      });
    });
    return () => { active = false; };
  }, [connection, snapshot.ready, syncNotes]);

  const notes = snapshot.notes;
  const activeNotes = notes.filter((note) => note.deleted_at === null);
  const notesThisWeek = activeNotes.filter((note) => Date.parse(note.created_at) >= snapshot.now - 7 * 24 * 60 * 60 * 1000).length;

  const save = async () => {
    if (!body.trim()) {
      setMessage("Write or paste a note before saving.");
      return;
    }
    if (body.length > MAX_DAILY_NOTE_CHARS) {
      setMessage("Notes must be 200,000 characters or fewer.");
      return;
    }
    const previous = editingId ? notesRef.current.find((note) => note.id === editingId) : undefined;
    const now = new Date(Math.max(Date.now(), previous ? Date.parse(previous.updated_at) + 1 : 0)).toISOString();
    const note: DailyNote = {
      id: previous?.id ?? crypto.randomUUID(),
      body_md: body,
      created_at: previous?.created_at ?? now,
      updated_at: now,
      deleted_at: null,
    };
    const next = mergeDailyNotes(notesRef.current, [note]);
    commitNotes(next);
    setBody("");
    setEditingId(null);
    setMessage("Saved in this browser.");
    window.requestAnimationFrame(() => document.getElementById("daily-note-editor")?.focus());
    if (connection === "connected") {
      setBusy(true);
      try {
        const saved = await requestJson(previous ? `/api/notes/${encodeURIComponent(note.id)}` : "/api/notes", {
          method: previous ? "PUT" : "POST",
          headers: CLIENT_HEADERS,
          body: JSON.stringify(note),
        });
        if (validateDailyNote(saved)) commitNotes(mergeDailyNotes(notesRef.current, [saved]));
        setMessage("Note saved.");
      } catch {
        setMessage("Saved in this browser. It will sync when the local server returns.");
      } finally {
        setBusy(false);
      }
    }
  };

  const edit = (note: DailyNote) => {
    setEditingId(note.id);
    setBody(note.body_md);
    setMessage("");
    document.getElementById("daily-note-editor")?.focus();
  };

  const remove = async (note: DailyNote) => {
    const timestamp = new Date(Math.max(Date.now(), Date.parse(note.updated_at) + 1)).toISOString();
    const tombstone = { ...note, updated_at: timestamp, deleted_at: timestamp };
    commitNotes(mergeDailyNotes(notesRef.current, [tombstone]));
    setMessage("Note deleted.");
    if (connection === "connected") {
      try {
        const response = await requestJson(`/api/notes/${encodeURIComponent(note.id)}`, {
          method: "DELETE",
          headers: { "X-CIV-Client": "1" },
        });
        if (validateDailyNote(response)) commitNotes(mergeDailyNotes(notesRef.current, [response]));
      } catch {
        setMessage("Deleted in this browser. The deletion will sync when the local server returns.");
      }
    }
  };

  return (
    <section aria-labelledby="daily-notepad-title" className="my-8 rounded-2xl border border-white/10 bg-zinc-900/60 p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-mono text-xs tracking-[0.18em] text-violet-300 uppercase">Learning log</p>
          <h2 id="daily-notepad-title" className="mt-1 text-xl font-semibold">Daily notes</h2>
          <p className="mt-1 text-sm text-zinc-400">Paste what you learned in Markdown. Notes stay on this browser offline and sync to your local server when it is available.</p>
        </div>
        <div className="rounded-lg border border-white/10 bg-black/15 px-3 py-2 text-sm text-zinc-300">
          <span className="font-medium text-zinc-100">Last visit:</span> {formatTimestamp(snapshot.lastVisitAt)}
        </div>
      </div>

      <div className="mt-5">
        <label htmlFor="daily-note-editor" className="mb-2 block text-sm font-medium text-zinc-200">
          {editingId ? "Edit note" : "Today's learning"}
        </label>
        <textarea
          id="daily-note-editor"
          value={body}
          onChange={(event) => setBody(event.currentTarget.value)}
          onKeyDown={(event) => {
            if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
              event.preventDefault();
              void save();
            }
          }}
          placeholder={"Paste or write your note in Markdown…\n\n## What I learned\n- ..."}
          maxLength={MAX_DAILY_NOTE_CHARS}
          className="min-h-56 w-full resize-y rounded-xl border border-white/15 bg-black/25 p-4 text-base leading-7 text-zinc-100 placeholder:text-zinc-500 focus:border-violet-400 focus:outline-none focus:ring-2 focus:ring-violet-400/30 sm:min-h-64 xl:min-h-80"
        />
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-zinc-500">{body.length.toLocaleString()} / 200,000 characters · <kbd className="rounded border border-white/15 px-1 py-0.5">⌘/Ctrl ↵</kbd> saves</span>
          <div className="flex flex-wrap gap-2">
            {editingId && <button type="button" onClick={() => { setEditingId(null); setBody(""); }} className="min-h-11 rounded-lg border border-white/15 px-4 text-sm hover:bg-white/5">Cancel edit</button>}
            <button type="button" disabled={busy || !body.trim()} onClick={() => void save()} aria-keyshortcuts="Control+Enter Meta+Enter" className="min-h-11 rounded-lg bg-violet-500 px-5 text-sm font-semibold text-white hover:bg-violet-400 disabled:cursor-not-allowed disabled:opacity-50">
              {busy ? "Saving…" : editingId ? "Save changes" : "Save note"}
            </button>
          </div>
        </div>
      </div>

      <div className="mt-7 flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-semibold">Saved notes</h3>
        <span className="text-sm text-zinc-400">{notesThisWeek} this week</span>
      </div>
      {!snapshot.ready ? (
        <p className="mt-3 text-sm text-zinc-400">Loading your saved notes…</p>
      ) : activeNotes.length ? (
        <ol className="mt-3 space-y-3">
          {activeNotes.map((note) => (
            <li key={note.id} className="min-w-0 rounded-xl border border-white/10 bg-black/15 p-3 sm:p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <p className="text-xs text-zinc-400">
                  <time dateTime={note.created_at}>{formatTimestamp(note.created_at)}</time>
                  {note.updated_at !== note.created_at && <span> · edited {formatTimestamp(note.updated_at)}</span>}
                </p>
                <div className="flex shrink-0 gap-2">
                  <button type="button" onClick={() => edit(note)} className="min-h-11 rounded-lg border border-white/15 px-3 text-sm hover:bg-white/5">Edit</button>
                  <button type="button" onClick={() => void remove(note)} className="min-h-11 rounded-lg border border-rose-300/30 px-3 text-sm text-rose-200 hover:bg-rose-300/10">Delete</button>
                </div>
              </div>
              <MarkdownView className="mt-3 min-w-0 break-words">{note.body_md}</MarkdownView>
            </li>
          ))}
        </ol>
      ) : (
        <p className="mt-3 rounded-xl border border-dashed border-white/15 px-4 py-6 text-center text-sm text-zinc-400">Your saved learning notes will appear here.</p>
      )}
      {message && <p role="status" className="mt-3 text-sm text-zinc-300">{message}</p>}
      {connection === "browser-only" && <p className="mt-2 text-xs text-zinc-500">Browser only · start <code className="text-violet-200">npm run server:dev</code> to sync and make notes available to agents through the local API.</p>}
    </section>
  );
}
