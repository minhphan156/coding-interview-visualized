import type { Metadata } from "next";
import { DbIndexingSimulatorHub } from "@/components/db-indexing-simulator";

export const metadata: Metadata = {
  title: "DB Indexing Simulator — System Design study",
};

export default function DbIndexingSimulatorPage() {
  return <DbIndexingSimulatorHub />;
}
