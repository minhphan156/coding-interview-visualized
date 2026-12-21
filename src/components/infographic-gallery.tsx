"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { moveGalleryIndex, type Infographic } from "@/lib/infographics";

export function InfographicGallery({ entries, basePath }: { entries: readonly Infographic[]; basePath: string }) {
  const [index, setIndex] = useState(0);
  const entry = entries[index];
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target;
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
          (target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)))) return;
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      setIndex((current) => moveGalleryIndex(current, event.key === "ArrowLeft" ? -1 : 1, entries.length));
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [entries.length]);

  return (
    <section className="mt-8" aria-label="Infographic gallery">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-xl font-semibold">{entry.title}</h2>
        <span aria-live="polite" className="font-mono text-sm text-muted-foreground">{index + 1} / {entries.length}</span>
      </div>
      <Image src={`${basePath}/infographics/${entry.filename}`} alt={entry.alt} width={entry.width} height={entry.height} unoptimized className="mt-5 h-auto w-full rounded-lg border border-border" />
      <div className="mt-5 flex gap-3">
        <button type="button" disabled={index === 0} onClick={() => setIndex((current) => moveGalleryIndex(current, -1, entries.length))} className="min-h-11 rounded-md border border-border px-4 py-2 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 sm:min-h-0">Previous</button>
        <button type="button" disabled={index === entries.length - 1} onClick={() => setIndex((current) => moveGalleryIndex(current, 1, entries.length))} className="min-h-11 rounded-md border border-border px-4 py-2 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 sm:min-h-0">Next</button>
      </div>
      <nav aria-label="Infographic index" className="mt-6"><ol className="flex flex-wrap gap-2">{entries.map((item, i) => <li key={item.filename}><button type="button" aria-current={i === index ? "true" : undefined} onClick={() => setIndex(i)} className={`min-h-11 rounded-md border px-3 py-2 text-left text-sm sm:min-h-0 focus-visible:outline-2 focus-visible:outline-offset-2 ${i === index ? "border-violet-400 bg-violet-400/15" : "border-border"}`}>{i + 1}. {item.title}</button></li>)}</ol></nav>
      <section className="mt-8"><h3 className="text-lg font-semibold">Key takeaways</h3><ul className="mt-3 list-disc space-y-2 pl-5 text-muted-foreground">{entry.takeaways.map((takeaway) => <li key={takeaway}>{takeaway}</li>)}</ul></section>
    </section>
  );
}
