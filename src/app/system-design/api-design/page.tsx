import type { Metadata } from "next";
import Link from "next/link";
import { apiDesignSections } from "@/lib/api-design/sections";

export const metadata: Metadata = {
  title: "API Design — System Design study",
};

const basePath = process.env.NEXT_PUBLIC_GALLERY_BASE_PATH ?? "";

export default function ApiDesignStudyPage() {
  return (
    <main className="w-full min-w-0 max-w-3xl flex-1 self-center overflow-x-clip px-4 py-8 sm:px-6 sm:py-10">
      <Link
        href="/system-design"
        className="text-base text-violet-300 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4"
      >
        ← System design
      </Link>
      <h1 className="mt-5 text-3xl font-semibold tracking-tight sm:text-4xl">
        API Design
      </h1>
      <p className="mt-3 text-lg leading-8 text-muted-foreground">
        Source:{" "}
        <a
          href="https://www.hellointerview.com/learn/system-design/core-concepts/api-design"
          className="text-violet-300 underline underline-offset-4"
        >
          Hello Interview — API Design
        </a>
      </p>
      <p className="mt-2 text-lg leading-8 text-muted-foreground">
        Live study page — reload to see new sections as we talk.
      </p>

      <nav aria-label="Jump to section" className="mt-6">
        <ul className="flex flex-wrap gap-2">
          {apiDesignSections.map((section) => (
            <li key={section.id} className="min-w-0 max-w-full">
              <a
                href={`#${section.id}`}
                className="inline-block max-w-full rounded-full border border-border px-3 py-1.5 text-sm leading-6 break-words text-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2"
              >
                {section.title}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      {apiDesignSections.map((section) => {
        const diagramSrc = section.diagram
          ? `${basePath}/system-design/api-design/diagrams/${section.diagram.file}`
          : null;

        return (
          <section
            key={section.id}
            id={section.id}
            className="mt-10 scroll-mt-6 border-t border-border pt-8"
          >
            <p className="font-mono text-sm tracking-widest text-violet-300 uppercase">
              {section.kicker}
            </p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight">
              {section.title}
            </h2>
            <div className="mt-4 text-lg leading-8">{section.body}</div>
            {section.diagram && diagramSrc ? (
              <figure className="mt-6">
                <iframe
                  src={diagramSrc}
                  title={section.diagram.title}
                  loading="lazy"
                  className="h-[640px] w-full rounded-lg border border-border bg-background"
                />
                <figcaption className="mt-3 text-lg leading-8 text-muted-foreground">
                  {section.diagram.takeaway}
                </figcaption>
                <a
                  href={diagramSrc}
                  className="mt-2 inline-block text-base text-violet-300 underline underline-offset-4"
                >
                  Open diagram full-screen
                </a>
              </figure>
            ) : null}
          </section>
        );
      })}
    </main>
  );
}
