import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { AppShell } from "@/components/app-shell";
import { DataImport } from "@/components/data-import";
import { problems } from "@/problems";
import "./globals.css";

const PROBLEM_CONCEPTS = problems.map(({ slug, title }) => ({ slug, title, kind: "problem" as const }));

const geistSans = Geist({
  variable: "--font-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Coding Interview Visualized",
  description: "Animated, line-by-line walkthroughs of coding interview solutions for learning and memorization.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`dark ${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col bg-[radial-gradient(ellipse_at_top,oklch(0.25_0.05_290/0.35),transparent_60%)]">
        <DataImport />
        <AppShell concepts={PROBLEM_CONCEPTS}>{children}</AppShell>
      </body>
    </html>
  );
}
