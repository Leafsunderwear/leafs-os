import { NextResponse } from "next/server";
import { z } from "zod/v3";
import { brandSettings, saveBrandSettings } from "@/lib/studio/server/store";
import { studio } from "@/lib/studio/server/guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return studio({}, async () => NextResponse.json(brandSettings()));
}

const Body = z.object({ approvedClaims: z.array(z.string().trim().min(1).max(160)).max(40) });

export async function PUT(req: Request) {
  const parsed = Body.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: "Invalid claims" }, { status: 400 });
  return studio({}, async () => {
    await saveBrandSettings({ ...brandSettings(), approvedClaims: parsed.data.approvedClaims });
    return NextResponse.json({ ok: true });
  });
}
