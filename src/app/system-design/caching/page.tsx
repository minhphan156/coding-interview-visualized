import type { Metadata } from "next";
import { CachingShell } from "./shell";

export const metadata: Metadata = {
  title: "Caching — System Design study",
};

export default function CachingStudyPage() {
  return <CachingShell />;
}
