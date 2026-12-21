"use client";

import { StudyShell } from "@/components/study-shell";
import { SiblingLessonCard } from "@/components/sibling-lesson-card";
import { apiDesignSections } from "@/lib/api-design/sections";

const basePath = process.env.NEXT_PUBLIC_GALLERY_BASE_PATH ?? "";

export function ApiDesignShell() {
  return (
    <StudyShell
      sections={apiDesignSections}
      title="API Design"
      sourceLabel="Hello Interview — API Design"
      sourceHref="https://www.hellointerview.com/learn/system-design/core-concepts/api-design"
      intro="Endpoints first — then the data underneath them."
      tocId="api-design-mobile-toc"
      diagramBase="/system-design/api-design/diagrams"
      headerExtra={
        <>
          <a
            href={`${basePath}/system-design/api-design/simulator/`}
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
            <span aria-hidden style={{ fontSize: 24 }}>📱</span>
            <span style={{ minWidth: 0 }}>
              <span style={{ display: "block", fontSize: 16, fontWeight: 700 }}>
                Try the API simulator →
              </span>
              <span style={{ display: "block", fontSize: 14, color: "#aaaaaa" }}>
                Tap a phone, watch each fake network call, and see the DB
                rows change — including the idempotency retry.
              </span>
            </span>
          </a>
          <SiblingLessonCard
            href="/system-design/data-modeling/"
            eyebrow="Next lesson · Sibling"
            title="Data Modeling →"
            detail="Your endpoints imply queries — now design the tables, keys, and indexes behind them."
            icon="🗄️"
          />
        </>
      }
    />
  );
}
