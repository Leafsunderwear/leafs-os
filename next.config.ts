import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The AI Studio reads its seed files (logo, product photos, fallback font) from disk at runtime.
  outputFileTracingIncludes: {
    "/api/studio/**": ["./studio-seed/**"],
    "/studio/**": ["./studio-seed/**"],
  },
  experimental: {
    // Keep visited pages in the browser's router cache for 30s, so going back and forth is instant.
    // Every save calls revalidatePath, which clears this cache for the affected pages.
    staleTimes: { dynamic: 30, static: 180 },
  },
};

export default nextConfig;
