import type { Metadata } from "next";
import { SimulatorHub } from "@/components/simulator-hub";
import "./workspace.css";

export const metadata: Metadata = {
  title: "API Simulator — System Design study",
};

export default function ApiSimulatorPage() {
  return <SimulatorHub />;
}
