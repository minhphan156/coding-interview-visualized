import type { NextConfig } from "next";

// Local-only config. GitHub Pages deployment was removed 2026-12-31.
// The app runs at the root path; no static-export or basePath needed.
const cssRule = {
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

const nextConfig: NextConfig = {
  env: { NEXT_PUBLIC_GALLERY_BASE_PATH: "" },
  cacheComponents: true,
  partialPrefetching: true,
  allowedDevOrigins: ["127.0.0.1"],
  ...cssRule,
};

export default nextConfig;
