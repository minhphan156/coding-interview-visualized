import type { Metadata } from "next";
import Link from "next/link";
import { InfographicGallery } from "@/components/infographic-gallery";
import { infographics } from "@/lib/infographics";

export const metadata: Metadata = { title: "System design infographics | Coding Interview Visualized" };

export default function InfographicsPage() {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6 sm:py-14">
      <Link href="/" className="text-sm text-violet-300 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4">← Problem library</Link>
      <h1 className="mt-6 text-3xl font-semibold tracking-tight sm:text-4xl">System design infographics</h1>
      <p className="mt-3 text-muted-foreground">Flip through visual explanations and review the key ideas.</p>
      <InfographicGallery entries={infographics} basePath={process.env.NEXT_PUBLIC_GALLERY_BASE_PATH ?? ""} />
    </main>
  );
}
