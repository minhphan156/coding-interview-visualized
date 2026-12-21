import type { Metadata } from "next";
import { ShardingSimulatorHub } from "@/components/sharding-simulator";

export const metadata: Metadata = {
  title: "Sharding Simulator — System Design study",
};

export default function ShardingSimulatorPage() {
  return <ShardingSimulatorHub />;
}
