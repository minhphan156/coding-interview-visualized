import type { Metadata } from "next";
import { StoragePersist } from "@/components/storage-persist";

// S8: PWA manifest for the consolidated System Design session.
export const metadata: Metadata = {
  manifest: "/system-design/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "System Design",
    statusBarStyle: "default",
  },
};

export default function SystemDesignLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <link rel="apple-touch-icon" href="/system-design/apple-touch-icon.png" />
      <meta name="apple-mobile-web-app-capable" content="yes" />
      <meta name="apple-mobile-web-app-status-bar-style" content="default" />
      <meta name="apple-mobile-web-app-title" content="System Design" />
      <StoragePersist />
      {children}
    </>
  );
}