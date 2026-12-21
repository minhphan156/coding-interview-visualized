"use client";

import { StudyShell } from "@/components/study-shell";
import { SiblingLessonCard } from "@/components/sibling-lesson-card";
import { shardingSections } from "@/lib/sharding/sections";

export function ShardingShell() {
  return (
    <StudyShell
      sections={shardingSections}
      title="Sharding"
      sourceLabel="Hello Interview — Sharding"
      sourceHref="https://www.hellointerview.com/learn/courses/system-design/lesson/thinking-in-scale/sharding"
      intro="Split data across machines — only after the math says one database is the ceiling."
      tocId="sharding-mobile-toc"
      diagramBase="/system-design/sharding/diagrams"
      headerExtra={
        <>
          <SiblingLessonCard
            href="/system-design/db-indexing/"
            eyebrow="Previous lesson · Sibling"
            title="← Database Indexing"
            detail="Indexes make one machine fast — this page is what happens when one machine is no longer enough."
            icon="🌲"
          />
          <SiblingLessonCard
            href="/system-design/sharding/simulator/"
            eyebrow="Next lesson · Sibling"
            title="Sharding simulator →"
            detail="Pick a shard key, break routing, scatter-gather, reshard, and run a saga — with real counts."
            icon="📱"
          />
          <SiblingLessonCard
            href="/system-design/caching/"
            eyebrow="Next lesson · Sibling"
            title="Caching →"
            detail="The other scale lever: memory in front of disk, with patterns, eviction, and failure modes."
            icon="⚡"
          />
        </>
      }
    />
  );
}
