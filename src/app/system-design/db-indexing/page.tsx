import type { Metadata } from "next";
import { DbIndexingShell } from "./shell";

export const metadata: Metadata = {
  title: "Database Indexing — System Design study",
};

export default function DbIndexingStudyPage() {
  return <DbIndexingShell />;
}
