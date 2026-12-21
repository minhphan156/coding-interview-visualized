import type { Metadata } from "next";
import { ApiDesignShell } from "./shell";

export const metadata: Metadata = {
  title: "API Design — System Design study",
};

export default function ApiDesignStudyPage() {
  return <ApiDesignShell />;
}
