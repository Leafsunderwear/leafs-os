import { NextResponse } from "next/server";
import { read } from "@/lib/studio/server/store";
import { falConfigured } from "@/lib/studio/server/providers/fal";
import { claudeConfigured } from "@/lib/studio/server/providers/claude";
import { studio } from "@/lib/studio/server/guard";
import type { ProviderStatus } from "@/lib/studio/shared/models";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return studio({}, async () => {
  const assets = Object.values(read().assets);
  const s: ProviderStatus = {
    fal: falConfigured(),
    claude: claudeConfigured(),
    logo: {
      on_light: assets.some((a) => a.kind === "brand_logo" && !a.archived && a.logoVariant === "on_light"),
      on_dark: assets.some((a) => a.kind === "brand_logo" && !a.archived && a.logoVariant === "on_dark"),
    },
    font: assets.some((a) => a.kind === "brand_font"),
  };
  return NextResponse.json(s);
  });
}
