import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The AI Studio reads its seed files (logo, product photos, fallback font) from disk at runtime.
  outputFileTracingIncludes: {
    "/api/studio/**": ["./studio-seed/**"],
    "/studio/**": ["./studio-seed/**"],
    "/assets": ["./studio-seed/**"],
    // Department hub pages imported from Notion (feedback 16 Dec).
    "/operations": ["./content/departments/**"],
    "/operations/**": ["./content/departments/**"],
  },
  // Products and brand rules moved from the AI Studio to the company Asset Library (feedback 14 Dec).
  async redirects() {
    return [
      { source: "/studio/products", destination: "/assets?s=products", permanent: false },
      { source: "/studio/brandbook", destination: "/assets?s=brand", permanent: false },
      { source: "/m/assets", destination: "/assets", permanent: false },
    ];
  },
  experimental: {
    // Keep visited pages in the browser's router cache for 30s, so going back and forth is instant.
    // Every save calls revalidatePath, which clears this cache for the affected pages.
    staleTimes: { dynamic: 30, static: 180 },
  },
};

export default nextConfig;
