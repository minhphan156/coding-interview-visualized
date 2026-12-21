"use client";

import { StudyShell } from "@/components/study-shell";
import { SiblingLessonCard } from "@/components/sibling-lesson-card";
import { dataModelingSections } from "@/lib/data-modeling/sections";

export function DataModelingShell() {
  return (
    <StudyShell
      sections={dataModelingSections}
      title="Data Modeling"
      sourceLabel="Hello Interview — Data Modeling"
      sourceHref="https://www.hellointerview.com/learn/courses/system-design/lesson/foundations/data-modeling"
      intro="Tables, keys, and indexes behind your endpoints."
      tocId="data-modeling-mobile-toc"
      diagramBase="/system-design/data-modeling/diagrams"
      headerExtra={
        <>
          <SiblingLessonCard
            href="/system-design/api-design/"
            eyebrow="Previous lesson · Sibling"
            title="← API Design"
            detail="Access patterns come from endpoints — revisit the API shapes that drive this schema."
            icon="🔌"
          />
          <SiblingLessonCard
            href="/system-design/db-indexing/"
            eyebrow="Next lesson · Sibling"
            title="Database Indexing →"
            detail="B-trees, LSM trees, composite and covering indexes — the deep dive behind topic 08."
            icon="🌲"
          />
        </>
      }
    />
  );
}
