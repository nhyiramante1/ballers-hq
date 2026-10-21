import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@campus-ball/shared", "@campus-ball/db"],
  // Shirt paths are selected at runtime. Bundle every reviewed kit for this Node route,
  // rather than relying on the tracer to infer the interpolated colour filename.
  outputFileTracingIncludes: {
    '/api/og/match/*': ['./assets/result-card/jersey/*.webp'],
    '/api/og/match/*/podium': ['./assets/result-card/jersey/*.webp', './assets/result-card/Inter-Bold.ttf', './assets/result-card/app-icon.png'],
    '/api/og/match/*/team-of-the-game': ['./assets/result-card/jersey/*.webp', './assets/result-card/Inter-Bold.ttf', './assets/result-card/pitch-turf-*.webp'],
  },
  async headers() {
    return [{
      source: "/app/service-worker.js",
      headers: [{ key: "Cache-Control", value: "no-cache, max-age=0, must-revalidate" }],
    }];
  },
  /**
   * **The app's web build lives at /app (owner, 2026-10-05, web app phase 1).** The build step exports it
   * into `public/app`, whose hashed scripts and assets are served as plain files. Every other `/app/...`
   * path is one of the app's own screens, so it gets the app's single page and the app's router takes it
   * from there. These run after the filesystem check, so real files under `/app` always win.
   */
  async rewrites() {
    return [
      { source: "/app", destination: "/app/index.html" },
      { source: "/app/:path*", destination: "/app/index.html" },
    ];
  },
};

export default nextConfig;
