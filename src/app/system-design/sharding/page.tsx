import type { Metadata } from "next";
import { ShardingShell } from "./shell";

export const metadata: Metadata = {
  title: "Sharding — System Design study",
};

export default function ShardingStudyPage() {
  return <ShardingShell />;
}
