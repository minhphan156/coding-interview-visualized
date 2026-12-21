"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { moveGalleryIndex, type Infographic } from "@/lib/infographics";

export function InfographicGallery({ entries, basePath }: { entries: readonly Infographic[]; basePath: string }) {
  const [index, setIndex] = useState(0);
  const [zoomOpen, setZoomOpen] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const entry = entries[index];
  const src = `${basePath}/infographics/${entry.filename}`;

  const closeZoom = useCallback(() => {
    setZoomOpen(false);
    setZoomed(false);
  }, []);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && zoomOpen) {
        event.preventDefault();
        closeZoom();
        return;
      }
      const target = event.target;
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
          (target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)))) return;
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      setIndex((current) => moveGalleryIndex(current, event.key === "ArrowLeft" ? -1 : 1, entries.length));
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [entries.length, zoomOpen, closeZoom]);

  useEffect(() => {
    if (!zoomOpen) return;
    closeRef.current?.focus();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [zoomOpen]);

  return (
    <section className="mt-8" aria-label="Infographic gallery">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-xl font-semibold">{entry.title}</h2>
        <span aria-live="polite" className="font-mono text-sm text-muted-foreground">{index + 1} / {entries.length}</span>
      </div>
      <button
        type="button"
        onClick={() => setZoomOpen(true)}
        aria-label={`Zoom in on infographic: ${entry.title}`}
        className="mt-5 block w-full cursor-zoom-in rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2"
      >
        <Image src={src} alt={entry.alt} width={entry.width} height={entry.height} unoptimized className="h-auto w-full rounded-lg border border-border" />
      </button>
      <p className="mt-2 text-sm text-muted-foreground">Tap the poster to zoom in and read the small print.</p>
      <div className="mt-5 flex flex-wrap gap-3">
        <button type="button" disabled={index === 0} onClick={() => setIndex((current) => moveGalleryIndex(current, -1, entries.length))} className="min-h-11 rounded-md border border-border px-4 py-2 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 sm:min-h-0">Previous</button>
        <button type="button" disabled={index === entries.length - 1} onClick={() => setIndex((current) => moveGalleryIndex(current, 1, entries.length))} className="min-h-11 rounded-md border border-border px-4 py-2 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 sm:min-h-0">Next</button>
        <button type="button" onClick={() => setZoomOpen(true)} className="min-h-11 rounded-md border border-border px-4 py-2 focus-visible:outline-2 focus-visible:outline-offset-2 sm:min-h-0">Zoom poster</button>
      </div>
      <nav aria-label="Infographic index" className="mt-6"><ol className="flex flex-wrap gap-2">{entries.map((item, i) => <li key={item.filename}><button type="button" aria-current={i === index ? "true" : undefined} onClick={() => setIndex(i)} className={`min-h-11 rounded-md border px-3 py-2 text-left text-sm sm:min-h-0 focus-visible:outline-2 focus-visible:outline-offset-2 ${i === index ? "border-violet-400 bg-violet-400/15" : "border-border"}`}>{i + 1}. {item.title}</button></li>)}</ol></nav>
      <section className="mt-8"><h3 className="text-lg font-semibold">Key takeaways</h3><ul className="mt-3 list-disc space-y-2 pl-5 text-muted-foreground">{entry.takeaways.map((takeaway) => <li key={takeaway}>{takeaway}</li>)}</ul></section>

      {zoomOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Zoomed infographic: ${entry.title}`}
          className="fixed inset-0 z-50 flex flex-col bg-black/95"
        >
          <div className="flex items-center justify-between gap-3 px-4 py-3">
            <p className="min-w-0 truncate text-sm font-medium text-zinc-100">{entry.title}</p>
            <div className="flex shrink-0 gap-2">
              <button
                type="button"
                onClick={() => setZoomed((current) => !current)}
                aria-pressed={zoomed}
                className="min-h-11 min-w-11 rounded-md border border-zinc-600 px-3 py-2 text-sm text-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2"
              >
                {zoomed ? "Fit width" : "Zoom 2×"}
              </button>
              <button
                ref={closeRef}
                type="button"
                onClick={closeZoom}
                aria-label="Close zoomed infographic"
                className="min-h-11 min-w-11 rounded-md border border-zinc-600 px-3 py-2 text-sm text-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2"
              >
                Close ✕
              </button>
            </div>
          </div>
          <div className="flex-1 overflow-auto overscroll-contain px-2 pb-4">
            <button
              type="button"
              onClick={() => setZoomed((current) => !current)}
              aria-label={zoomed ? "Shrink infographic to fit width" : "Zoom infographic to double size"}
              className={`block ${zoomed ? "w-[200%] max-w-none cursor-zoom-out" : "w-full cursor-zoom-in"}`}
            >
              {/* Plain img: natural-size poster, no optimizer in the zoom view. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt={entry.alt} width={entry.width} height={entry.height} className="h-auto w-full rounded-md" />
            </button>
            <p className="mt-3 text-center text-sm text-zinc-300">
              {zoomed ? "Scroll to pan. Tap the poster to fit width." : "Tap the poster to zoom 2×, then scroll to pan."}
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
