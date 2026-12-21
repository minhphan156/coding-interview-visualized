const basePath = process.env.NEXT_PUBLIC_GALLERY_BASE_PATH ?? "";

/** Visible sibling-lesson link shown in a study page header (not only sidebar). */
export function SiblingLessonCard({
  href,
  eyebrow,
  title,
  detail,
  icon,
}: {
  href: string;
  eyebrow: string;
  title: string;
  detail: string;
  icon: string;
}) {
  return (
    <a
      href={`${basePath}${href}`}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 12,
        minHeight: 56,
        border: "1.5px solid #66bb6a",
        background: "rgba(102,187,106,0.10)",
        borderRadius: 12,
        padding: "12px 14px",
        marginBottom: 16,
        color: "#f0f0f0",
        textDecoration: "none",
      }}
    >
      <span aria-hidden style={{ fontSize: 24 }}>{icon}</span>
      <span style={{ minWidth: 0 }}>
        <span style={{ display: "block", fontSize: 12, fontFamily: "monospace", letterSpacing: "0.14em", textTransform: "uppercase", color: "#66bb6a" }}>
          {eyebrow}
        </span>
        <span style={{ display: "block", fontSize: 16, fontWeight: 700 }}>{title}</span>
        <span style={{ display: "block", fontSize: 14, color: "#aaaaaa" }}>{detail}</span>
      </span>
    </a>
  );
}
