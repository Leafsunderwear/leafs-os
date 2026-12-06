import { NextResponse } from "next/server";
import { z } from "zod/v3";
import sharp from "sharp";
import { brandSettings, productRefs, read, readAssetBuffer } from "@/lib/studio/server/store";
import { claudeConfigured, generateConcepts } from "@/lib/studio/server/providers/claude";
import { BRAND_RULES } from "@/lib/studio/shared/brand";
import { PRODUCTS } from "@/lib/studio/shared/catalog";
import { studio } from "@/lib/studio/server/guard";

export const runtime = "nodejs";
export const maxDuration = 120;

const Body = z.object({
  direction: z.string().max(2000).default(""),
  product_ids: z.array(z.string()).default([]),
  reference_ad_asset_id: z.string().optional(),
  count: z.number().int().min(1).max(6).default(3),
  style: z.enum(["any", "studio", "lifestyle"]).default("any"),
  language: z.enum(["nl", "en"]).default("nl"),
  fixed: z.object({ headline: z.string().optional(), proof_line: z.string().optional(), subline: z.string().optional(), cta: z.string().optional() }).default({}),
});

export async function POST(req: Request) {
  if (!claudeConfigured()) {
    return NextResponse.json({ error: "AI ideas need the Claude API. ANTHROPIC_API_KEY is not set on the server (Vercel → Settings → Environment Variables)." }, { status: 400 });
  }
  const parsed = Body.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  const b = parsed.data;
  return studio({ assetIds: b.reference_ad_asset_id ? [b.reference_ad_asset_id] : [] }, async () => {
  const ref = b.reference_ad_asset_id && read().assets[b.reference_ad_asset_id] ? await readAssetBuffer(b.reference_ad_asset_id) : undefined;
  const prodAsset = productRefs(b.product_ids, 1)[0];
  const prod = prodAsset ? await sharp(await readAssetBuffer(prodAsset.id)).png().toBuffer() : undefined;
  try {
    const concepts = await generateConcepts(
      {
        direction: b.direction,
        products: b.product_ids.map((id) => PRODUCTS.find((p) => p.id === id)?.label ?? id),
        count: b.count,
        stylePref: b.style,
        claims: brandSettings().approvedClaims,
        voiceRules: BRAND_RULES.filter((r) => r.group === "Voice & Tone" && r.status === "confirmed").map((r) => r.rule),
        fixed: b.fixed,
        language: b.language,
      },
      ref,
      prod,
    );
    return NextResponse.json({ concepts });
  } catch (e) {
    return NextResponse.json({ error: `Could not create ideas: ${(e as Error).message.slice(0, 300)}` }, { status: 502 });
  }
  });
}
