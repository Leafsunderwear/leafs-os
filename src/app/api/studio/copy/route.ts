import { NextResponse } from "next/server";
import { z } from "zod/v3";
import { brandSettings, read, readAssetBuffer } from "@/lib/studio/server/store";
import { claudeConfigured, writeAdCopy } from "@/lib/studio/server/providers/claude";
import { BRAND_RULES } from "@/lib/studio/shared/brand";
import { PRODUCTS } from "@/lib/studio/shared/catalog";
import { studio } from "@/lib/studio/server/guard";

export const runtime = "nodejs";

const F = z.enum(["headline", "proof_line", "subline", "cta"]);
const Body = z.object({
  fields: z.array(F).min(1),
  current: z.object({ headline: z.string().default(""), proof_line: z.string().default(""), subline: z.string().default(""), cta: z.string().default("") }),
  product_ids: z.array(z.string()).default([]),
  product_count: z.number().int().default(1),
  direction: z.string().max(2000).default(""),
  language: z.enum(["nl", "en"]).default("nl"),
  style: z.enum(["studio", "lifestyle"]).default("studio"),
  scene: z.string().max(600).default(""),
  reference_ad_asset_id: z.string().optional(),
});

export async function POST(req: Request) {
  if (!claudeConfigured()) return NextResponse.json({ error: "AI copy needs ANTHROPIC_API_KEY on the server (Vercel → Settings → Environment Variables)." }, { status: 400 });
  const parsed = Body.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  const b = parsed.data;
  return studio({ assetIds: b.reference_ad_asset_id ? [b.reference_ad_asset_id] : [] }, async () => {
  try {
    const copy = await writeAdCopy({
      fields: b.fields,
      current: b.current,
      products: b.product_count > 0 ? b.product_ids.map((id) => PRODUCTS.find((p) => p.id === id)?.label ?? id) : [],
      direction: b.direction,
      claims: brandSettings().approvedClaims,
      voiceRules: BRAND_RULES.filter((r) => r.group === "Voice & Tone" && r.status === "confirmed").map((r) => r.rule),
      language: b.language,
      style: b.style,
      scene: b.scene,
      referenceAd: b.reference_ad_asset_id && read().assets[b.reference_ad_asset_id] ? await readAssetBuffer(b.reference_ad_asset_id) : undefined,
    });
    return NextResponse.json({ copy });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message.slice(0, 300) }, { status: 502 });
  }
  });
}
