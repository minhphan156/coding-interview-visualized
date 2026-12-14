import type { Metadata } from "next";
import { StoragePersist } from "@/components/storage-persist";

// S8: PWA manifest for the consolidated System Design session.
// Paths are basePath-aware: Next.js prepends the configured basePath to
// link[rel=manifest] hrefs, and the manifest's own URLs are relative
// (resolved against the manifest URL), so everything works under
// /<repo>/ on GitHub Pages and at the root locally.
export const metadata: Metadata = {
  manifest: "system-design/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "System Design",
    statusBarStyle: "default",
  },
};

export default function SystemDesignLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <link rel="apple-touch-icon" href="apple-touch-icon.png" />
      <meta name="apple-mobile-web-app-capable" content="yes" />
      <meta name="apple-mobile-web-app-status-bar-style" content="default" />
      <meta name="apple-mobile-web-app-title" content="System Design" />
      <StoragePersist />
      {children}
    </>
  );
}