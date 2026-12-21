import type { Metadata } from "next";
import { CachingSimulatorHub } from "@/components/caching-simulator";

export const metadata: Metadata = {
  title: "Caching Simulator — System Design study",
};

export default function CachingSimulatorPage() {
  return <CachingSimulatorHub />;
}
