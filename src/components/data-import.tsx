"use client";

import { useEffect } from "react";
import { saveProgressValue } from "@/lib/progress-store"
import { mergeDoneMaps } from "@/lib/progress-merge";

/**
 * One-time data import through the URL fragment.
 *
 * Open the site with `#import=<base64url JSON>` and this writes the data
 * into this browser's localStorage, strips the fragment, and reloads.
 * The fragment is not part of an HTTP request, but imported notes and progress
 * may be synchronized to the optional local backend through the progress adapter.
 *
 * Payload shape (all fields optional):
 * {
 *   "done":     { "<slug>": <ms since epoch>, ... },
 *   "notes":    { "<slug>": "<markdown>", ... }
 * }
 */
export function DataImport() {
  useEffect(() => {
    const hash = window.location.hash;
    if (!hash.startsWith("#import=")) return;

    // Strip the fragment first, whatever happens, so the data doesn't
    // linger in the address bar and a reload can't import twice.
    window.history.replaceState(null, "", window.location.pathname + window.location.search);

    try {
      const encoded = hash.slice("#import=".length);
      const binary = atob(encoded.replace(/-/g, "+").replace(/_/g, "/"));
      const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
      const data: unknown = JSON.parse(new TextDecoder().decode(bytes));
      if (!data || typeof data !== "object" || Array.isArray(data)) return;
      const { done, notes } = data as { done?: unknown; notes?: unknown };

      if (done && typeof done === "object" && !Array.isArray(done)) {
        let current: unknown = {};
        try {
          current = JSON.parse(window.localStorage.getItem("coding-interview-visualized:done") ?? "{}");
        } catch {
          // A malformed current value does not block an otherwise valid import.
        }
        const imported = Object.fromEntries(Object.entries(done).filter(([, at]) => typeof at === "number"));
        saveProgressValue("coding-interview-visualized:done", mergeDoneMaps(current, imported));
      }
      if (notes && typeof notes === "object" && !Array.isArray(notes)) {
        for (const [slug, content] of Object.entries(notes)) {
          if (typeof content === "string") {
            saveProgressValue(`coding-interview-visualized:notes:${slug}`, content);
          }
        }
      }
      window.location.reload();
    } catch (e) {
      console.error("Data import failed:", e);
    }
  }, []);

  return null;
}
