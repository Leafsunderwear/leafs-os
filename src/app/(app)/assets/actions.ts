"use server";

import fsSync from "node:fs";
import path from "node:path";
import { revalidatePath } from "next/cache";
import sharp from "sharp";
import { z } from "zod";
import { AI_KINDS, LIBRARY_BUCKET, logoVariant, type AssetKind } from "@/lib/assets";
import { isPreview } from "@/lib/env";
import { listProductImages, shopifyConfigured } from "@/lib/integrations/shopify";
import { getSession } from "@/lib/session";
import { mutate, read, saveAsset, withStore } from "@/lib/studio/server/store";
import { createClient } from "@/lib/supabase/server";

export interface Result { ok: boolean; message: string }
const PREVIEW: Result = { ok: false, message: "Preview mode: nothing is saved." };

const kind = z.enum(["logo", "font", "brandbook", "product_photo", "lifestyle", "design", "document", "other"]);
const productKey = z.union([z.literal(""), z.null(), z.string().regex(/^[a-z0-9_]{2,40}$/)]).transform((v) => v || null);
const tags = z.array(z.string().trim().toLowerCase().max(40)).max(20).default([]);

async function writer() {
  const session = await getSession();
  if (!session.access.canAnywhere("assets.write")) throw new Error("Only people who maintain the Asset Library can change it.");
  return session;
}

const refresh = () => { revalidatePath("/assets"); };

/** Reads width/height of an image; other files return nulls. */
async function dimensions(buf: Buffer, mime: string) {
  if (!mime.startsWith("image/") || mime === "image/svg+xml") return { width: null, height: null };
  try {
    const m = await sharp(buf).metadata();
    return { width: m.width ?? null, height: m.height ?? null };
  } catch {
    return { width: null, height: null };
  }
}

// ---- AI Studio bridge ----------------------------------------------------------------------------
// The studio keeps its own copy of every file it uses (its engine reads from its own bucket).
// Turning "Use in AI Studio" on copies the file in once; turning it off archives the studio copy.

type Row = { id: string; title: string; kind: AssetKind; product_key: string | null; tags: string[]; storage_path: string; mime: string; width: number | null; height: number | null; studio_asset_id: string | null };

async function toStudio(row: Row, on: boolean): Promise<string | null> {
  const session = await getSession();
  if (!session.access.canAnywhere("studio.use")) return row.studio_asset_id; // stays marked; linked when someone with studio access saves it
  const supabase = await createClient();
  return withStore({ assetIds: row.studio_asset_id ? [row.studio_asset_id] : [] }, async () => {
    const existing = row.studio_asset_id ? read().assets[row.studio_asset_id] : undefined;
    if (existing) {
      await mutate((db) => { db.assets[existing.id] = { ...existing, archived: !on, productIds: row.product_key ? [row.product_key] : existing.productIds }; });
      return existing.id;
    }
    if (!on) return null;
    const { data, error } = await supabase.storage.from(LIBRARY_BUCKET).download(row.storage_path);
    if (error || !data) throw new Error("The file could not be read from the library.");
    const buf = Buffer.from(await data.arrayBuffer());
    const filename = path.basename(row.storage_path);
    const studioKind = row.kind === "logo" ? "brand_logo" : row.kind === "font" ? "brand_font" : "product_ref";
    const a = await saveAsset(buf, {
      kind: studioKind, filename, mime: row.mime, width: row.width ?? undefined, height: row.height ?? undefined,
      tags: ["from_library", ...row.tags],
      ...(studioKind === "product_ref" && row.product_key ? { productIds: [row.product_key] } : {}),
      ...(studioKind === "brand_logo" ? { logoVariant: logoVariant(row.tags) } : {}),
    });
    return a.id;
  });
}

async function syncAi(id: string, on: boolean): Promise<Result | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("library_assets").select("id, title, kind, product_key, tags, storage_path, mime, width, height, studio_asset_id").eq("id", id).maybeSingle();
  const row = data as Row | null;
  if (!row) return { ok: false, message: "File not found." };
  if (on && !AI_KINDS.includes(row.kind)) return { ok: false, message: "Only logos, fonts and product photos can be used by the AI Studio." };
  if (on && row.kind === "product_photo" && !row.product_key) return { ok: false, message: "Pick which product this photo shows first, so the AI Studio knows when to use it." };
  const studioId = await toStudio(row, on);
  await supabase.from("library_assets").update({ use_in_ai: on, studio_asset_id: studioId }).eq("id", id);
  return null;
}

// ---- actions --------------------------------------------------------------------------------------

const registerSchema = z.object({
  storage_path: z.string().min(3).max(400),
  title: z.string().trim().min(1, "Give the file a name").max(200),
  kind,
  product_key: productKey,
  tags,
  mime: z.string().max(120),
  bytes: z.number().int().nonnegative(),
});

/** Called after the browser uploaded the file to the library bucket. */
export async function registerAsset(input: z.input<typeof registerSchema>): Promise<Result> {
  if (isPreview) return PREVIEW;
  try {
    await writer();
    const p = registerSchema.safeParse(input);
    if (!p.success) return { ok: false, message: p.error.issues[0].message };
    const supabase = await createClient();
    const { data: file } = await supabase.storage.from(LIBRARY_BUCKET).download(p.data.storage_path);
    if (!file) return { ok: false, message: "The upload could not be found. Try again." };
    const dim = await dimensions(Buffer.from(await file.arrayBuffer()), p.data.mime);
    const { data, error } = await supabase.from("library_assets").insert({ ...p.data, ...dim }).select("id").single();
    if (error) return { ok: false, message: error.message };
    // Logos, fonts and product photos with a product go to the AI Studio straight away.
    const autoAi = p.data.kind === "logo" || p.data.kind === "font" || (p.data.kind === "product_photo" && !!p.data.product_key);
    if (autoAi) await syncAi(data.id, true);
    refresh();
    return { ok: true, message: autoAi ? "Saved, and available in the AI Studio." : "Saved." };
  } catch (e) {
    return { ok: false, message: (e as Error).message };
  }
}

const updateSchema = z.object({ id: z.string().uuid(), title: z.string().trim().min(1).max(200), kind, product_key: productKey, tags, note: z.string().trim().max(1000).nullable().default(null) });

export async function updateAsset(input: z.input<typeof updateSchema>): Promise<Result> {
  if (isPreview) return PREVIEW;
  try {
    await writer();
    const p = updateSchema.safeParse(input);
    if (!p.success) return { ok: false, message: p.error.issues[0].message };
    const supabase = await createClient();
    const { id, ...fields } = p.data;
    const { data: before } = await supabase.from("library_assets").select("use_in_ai").eq("id", id).maybeSingle();
    const { error } = await supabase.from("library_assets").update(fields).eq("id", id);
    if (error) return { ok: false, message: error.message };
    // Keep the studio copy in line (e.g. product changed), or switch it off when the kind no longer fits.
    if (before?.use_in_ai) {
      const fits = AI_KINDS.includes(fields.kind) && (fields.kind !== "product_photo" || !!fields.product_key);
      const r = await syncAi(id, fits);
      if (r) return r;
    }
    refresh();
    return { ok: true, message: "Saved." };
  } catch (e) {
    return { ok: false, message: (e as Error).message };
  }
}

export async function setUseInAi(id: string, on: boolean): Promise<Result> {
  if (isPreview) return PREVIEW;
  try {
    await writer();
    const r = await syncAi(z.string().uuid().parse(id), on);
    if (r) return r;
    refresh();
    revalidatePath("/studio", "layout");
    return { ok: true, message: on ? "The AI Studio now uses this file." : "The AI Studio no longer uses this file." };
  } catch (e) {
    return { ok: false, message: (e as Error).message };
  }
}

export async function deleteAsset(id: string): Promise<Result> {
  if (isPreview) return PREVIEW;
  try {
    await writer();
    const supabase = await createClient();
    const { data } = await supabase.from("library_assets").select("storage_path, use_in_ai").eq("id", z.string().uuid().parse(id)).maybeSingle();
    if (!data) return { ok: false, message: "File not found." };
    if (data.use_in_ai) await syncAi(id, false);
    const { error } = await supabase.from("library_assets").delete().eq("id", id);
    if (error) return { ok: false, message: error.message };
    await supabase.storage.from(LIBRARY_BUCKET).remove([data.storage_path]);
    refresh();
    return { ok: true, message: "Removed." };
  } catch (e) {
    return { ok: false, message: (e as Error).message };
  }
}

const safeName = (s: string) => s.normalize("NFKD").replace(/[^\w.\-]+/g, "_").replace(/_+/g, "_").slice(-100);

/** Guesses the product key from a Shopify title or alt text ("black", "green"). */
function guessProduct(text: string): string | null {
  const t = text.toLowerCase();
  if (/\bblack|zwart/.test(t)) return "boxer_black";
  if (/\bgreen|groen/.test(t)) return "boxer_green";
  return null;
}

/** Imports every product photo from Shopify once (re-running only adds new photos). */
export async function importFromShopify(): Promise<Result> {
  if (isPreview) return PREVIEW;
  try {
    await writer();
    if (!shopifyConfigured()) return { ok: false, message: "Shopify is not connected yet." };
    const supabase = await createClient();
    const images = await listProductImages();
    const { data: have } = await supabase.from("library_assets").select("source_ref").eq("source", "shopify");
    const known = new Set((have ?? []).map((r) => r.source_ref));
    let added = 0;
    let failed = 0;
    for (const img of images) {
      if (known.has(img.mediaId)) continue;
      try {
        const res = await fetch(img.url, { cache: "no-store" });
        if (!res.ok) { failed++; continue; }
        const buf = Buffer.from(await res.arrayBuffer());
        const mime = res.headers.get("content-type")?.split(";")[0] || "image/jpeg";
        const name = safeName(path.basename(new URL(img.url).pathname) || "photo.jpg");
        const storage_path = `shopify/${crypto.randomUUID()}-${name}`;
        const up = await supabase.storage.from(LIBRARY_BUCKET).upload(storage_path, buf, { contentType: mime, upsert: false });
        if (up.error) { failed++; continue; }
        const product_key = guessProduct(`${img.productTitle} ${img.alt ?? ""}`);
        const { error } = await supabase.from("library_assets").insert({
          title: img.alt?.trim() || img.productTitle, kind: "product_photo", product_key, tags: ["shopify"],
          note: `From Shopify product "${img.productTitle}" (${img.productStatus.toLowerCase()}).`,
          storage_path, mime, bytes: buf.length, width: img.width, height: img.height, source: "shopify", source_ref: img.mediaId,
        });
        if (error) { failed++; await supabase.storage.from(LIBRARY_BUCKET).remove([storage_path]); continue; }
        added++;
      } catch {
        failed++;
      }
    }
    refresh();
    const base = images.length === 0 ? "No product photos found in Shopify." : `${added} new photo${added === 1 ? "" : "s"} imported from Shopify`;
    return { ok: failed === 0, message: `${base}${failed ? `, ${failed} could not be imported` : ""}. Switch on "Use in AI Studio" for the photos the AI should copy.` };
  } catch (e) {
    return { ok: false, message: (e as Error).message };
  }
}

/** First visit: put the brand files that ship with LEAFS OS (logos, product photos, font) into the library. */
export async function seedLibrary(): Promise<Result> {
  if (isPreview) return PREVIEW;
  try {
    await writer();
    const supabase = await createClient();
    const { count } = await supabase.from("library_assets").select("id", { count: "exact", head: true });
    if ((count ?? 0) > 0) return { ok: true, message: "The library already has files." };
    const dir = path.join(process.cwd(), "studio-seed");
    const files: { file: string; title: string; kind: AssetKind; product_key?: string; tags?: string[]; mime: string }[] = [
      { file: "brand/logo_black.png", title: "Logo — black (for light backgrounds)", kind: "logo", tags: ["on_light"], mime: "image/png" },
      { file: "brand/logo_white.png", title: "Logo — white (for dark backgrounds)", kind: "logo", tags: ["on_dark"], mime: "image/png" },
      { file: "products/boxer_black_on_model.jpg", title: "Boxer black — on model, front", kind: "product_photo", product_key: "boxer_black", tags: ["on_model", "front"], mime: "image/jpeg" },
      { file: "products/boxer_green_on_model.jpg", title: "Boxer green — on model, front", kind: "product_photo", product_key: "boxer_green", tags: ["on_model", "front"], mime: "image/jpeg" },
    ];
    // The AI Studio already has these files (its own seed): link to them instead of copying again.
    const session = await getSession();
    const studioIds = new Map<string, string>();
    if (session.access.canAnywhere("studio.use")) {
      await withStore({}, async () => {
        for (const a of Object.values(read().assets)) studioIds.set(a.filename, a.id);
      });
    }
    let added = 0;
    for (const f of files) {
      const src = path.join(dir, f.file);
      if (!fsSync.existsSync(src)) continue;
      const buf = fsSync.readFileSync(src);
      const storage_path = `seed/${crypto.randomUUID()}-${path.basename(f.file)}`;
      const up = await supabase.storage.from(LIBRARY_BUCKET).upload(storage_path, buf, { contentType: f.mime, upsert: false });
      if (up.error) continue;
      const studioId = studioIds.get(path.basename(f.file)) ?? null;
      const { error } = await supabase.from("library_assets").insert({
        title: f.title, kind: f.kind, product_key: f.product_key ?? null, tags: f.tags ?? [], storage_path, mime: f.mime, bytes: buf.length,
        ...(await dimensions(buf, f.mime)), use_in_ai: !!studioId, studio_asset_id: studioId,
      });
      if (!error) added++;
    }
    refresh();
    return { ok: true, message: `${added} brand files added.` };
  } catch (e) {
    return { ok: false, message: (e as Error).message };
  }
}
