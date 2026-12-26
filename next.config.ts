import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Playwright sets this only for its local, isolated `next dev` server so it
  // never shares `.next/dev/lock` or caches with an interactive dev session.
  distDir: process.env.TWIGGY_NEXT_DIST_DIR ?? ".next",
  allowedDevOrigins: ["10.212.22.102"],
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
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
