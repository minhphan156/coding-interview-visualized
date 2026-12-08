import type { NextConfig } from "next";

// GitHub Pages serves this repo as a project site at
// https://minhphan156.github.io/coding-interview-visualized/
// The Actions workflow sets GITHUB_PAGES=true so local dev keeps
// running at the root path with no static-export constraints.
const isGitHubPages = process.env.GITHUB_PAGES === "true";

const nextConfig: NextConfig = isGitHubPages
  ? {
      output: "export",
      basePath: "/coding-interview-visualized",
      trailingSlash: true,
      images: { unoptimized: true },
      turbopack: {
        rules: {
          "*.css": {
            loaders: ["@tailwindcss/turbopack"],
            as: "*.css",
          },
        },
      },
    }
  : {
      cacheComponents: true,
      partialPrefetching: true,
      allowedDevOrigins: ["127.0.0.1"],
      turbopack: {
        rules: {
          "*.css": {
            loaders: ["@tailwindcss/turbopack"],
            as: "*.css",
          },
        },
      },
    };

export default nextConfig;
