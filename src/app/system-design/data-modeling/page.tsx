import type { Metadata } from "next";
import { DataModelingShell } from "./shell";

export const metadata: Metadata = {
  title: "Data Modeling — System Design study",
};

export default function DataModelingStudyPage() {
  return <DataModelingShell />;
}
