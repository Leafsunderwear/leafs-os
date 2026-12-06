import { NextResponse } from "next/server";
import { read, readAssetBuffer } from "@/lib/studio/server/store";
import { studio } from "@/lib/studio/server/guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return studio({}, async () => {
  const f = Object.values(read().assets)
    .filter((a) => a.kind === "brand_font")
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  if (!f) return new NextResponse(null, { status: 404 });
  const buf = await readAssetBuffer(f.id);
  return new NextResponse(new Uint8Array(buf), { headers: { "Content-Type": f.mime, "Cache-Control": "private, max-age=3600" } });
  });
}
