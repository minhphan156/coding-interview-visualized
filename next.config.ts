import type { NextConfig } from "next";

// GitHub Pages deployment (see SETUP.md):
// The Actions workflow sets GITHUB_PAGES=true, which switches the build
// to a static export. Local dev keeps running at the root path with no
// static-export constraints.
//
// On Pages, a project site is served from /<repo-name>/, so basePath is
// derived from GITHUB_REPOSITORY (set automatically by GitHub Actions)
// — a fork under a different repo name gets the right path with no edits.
// A repo named <owner>.github.io is served from the root, so it needs
// no basePath.
const isGitHubPages = process.env.GITHUB_PAGES === "true";
const repoName = process.env.GITHUB_REPOSITORY?.split("/")[1] ?? "coding-interview-visualized";
const basePath = repoName.endsWith(".github.io") ? "" : `/${repoName}`;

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

const nextConfig: NextConfig = isGitHubPages
  ? {
      env: { NEXT_PUBLIC_GALLERY_BASE_PATH: basePath },
      output: "export",
      basePath,
      trailingSlash: true,
      images: { unoptimized: true },
      ...cssRule,
    }
  : {
      env: { NEXT_PUBLIC_GALLERY_BASE_PATH: "" },
      cacheComponents: true,
      partialPrefetching: true,
      allowedDevOrigins: ["127.0.0.1"],
      ...cssRule,
    };

export default nextConfig;
