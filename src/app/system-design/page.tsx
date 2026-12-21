import type { Metadata } from "next";
import Link from "next/link";
import { NetworkingStudy } from "@/components/networking-study";

export const metadata: Metadata = {
  title: "System design quiz — Coding Interview Visualized",
  description:
    "One consolidated Duolingo-style session: networking lessons plus 146 system-design flash cards, unified progress, streak, Daily Quest, and review queue.",
};

export default function SystemDesignPage() {
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-10 sm:px-6 sm:py-14">
      <p className="mb-6">
        <Link
          href="/system-design/api-design"
          className="text-sm text-violet-300 underline underline-offset-4 hover:text-violet-200 focus-visible:outline-2 focus-visible:outline-offset-4"
        >
          API Design study notes →
        </Link>
      </p>
      <NetworkingStudy />
    </main>
  );
}