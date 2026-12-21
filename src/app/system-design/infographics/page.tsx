import type { Metadata } from "next";
import { InfographicGallery } from "@/components/infographic-gallery";
import { infographics } from "@/lib/infographics";

export const metadata: Metadata = { title: "System design infographics | Coding Interview Visualized" };

export default function InfographicsPage() {
  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
      <h1 className=" text-3xl font-semibold tracking-tight sm:text-4xl">System design infographics</h1>
      <p className="mt-3 text-muted-foreground">Flip through visual explanations and review the key ideas.</p>
      <InfographicGallery entries={infographics} basePath={process.env.NEXT_PUBLIC_GALLERY_BASE_PATH ?? ""} />
    </main>
  );
}
