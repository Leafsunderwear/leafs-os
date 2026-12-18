import { NextResponse } from "next/server";
import sharp from "sharp";
import { z } from "zod/v3";
import { adoptUploadedFile, currentScopeClient, read, saveAsset, STUDIO_BUCKET } from "@/lib/studio/server/store";
import { studio } from "@/lib/studio/server/guard";
import { getSession } from "@/lib/session";
import { syncLibraryProductPhotos } from "@/lib/studio/server/library-sync";
import type { AssetKind } from "@/lib/studio/shared/models";

export const runtime = "nodejs";
export const maxDuration = 60;

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif", "image/svg+xml", "image/avif", "image/tiff"];
const FONT_EXT = [".ttf", ".otf"];

export async function GET(req: Request) {
  const kind = new URL(req.url).searchParams.get("kind");
  const brandKind = kind && ["product_ref", "brand_logo", "brand_font"].includes(kind);
  return studio({ library: !brandKind }, async () => {
    if (kind === "product_ref") await syncLibraryProductPhotos().catch(() => undefined);
    const assets = Object.values(read().assets)
      .filter((a) => !a.archived && (kind ? a.kind === kind : a.kind !== "intermediate" && a.kind !== "mask"))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return NextResponse.json(assets);
  });
}

const Register = z.object({
  path: z.string().regex(/^uploads\/[a-z0-9-]{36}-[\w.\-]{1,140}$/),
  name: z.string().min(1).max(200),
  type: z.string().max(100).default(""),
  kind: z.enum(["upload", "mask", "brand_logo", "brand_font", "product_ref"]).default("upload"),
  logoVariant: z.enum(["on_light", "on_dark"]).optional(),
  projectId: z.string().max(40).optional(),
  productId: z.string().max(60).optional(),
});

/**
 * The browser uploads the raw file straight to storage (no 4.5 MB request limit), then calls this
 * to validate it, convert HEIC/SVG, and register it as an asset. The raw upload is removed afterwards.
 */
export async function POST(req: Request) {
  const parsed = Register.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: "Invalid upload" }, { status: 400 });
  const { path: rawPath, name, type, kind, logoVariant, projectId, productId } = parsed.data;
  // Brand files (logo, font, product references) change every creative: brand maintainers only.
  if (["brand_font", "brand_logo", "product_ref"].includes(kind) && !(await getSession()).access.canAnywhere("assets.write")) {
    return NextResponse.json({ error: "Only brand maintainers can change logos, fonts and product photos. Add them in Assets." }, { status: 403 });
  }
  return studio({}, async () => {
    const cleanup = () => currentScopeClient().storage.from(STUDIO_BUCKET).remove([rawPath]);
    const buf = await adoptUploadedFile(rawPath);
    const ext = name.slice(name.lastIndexOf(".")).toLowerCase();

    if (kind === "brand_font") {
      if (!FONT_EXT.includes(ext)) { await cleanup(); return NextResponse.json({ error: "Upload a .ttf or .otf font file" }, { status: 415 }); }
      const a = await saveAsset(buf, { kind: kind as AssetKind, filename: name, mime: "font/" + ext.slice(1) });
      await cleanup();
      return NextResponse.json(a);
    }
    if (type.startsWith("video/")) { await cleanup(); return NextResponse.json({ error: "Video editing arrives later. Upload an image for now." }, { status: 415 }); }
    if (type && !IMAGE_TYPES.includes(type)) { await cleanup(); return NextResponse.json({ error: `Unsupported file type ${type}. Use JPG, PNG, WebP, HEIC or SVG.` }, { status: 415 }); }

    let stored = buf;
    let storedName = name;
    let mime = type || "image/png";
    let width: number | undefined;
    let height: number | undefined;
    try {
      const isSvg = mime === "image/svg+xml" || ext === ".svg";
      if (isSvg || mime === "image/heic" || mime === "image/heif" || ext === ".heic") {
        stored = await sharp(buf, { density: isSvg ? 600 : undefined }).png().toBuffer();
        storedName = name.replace(/\.[^.]+$/, "") + ".png";
        mime = "image/png";
      }
      const m = await sharp(stored).metadata();
      width = m.width;
      height = m.height;
      if (!width || !height) throw new Error("no dimensions");
    } catch {
      await cleanup();
      return NextResponse.json({ error: "Could not read this image. Try exporting it as PNG or JPG." }, { status: 415 });
    }
    if (kind === "product_ref" && !productId) { await cleanup(); return NextResponse.json({ error: "productId is required" }, { status: 400 }); }
    const a = await saveAsset(stored, {
      kind: kind as AssetKind,
      filename: storedName,
      mime,
      width,
      height,
      logoVariant: kind === "brand_logo" ? logoVariant : undefined,
      projectId,
      productIds: productId ? [productId] : undefined,
    });
    await cleanup();
    return NextResponse.json(a);
  });
}
