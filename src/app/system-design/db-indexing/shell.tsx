"use client";

import { StudyShell } from "@/components/study-shell";
import { SiblingLessonCard } from "@/components/sibling-lesson-card";
import { dbIndexingSections } from "@/lib/db-indexing/sections";

export function DbIndexingShell() {
  return (
    <StudyShell
      sections={dbIndexingSections}
      title="Database Indexing"
      sourceLabel="Hello Interview — Database Indexing"
      sourceHref="https://www.hellointerview.com/learn/courses/system-design/lesson/foundations/db-indexing"
      intro="B-trees, LSM trees, and the index behind every hot query."
      tocId="db-indexing-mobile-toc"
      diagramBase="/system-design/db-indexing/diagrams"
      headerExtra={
        <>
          <SiblingLessonCard
            href="/system-design/db-indexing/simulator/"
            eyebrow="Simulator · 5 scenarios"
            title="▶ Run the queries, count the pages"
            detail="Seq scan vs B-tree, composite prefixes, covering scans, write cost, index picker — predict, run, watch the page counter."
            icon="⚡"
          />
          <SiblingLessonCard
            href="/system-design/data-modeling/"
            eyebrow="Previous lesson · Sibling"
            title="← Data Modeling"
            detail="Tables, keys, and access patterns first — this page is the deep dive on the indexes behind them."
            icon="🗄️"
          />
          <SiblingLessonCard
            href="/system-design/sharding/"
            eyebrow="Next lesson · Sibling"
            title="Sharding →"
            detail="When one machine hits its ceiling: shard keys, hot spots, and scatter-gather."
            icon="🧩"
          />
        </>
      }
    />
  );
}
