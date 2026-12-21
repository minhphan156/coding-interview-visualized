"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import Link from "next/link";
import { apiDesignSections, type BlockTone } from "@/lib/api-design/sections";

const basePath = process.env.NEXT_PUBLIC_GALLERY_BASE_PATH ?? "";

// ─────────────────────────────────────────────────────────────
// Card tone → style mapping (dark palette from diagram)
// ─────────────────────────────────────────────────────────────
const toneStyles: Record<BlockTone, { border: string; bg: string; heading: string }> = {
  neutral: {
    border: "#3a3a3a",
    bg:     "#1c1c1c",
    heading: "#f0f0f0",
  },
  blue: {
    border: "#64a0e8",
    bg:     "#0f1e2a",
    heading: "#64a0e8",
  },
  orange: {
    border: "#ffb74d",
    bg:     "#2a1800",
    heading: "#ffb74d",
  },
  green: {
    border: "#66bb6a",
    bg:     "#0f2a14",
    heading: "#66bb6a",
  },
  yellow: {
    border: "#ffd54f",
    bg:     "#2a2000",
    heading: "#ffd54f",
  },
  red: {
    border: "#e57373",
    bg:     "#2a1515",
    heading: "#e57373",
  },
  default: {
    border: "#3a3a3a",
    bg:     "#1c1c1c",
    heading: "#aaaaaa",
  },
};

// ─────────────────────────────────────────────────────────────
// Block card component
// ─────────────────────────────────────────────────────────────
function BlockCard({ heading, tone, content }: { heading: string; tone: BlockTone; content: React.ReactNode }) {
  const s = toneStyles[tone];
  return (
    <div
      style={{
        border: `1.5px solid ${s.border}`,
        background: s.bg,
        borderRadius: 12,
        padding: 14,
        marginBottom: 16,
        minWidth: 0,
      }}
    >
      <h3
        style={{
          fontSize: 17,
          fontWeight: 700,
          marginBottom: 10,
          color: s.heading,
          lineHeight: 1.3,
        }}
      >
        {heading}
      </h3>
      <div style={{ minWidth: 0, overflowX: "clip" }}>{content}</div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// Collapsible panel
// ─────────────────────────────────────────────────────────────
function SectionPanel({
  section,
  isOpen,
  onToggle,
}: {
  section: (typeof apiDesignSections)[0];
  isOpen: boolean;
  onToggle: () => void;
}) {
  const diagramSrc = section.diagram
    ? `${basePath}/system-design/api-design/diagrams/${section.diagram.file}`
    : null;

  return (
    <section
      id={section.id}
      style={{
        scrollMarginTop: 64, // sticky nav height
        borderTop: "1px solid #3a3a3a",
        paddingTop: 0,
        marginTop: 0,
      }}
    >
      {/* Panel header / toggle */}
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        aria-controls={`panel-${section.id}`}
        style={{
          width: "100%",
          display: "flex",
          alignItems: "flex-start",
          gap: 12,
          padding: "16px 0",
          minHeight: 44,
          background: "none",
          border: "none",
          cursor: "pointer",
          textAlign: "left",
          color: "#f0f0f0",
        }}
      >
        {/* Number badge */}
        <span
          style={{
            flexShrink: 0,
            width: 36,
            height: 36,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            borderRadius: 8,
            background: "#2a2a2a",
            border: "1.5px solid #3a3a3a",
            fontSize: 13,
            fontWeight: 800,
            color: "#aaaaaa",
            fontFamily: "monospace",
            lineHeight: 1,
          }}
        >
          {section.number}
        </span>

        {/* Title + subtitle */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            style={{
              fontSize: 18,
              fontWeight: 800,
              color: "#f0f0f0",
              lineHeight: 1.3,
            }}
          >
            {section.title}
          </div>
          <div
            style={{
              fontSize: 14,
              color: "#aaaaaa",
              marginTop: 2,
              lineHeight: 1.4,
            }}
          >
            {section.subtitle}
          </div>
        </div>

        {/* Chevron */}
        <span
          style={{
            flexShrink: 0,
            fontSize: 18,
            color: "#aaaaaa",
            transition: "transform 0.2s",
            transform: isOpen ? "rotate(180deg)" : "rotate(0deg)",
            lineHeight: 1,
            marginTop: 8,
          }}
          aria-hidden
        >
          ▾
        </span>
      </button>

      {/* Panel content */}
      <div
        id={`panel-${section.id}`}
        hidden={!isOpen}
        style={{ paddingBottom: 8 }}
      >
        {/* Blocks */}
        {section.blocks.map((block, i) => (
          <BlockCard
            key={i}
            heading={block.heading}
            tone={block.tone}
            content={block.content}
          />
        ))}

        {/* Diagram iframe */}
        {section.diagram && diagramSrc && (
          <figure style={{ marginTop: 8, marginBottom: 8 }}>
            <iframe
              src={diagramSrc}
              title={section.diagram.title}
              loading="lazy"
              style={{
                width: "100%",
                height: 560,
                borderRadius: 12,
                border: "1.5px solid #3a3a3a",
                background: "#1c1c1c",
                display: "block",
              }}
            />
            <figcaption
              style={{
                marginTop: 10,
                fontSize: 15,
                color: "#aaaaaa",
                lineHeight: 1.5,
              }}
            >
              {section.diagram.takeaway}
            </figcaption>
            <a
              href={diagramSrc}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                marginTop: 6,
                display: "inline-flex",
                alignItems: "center",
                minHeight: 44,
                fontSize: 14,
                color: "#a78bfa",
                textDecoration: "underline",
                textUnderlineOffset: 3,
                paddingTop: 4,
                paddingBottom: 4,
              }}
            >
              Open diagram full-screen ↗
            </a>
          </figure>
        )}
      </div>
    </section>
  );
}

// ─────────────────────────────────────────────────────────────
// Main shell
// ─────────────────────────────────────────────────────────────
export function ApiDesignShell() {
  // Default: first open, rest collapsed
  const [openIds, setOpenIds] = useState<Set<string>>(
    () => new Set([apiDesignSections[0].id])
  );

  const navRef = useRef<HTMLDivElement>(null);

  // Expand a section by id (without toggling others closed)
  const openSection = useCallback((id: string) => {
    setOpenIds((prev) => {
      if (prev.has(id)) return prev;
      const next = new Set(prev);
      next.add(id);
      return next;
    });
  }, []);

  // Toggle a single section
  const toggleSection = useCallback((id: string) => {
    setOpenIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  // Handle hash on mount + popstate
  useEffect(() => {
    function handleHash() {
      const hash = window.location.hash.slice(1);
      if (!hash) return;
      const section = apiDesignSections.find((s) => s.id === hash);
      if (!section) return;
      openSection(section.id);
      // Scroll after the panel is revealed (one frame)
      requestAnimationFrame(() => {
        const el = document.getElementById(section.id);
        if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    }
    handleHash();
    window.addEventListener("popstate", handleHash);
    return () => window.removeEventListener("popstate", handleHash);
  }, [openSection]);

  // Nav chip click: update hash + expand + scroll
  function handleNavClick(id: string) {
    history.pushState(null, "", `#${id}`);
    openSection(id);
    requestAnimationFrame(() => {
      const el = document.getElementById(id);
      if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  const allOpen = apiDesignSections.every((s) => openIds.has(s.id));
  const allClosed = openIds.size === 0;

  function expandAll() {
    setOpenIds(new Set(apiDesignSections.map((s) => s.id)));
  }
  function collapseAll() {
    setOpenIds(new Set());
  }

  return (
    <div
      style={{
        background: "#0f0f0f",
        color: "#f0f0f0",
        fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
        fontSize: 17,
        lineHeight: 1.5,
        minHeight: "100vh",
      }}
    >
      {/* ── Sticky nav ───────────────────────────────────────── */}
      <div
        ref={navRef}
        style={{
          position: "sticky",
          top: 0,
          zIndex: 50,
          background: "#0f0f0f",
          borderBottom: "1px solid #3a3a3a",
          padding: "10px 16px",
        }}
      >
        {/* Title row */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: 8,
            gap: 8,
          }}
        >
          <Link
            href="/system-design"
            style={{
              fontSize: 14,
              color: "#a78bfa",
              textDecoration: "underline",
              textUnderlineOffset: 3,
              flexShrink: 0,
              minHeight: 44,
              display: "flex",
              alignItems: "center",
              paddingTop: 4,
              paddingBottom: 4,
            }}
          >
            ← System design
          </Link>
          <div style={{ display: "flex", gap: 6 }}>
            <button
              type="button"
              onClick={expandAll}
              disabled={allOpen}
              style={{
                fontSize: 12,
                padding: "0 12px",
                minHeight: 44,
                borderRadius: 20,
                border: "1px solid #3a3a3a",
                background: allOpen ? "#2a2a2a" : "#1c1c1c",
                color: allOpen ? "#8a8a8a" : "#aaaaaa",
                cursor: allOpen ? "default" : "pointer",
                fontWeight: 600,
              }}
            >
              Expand all
            </button>
            <button
              type="button"
              onClick={collapseAll}
              disabled={allClosed}
              style={{
                fontSize: 12,
                padding: "0 12px",
                minHeight: 44,
                borderRadius: 20,
                border: "1px solid #3a3a3a",
                background: allClosed ? "#2a2a2a" : "#1c1c1c",
                color: allClosed ? "#8a8a8a" : "#aaaaaa",
                cursor: allClosed ? "default" : "pointer",
                fontWeight: 600,
              }}
            >
              Collapse all
            </button>
          </div>
        </div>

        {/* Scrollable chips */}
        <nav
          aria-label="Jump to section"
          style={{
            overflowX: "auto",
            display: "flex",
            gap: 6,
            paddingBottom: 2,
            WebkitOverflowScrolling: "touch",
            scrollbarWidth: "none",
          }}
        >
          {apiDesignSections.map((section) => {
            const active = openIds.has(section.id);
            return (
              <button
                key={section.id}
                type="button"
                onClick={() => handleNavClick(section.id)}
                style={{
                  flexShrink: 0,
                  borderRadius: 20,
                  border: active ? "1.5px solid #a78bfa" : "1px solid #3a3a3a",
                  background: active ? "#1e1535" : "#1c1c1c",
                  color: active ? "#a78bfa" : "#aaaaaa",
                  fontSize: 13,
                  fontWeight: active ? 700 : 400,
                  padding: "0 12px",
                  minHeight: 44,
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                  lineHeight: 1.4,
                  display: "flex",
                  alignItems: "center",
                }}
              >
                {section.number} · {section.title}
              </button>
            );
          })}
        </nav>
      </div>

      {/* ── Page header ──────────────────────────────────────── */}
      <div
        style={{
          maxWidth: 600,
          margin: "0 auto",
          padding: "20px 16px 0",
        }}
      >
        <h1
          style={{
            fontSize: 22,
            fontWeight: 800,
            marginBottom: 4,
          }}
        >
          API Design
        </h1>
        <p style={{ fontSize: 15, color: "#aaaaaa", marginBottom: 4 }}>
          Source:{" "}
          <a
            href="https://www.hellointerview.com/learn/system-design/core-concepts/api-design"
            style={{ color: "#a78bfa", textDecoration: "underline", textUnderlineOffset: 3 }}
          >
            Hello Interview — API Design
          </a>
        </p>
        <p style={{ fontSize: 14, color: "#8a8a8a", marginBottom: 16 }}>
          Live study page — tap a chip to jump to any topic. Reload to see new sections.
        </p>
      </div>

      {/* ── Collapsible panels ───────────────────────────────── */}
      <div
        style={{
          maxWidth: 600,
          margin: "0 auto",
          padding: "0 16px 48px",
        }}
      >
        {apiDesignSections.map((section) => (
          <SectionPanel
            key={section.id}
            section={section}
            isOpen={openIds.has(section.id)}
            onToggle={() => toggleSection(section.id)}
          />
        ))}
      </div>
    </div>
  );
}
