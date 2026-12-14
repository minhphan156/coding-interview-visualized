import type { Metadata } from "next";
import { StoragePersist } from "@/components/storage-persist";

// S8: PWA manifest for the consolidated System Design session.
// Hrefs must be basePath-aware ABSOLUTE paths: relative hrefs resolve
// against each page URL, so they break on subroutes
// (/system-design/flash-cards/manifest.webmanifest -> 404; F19-F22).
// NEXT_PUBLIC_GALLERY_BASE_PATH is set in next.config.ts to the Pages
// basePath ("/coding-interview-visualized") or "" locally. The
// manifest's own URLs stay relative (resolved against manifest URL).
const basePath = process.env.NEXT_PUBLIC_GALLERY_BASE_PATH ?? "";

export const metadata: Metadata = {
  manifest: `${basePath}/system-design/manifest.webmanifest`,
  appleWebApp: {
    capable: true,
    title: "System Design",
    statusBarStyle: "default",
  },
};

export default function SystemDesignLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <link rel="apple-touch-icon" href={`${basePath}/system-design/apple-touch-icon.png`} />
      <meta name="apple-mobile-web-app-capable" content="yes" />
      <meta name="apple-mobile-web-app-status-bar-style" content="default" />
      <meta name="apple-mobile-web-app-title" content="System Design" />
      <StoragePersist />
      {children}
    </>
  );
}
