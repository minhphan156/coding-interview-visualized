"use client";

import { useEffect, useMemo, useState, useCallback } from "react";
import { useRegisterPageToc } from "@/components/app-shell";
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
        scrollMarginTop: 72, // shell top bar (56px) + breathing room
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
// Navigation lives in the app shell now: the sidebar shows an
// "On this page" sub-list on desktop (registered below), and this page
// renders a collapsible TOC box on mobile. The old sticky chip strip
// and "← System design" link are gone — breadcrumb + sidebar replace them.
export function ApiDesignShell() {
  // Default: first open, rest collapsed
  const [openIds, setOpenIds] = useState<Set<string>>(
    () => new Set([apiDesignSections[0].id])
  );
  const [activeId, setActiveId] = useState<string>(apiDesignSections[0].id);
  const [mobileTocOpen, setMobileTocOpen] = useState(false);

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

  // TOC jump: update hash + expand + scroll + mark active
  const jumpTo = useCallback(
    (id: string) => {
      history.pushState(null, "", `#${id}`);
      openSection(id);
      setActiveId(id);
      requestAnimationFrame(() => {
        const el = document.getElementById(id);
        if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    },
    [openSection]
  );

  // Register the sidebar "On this page" sub-list with the app shell
  const toc = useMemo(
    () => ({
      items: apiDesignSections.map((s) => ({ id: s.id, number: s.number, title: s.title })),
      activeId,
      onJump: jumpTo,
    }),
    [activeId, jumpTo]
  );
  useRegisterPageToc(toc);

  // Handle hash on mount + popstate
  useEffect(() => {
    function handleHash() {
      const hash = window.location.hash.slice(1);
      if (!hash) return;
      const section = apiDesignSections.find((s) => s.id === hash);
      if (!section) return;
      openSection(section.id);
      setActiveId(section.id);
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

  // Track which section is in view so the TOC highlight follows scrolling
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActiveId(entry.target.id);
        }
      },
      { rootMargin: "-72px 0px -65% 0px" }
    );
    for (const section of apiDesignSections) {
      const el = document.getElementById(section.id);
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, []);

  const allOpen = apiDesignSections.every((s) => openIds.has(s.id));
  const allClosed = openIds.size === 0;
  const activeSection = apiDesignSections.find((s) => s.id === activeId);

  function expandAll() {
    setOpenIds(new Set(apiDesignSections.map((s) => s.id)));
  }
  function collapseAll() {
    setOpenIds(new Set());
  }

  const pillButton = (disabled: boolean): React.CSSProperties => ({
    fontSize: 13,
    padding: "0 14px",
    minHeight: 44,
    borderRadius: 20,
    border: "1px solid #3a3a3a",
    background: disabled ? "#2a2a2a" : "#1c1c1c",
    color: disabled ? "#8a8a8a" : "#cccccc",
    cursor: disabled ? "default" : "pointer",
    fontWeight: 600,
  });

  return (
    <div
      style={{
        background: "#0f0f0f",
        color: "#f0f0f0",
        fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
        fontSize: 17,
        lineHeight: 1.5,
      }}
    >
      {/* ── Page header ──────────────────────────────────────── */}
      <div
        style={{
          maxWidth: 760,
          margin: "0 auto",
          padding: "28px 16px 0",
        }}
      >
        <p
          style={{
            fontFamily: "monospace",
            fontSize: 12,
            letterSpacing: "0.18em",
            textTransform: "uppercase",
            color: "#a78bfa",
            marginBottom: 8,
          }}
        >
          System Design · Study notes
        </p>
        <h1
          style={{
            fontSize: 30,
            fontWeight: 800,
            letterSpacing: "-0.01em",
            marginBottom: 6,
          }}
        >
          API Design
        </h1>
        <p style={{ fontSize: 15, color: "#aaaaaa", marginBottom: 4 }}>
          Source:{" "}
          <a
            href="https://www.hellointerview.com/learn/system-design/core-concepts/api-design"
            style={{ color: "#a78bfa", textDecoration: "underline", textUnderlineOffset: 3, display: "inline-flex", alignItems: "center", minHeight: 44 }}
          >
            Hello Interview — API Design
          </a>
        </p>
        <p style={{ fontSize: 15, color: "#8a8a8a", marginBottom: 16 }}>
          {apiDesignSections.length} topics with diagrams and self-checks. Use
          “On this page” to jump to any topic — it opens as you land.
        </p>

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

        {/* Topic count + expand/collapse */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 8,
            flexWrap: "wrap",
            marginBottom: 16,
          }}
        >
          <span style={{ fontSize: 14, color: "#888" }}>
            {openIds.size} of {apiDesignSections.length} topics open
          </span>
          <div style={{ display: "flex", gap: 6 }}>
            <button type="button" onClick={expandAll} disabled={allOpen} style={pillButton(allOpen)}>
              Expand all
            </button>
            <button type="button" onClick={collapseAll} disabled={allClosed} style={pillButton(allClosed)}>
              Collapse all
            </button>
          </div>
        </div>

        {/* Mobile "On this page" TOC (desktop gets the sidebar sub-list) */}
        <div
          className="lg:hidden"
          style={{
            border: "1px solid #3a3a3a",
            borderRadius: 12,
            background: "#161616",
            marginBottom: 8,
            overflow: "hidden",
          }}
        >
          <button
            type="button"
            aria-expanded={mobileTocOpen}
            aria-controls="api-design-mobile-toc"
            onClick={() => setMobileTocOpen((open) => !open)}
            style={{
              width: "100%",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
              minHeight: 52,
              padding: "10px 14px",
              background: "none",
              border: "none",
              cursor: "pointer",
              textAlign: "left",
              color: "#f0f0f0",
            }}
          >
            <span style={{ minWidth: 0 }}>
              <span
                style={{
                  display: "block",
                  fontFamily: "monospace",
                  fontSize: 12,
                  letterSpacing: "0.18em",
                  textTransform: "uppercase",
                  color: "#888",
                }}
              >
                On this page
              </span>
              <span
                style={{
                  display: "block",
                  fontSize: 15,
                  fontWeight: 700,
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {activeSection ? `${activeSection.number} · ${activeSection.title}` : "Jump to a topic"}
              </span>
            </span>
            <span
              aria-hidden
              style={{
                flexShrink: 0,
                fontSize: 18,
                color: "#aaaaaa",
                transition: "transform 0.2s",
                transform: mobileTocOpen ? "rotate(180deg)" : "rotate(0deg)",
                lineHeight: 1,
              }}
            >
              ▾
            </span>
          </button>
          {mobileTocOpen && (
            <nav id="api-design-mobile-toc" aria-label="On this page" style={{ padding: "0 8px 8px" }}>
              <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
                {apiDesignSections.map((section) => {
                  const active = section.id === activeId;
                  return (
                    <li key={section.id}>
                      <button
                        type="button"
                        aria-current={active ? "location" : undefined}
                        onClick={() => {
                          setMobileTocOpen(false);
                          jumpTo(section.id);
                        }}
                        style={{
                          width: "100%",
                          display: "flex",
                          alignItems: "center",
                          gap: 10,
                          minHeight: 44,
                          padding: "8px 10px",
                          borderRadius: 8,
                          border: "none",
                          background: active ? "#1e1535" : "transparent",
                          color: active ? "#c4b5fd" : "#cccccc",
                          fontSize: 15,
                          fontWeight: active ? 700 : 400,
                          cursor: "pointer",
                          textAlign: "left",
                          lineHeight: 1.35,
                        }}
                      >
                        <span
                          style={{
                            flexShrink: 0,
                            fontFamily: "monospace",
                            fontSize: 12,
                            color: active ? "#a78bfa" : "#8a8a8a",
                          }}
                        >
                          {section.number}
                        </span>
                        <span style={{ minWidth: 0 }}>{section.title}</span>
                        {openIds.has(section.id) && (
                          <span aria-hidden style={{ marginLeft: "auto", flexShrink: 0, color: "#66bb6a", fontSize: 13 }}>
                            ●
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </nav>
          )}
        </div>
      </div>

      {/* ── Collapsible panels ───────────────────────────────── */}
      <div
        style={{
          maxWidth: 760,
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
