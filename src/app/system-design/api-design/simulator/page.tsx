import type { Metadata } from "next";
import { ApiSimulator } from "@/components/api-simulator";

export const metadata: Metadata = {
  title: "API Simulator — System Design study",
};

export default function ApiSimulatorPage() {
  return <ApiSimulator />;
}
