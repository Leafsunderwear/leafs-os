import { NextResponse } from "next/server";
import { z } from "zod/v3";
import { brandSettings, saveBrandSettings } from "@/lib/studio/server/store";
import { studio } from "@/lib/studio/server/guard";
import { getSession } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return studio({}, async () => NextResponse.json(brandSettings()));
}

const Body = z.object({ approvedClaims: z.array(z.string().trim().min(1).max(160)).max(40) });

export async function PUT(req: Request) {
  const parsed = Body.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: "Invalid claims" }, { status: 400 });
  // Approved claims steer every ad: only brand maintainers change them, not every studio user.
  if (!(await getSession()).access.canAnywhere("assets.write")) return NextResponse.json({ error: "Only brand maintainers can change approved claims." }, { status: 403 });
  return studio({}, async () => {
    await saveBrandSettings({ ...brandSettings(), approvedClaims: parsed.data.approvedClaims });
    return NextResponse.json({ ok: true });
  });
}
