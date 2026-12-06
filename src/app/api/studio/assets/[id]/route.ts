import { NextResponse } from "next/server";
import sharp from "sharp";
import { mutate, read, readAssetBuffer } from "@/lib/studio/server/store";
import { studio } from "@/lib/studio/server/guard";

export const runtime = "nodejs";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return studio({ assetIds: [id] }, async () => {
  const a = read().assets[id];
  if (!a) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const url = new URL(req.url);
  let buf: Buffer = await readAssetBuffer(id);
  let mime = a.mime;
  const w = Number(url.searchParams.get("w"));
  if (w && a.mime.startsWith("image/")) {
    buf = await sharp(buf).resize({ width: w, withoutEnlargement: true }).webp({ quality: 80 }).toBuffer();
    mime = "image/webp";
  }
  const fmt = url.searchParams.get("format");
  let filename = a.filename;
  if (fmt && ["png", "jpg", "webp"].includes(fmt) && a.mime.startsWith("image/")) {
    const s = sharp(buf);
    buf = fmt === "jpg" ? await s.flatten({ background: "#ffffff" }).jpeg({ quality: 90, mozjpeg: true }).toBuffer() : fmt === "webp" ? await s.webp({ quality: 88 }).toBuffer() : await s.png().toBuffer();
    mime = fmt === "jpg" ? "image/jpeg" : `image/${fmt}`;
    filename = a.filename.replace(/\.[^.]+$/, "") + "." + fmt;
  }
  const headers: Record<string, string> = { "Content-Type": mime, "Cache-Control": "private, max-age=31536000, immutable" };
  if (url.searchParams.get("download")) headers["Content-Disposition"] = `attachment; filename="${filename}"`;
  return new NextResponse(new Uint8Array(buf), { headers });
  });
}

/** Archive / restore an asset (files are never deleted). */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = (await req.json()) as { archived?: boolean };
  return studio({ assetIds: [id] }, async () => {
  const ok = await mutate((db) => {
    const a = db.assets[id];
    if (!a || !["product_ref", "brand_logo", "brand_font", "upload"].includes(a.kind)) return false;
    a.archived = !!body.archived;
    return true;
  });
  return ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "Not found" }, { status: 404 });
  });
}
