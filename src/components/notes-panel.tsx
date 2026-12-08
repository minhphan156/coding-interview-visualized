"use client";

import { Check, Eye, Pencil, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { MarkdownView } from "@/components/markdown-view";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const storageKey = (slug: string) => `coding-interview-visualized:notes:${slug}`;
// Notes written before the rename live under the project's old name; read them once so they move over.
const legacyStorageKey = (slug: string) => `leetcode-visualization:notes:${slug}`;

function readStored(slug: string): string | null {
  return window.localStorage.getItem(storageKey(slug)) ?? window.localStorage.getItem(legacyStorageKey(slug));
}

export function NotesPanel({ slug, title, seed = "" }: { slug: string; title: string; seed?: string }) {
  const [note, setNote] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [mode, setModeState] = useState<"write" | "preview">("write");
  const [focusEditor, setFocusEditor] = useState(false);
  const setMode = (m: "write" | "preview") => {
    setFocusEditor(true);
    setModeState(m);
  };

  useEffect(() => {
    // User notes live only in this browser's localStorage — the site is a
    // static export, so nothing is sent to a server or saved into the repo.
    // A note file committed in the repo (notes/<slug>.md) is baked in at
    // build time as `seed` and is shown until the user writes their own.
    // Deferred like the old fetch load, so the first render is the loading state.
    const timer = setTimeout(() => {
      const stored = readStored(slug);
      const initial = stored ?? seed;
      setNote(initial);
      if (initial.trim()) setModeState("preview");
      setLoaded(true);
    }, 0);
    return () => clearTimeout(timer);
  }, [slug, seed]);

  const update = (next: string) => {
    setNote(next);
    // Store even an empty note, so clearing a seeded note doesn't bring it back on reload.
    window.localStorage.setItem(storageKey(slug), next);
    window.localStorage.removeItem(legacyStorageKey(slug));
  };

  const words = note.trim() ? note.trim().split(/\s+/).length : 0;

  return (
    <div className="flex h-full flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <p className="min-w-0 text-xs text-muted-foreground">
          Saved in this browser only (local storage) — never sent to a server or into the repo.
        </p>
        <Button
          size="xs"
          variant="ghost"
          disabled={!note || !loaded}
          onClick={() => {
            if (window.confirm("Delete your notes for this problem?")) update("");
          }}
        >
          <Trash2 />
          Clear
        </Button>
      </div>
      <div className="flex items-center gap-1 self-start rounded-lg bg-muted/50 p-0.5" role="group" aria-label="Notes view">
        {(["write", "preview"] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setMode(m)}
            aria-pressed={mode === m}
            className={cn(
              "flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs capitalize transition-colors",
              mode === m ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {m === "write" ? <Pencil className="size-3" /> : <Eye className="size-3" />}
            {m}
          </button>
        ))}
      </div>
      {mode === "write" ? (
        <textarea
          value={note}
          onChange={(e) => update(e.target.value)}
          disabled={!loaded}
          placeholder={!loaded ? "Loading your notes…" : "Write it in your own words… Markdown works.\n\n- The trick I keep forgetting\n- Edge cases to check\n- How I'd explain it in an interview"}
          spellCheck
          autoFocus={focusEditor}
          aria-label={`Notes for ${title}`}
          className="min-h-80 flex-1 resize-y rounded-lg border border-input bg-zinc-950/60 p-3 font-mono text-[13px] leading-relaxed text-zinc-100 outline-none placeholder:text-muted-foreground/50 focus:border-ring focus:ring-3 focus:ring-ring/40 disabled:opacity-60"
        />
      ) : (
        <div
          onDoubleClick={() => setMode("write")}
          title="Double-click to edit"
          className="min-h-80 flex-1 overflow-y-auto rounded-lg border border-input bg-zinc-950/60 p-4"
        >
          {note.trim() ? (
            <MarkdownView>{note}</MarkdownView>
          ) : (
            <p className="text-sm text-muted-foreground/60">Nothing to preview yet. Switch to Write to add notes.</p>
          )}
        </div>
      )}
      <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-muted-foreground">
        <span className="flex items-center gap-1" aria-live="polite">
          {loaded && (
            <>
              <Check className="size-3 text-emerald-400" /> Saved in this browser
            </>
          )}
        </span>
        <span>
          {words} {words === 1 ? "word" : "words"}
        </span>
      </div>
    </div>
  );
}
