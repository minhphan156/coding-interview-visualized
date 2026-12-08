"use client";

import { useEffect } from "react";

/**
 * One-time data import through the URL fragment.
 *
 * Open the site with `#import=<base64url JSON>` and this writes the data
 * into this browser's localStorage, strips the fragment, and reloads.
 * The fragment is never sent to a server, so imported notes, progress,
 * and planning stay between the link and this browser.
 *
 * Payload shape (all fields optional):
 * {
 *   "done":     { "<slug>": <ms since epoch>, ... },
 *   "planning": [ <PlanningEntry>, ... ],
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
      const { done, planning, notes } = data as { done?: unknown; planning?: unknown; notes?: unknown };

      if (done && typeof done === "object" && !Array.isArray(done)) {
        const clean = Object.fromEntries(Object.entries(done).filter(([, at]) => typeof at === "number"));
        window.localStorage.setItem("coding-interview-visualized:done", JSON.stringify(clean));
      }
      if (Array.isArray(planning)) {
        window.localStorage.setItem("coding-interview-visualized:planning", JSON.stringify(planning));
      }
      if (notes && typeof notes === "object" && !Array.isArray(notes)) {
        for (const [slug, content] of Object.entries(notes)) {
          if (typeof content === "string") {
            window.localStorage.setItem(`coding-interview-visualized:notes:${slug}`, content);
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
