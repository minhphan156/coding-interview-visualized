import type { Metadata } from "next";
import { NetworkingStudy } from "@/components/networking-study";

export const metadata: Metadata = {
  title: "System design quiz — Coding Interview Visualized",
  description:
    "One consolidated Duolingo-style session: networking lessons plus 120 system-design flash cards, unified progress, streak, Daily Quest, and review queue.",
};

export default function SystemDesignPage() {
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-10 sm:px-6 sm:py-14">
      <NetworkingStudy />
    </main>
  );
}