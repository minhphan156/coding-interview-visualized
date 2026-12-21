"use client";

import { StudyShell } from "@/components/study-shell";
import { SiblingLessonCard } from "@/components/sibling-lesson-card";
import { cachingSections } from "@/lib/caching/sections";

const basePath = process.env.NEXT_PUBLIC_GALLERY_BASE_PATH ?? "";

export function CachingShell() {
  return (
    <StudyShell
      sections={cachingSections}
      title="Caching"
      sourceLabel="Hello Interview — Caching"
      sourceHref="https://www.hellointerview.com/learn/courses/system-design/lesson/thinking-in-scale/caching"
      intro="Memory in front of disk — patterns, eviction, and the failure modes."
      tocId="caching-mobile-toc"
      diagramBase="/system-design/caching/diagrams"
      headerExtra={
        <>
          <a
            href={`${basePath}/system-design/caching/simulator/`}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
              minHeight: 56,
              border: "1.5px solid #a78bfa",
              background: "rgba(167,139,250,0.12)",
              borderRadius: 12,
              padding: "12px 14px",
              marginBottom: 16,
              color: "#f0f0f0",
              textDecoration: "none",
            }}
          >
            <span aria-hidden style={{ fontSize: 24 }}>⚡</span>
            <span style={{ minWidth: 0 }}>
              <span style={{ display: "block", fontSize: 16, fontWeight: 700 }}>
                Try the Caching simulator →
              </span>
              <span style={{ display: "block", fontSize: 14, color: "#aaaaaa" }}>
                Miss → hit → TTL expiry, stale reads, stampede, eviction
                race, hot keys — watch DB queries and hit rate move.
              </span>
            </span>
          </a>
          <SiblingLessonCard
            href="/system-design/sharding/"
            eyebrow="Previous lesson · Sibling"
            title="← Sharding"
            detail="Splitting data across machines is one scale lever — caching is the other: keep hot reads in memory."
            icon="🧩"
          />
        </>
      }
    />
  );
}
