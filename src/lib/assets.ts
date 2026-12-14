import "server-only";
import { isPreview } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { PRODUCTS } from "@/lib/studio/shared/catalog";

export const LIBRARY_BUCKET = "library";

export type AssetKind = "logo" | "font" | "brandbook" | "product_photo" | "lifestyle" | "design" | "document" | "other";

export const KIND_LABEL: Record<AssetKind, string> = {
  logo: "Logo", font: "Font", brandbook: "Brandbook", product_photo: "Product photo",
  lifestyle: "Lifestyle photo", design: "Design", document: "Document", other: "Other",
};

/** The sections of the library page, and which kinds each one shows. */
export const SECTIONS = [
  { id: "brand", label: "Brand", kinds: ["logo", "font", "brandbook"] as AssetKind[] },
  { id: "products", label: "Products", kinds: ["product_photo", "lifestyle"] as AssetKind[] },
  { id: "designs", label: "Approved designs", kinds: ["design"] as AssetKind[] },
  { id: "documents", label: "Documents", kinds: ["document", "other"] as AssetKind[] },
] as const;
export type SectionId = (typeof SECTIONS)[number]["id"] | "all";

export const PRODUCT_OPTIONS = PRODUCTS.map((p) => ({ id: p.id as string, label: p.label as string }));

/** Kinds that the AI Studio can use: logo (placed exactly), font (text) and product photos (references). */
export const AI_KINDS: AssetKind[] = ["logo", "font", "product_photo"];

export interface LibraryAsset {
  id: string;
  title: string;
  kind: AssetKind;
  product_key: string | null;
  tags: string[];
  note: string | null;
  storage_path: string;
  mime: string;
  bytes: number;
  width: number | null;
  height: number | null;
  source: "upload" | "shopify";
  use_in_ai: boolean;
  studio_asset_id: string | null;
  created_at: string;
  url: string | null;
}

/** An approved or live creative from the Creative Studio, shown under "Approved designs" (not copied). */
export interface ApprovedDesign {
  number: number;
  title: string;
  stage: string;
  format: string;
  file_name: string | null;
  mime: string | null;
  url: string | null;
  updated_at: string;
}

const COLS = "id, title, kind, product_key, tags, note, storage_path, mime, bytes, width, height, source, use_in_ai, studio_asset_id, created_at";

export async function getLibrary(): Promise<LibraryAsset[]> {
  if (isPreview) return DEMO_LIBRARY;
  const supabase = await createClient();
  const { data } = await supabase.from("library_assets").select(COLS).order("created_at", { ascending: false }).limit(1000);
  const rows = (data ?? []) as Omit<LibraryAsset, "url">[];
  // Signed links (2 hours) are only issued for files the user may read (storage RLS).
  const signed = new Map<string, string>();
  if (rows.length) {
    const { data: urls } = await supabase.storage.from(LIBRARY_BUCKET).createSignedUrls(rows.map((r) => r.storage_path), 7200);
    for (const u of urls ?? []) if (u.path && u.signedUrl) signed.set(u.path, u.signedUrl);
  }
  return rows.map((r) => ({ ...r, bytes: Number(r.bytes), url: signed.get(r.storage_path) ?? null }));
}

/** Latest version of every approved or live creative the user may see. */
export async function getApprovedDesigns(): Promise<ApprovedDesign[]> {
  if (isPreview) return [];
  const supabase = await createClient();
  const { data } = await supabase.from("creatives")
    .select("number, title, stage, format, updated_at, versions:creative_versions(version, storage_path, external_url, file_name, mime_type)")
    .in("stage", ["approved", "live"]).order("updated_at", { ascending: false }).limit(200);
  type Raw = { number: number; title: string; stage: string; format: string; updated_at: string;
    versions: { version: number; storage_path: string | null; external_url: string | null; file_name: string | null; mime_type: string | null }[] };
  const rows = (data ?? []) as unknown as Raw[];
  const latest = rows.map((r) => ({ r, v: [...r.versions].sort((a, b) => b.version - a.version)[0] }));
  const paths = latest.map((x) => x.v?.storage_path).filter((p): p is string => !!p);
  const signed = new Map<string, string>();
  if (paths.length) {
    const { data: urls } = await supabase.storage.from("creatives").createSignedUrls(paths, 7200);
    for (const u of urls ?? []) if (u.path && u.signedUrl) signed.set(u.path, u.signedUrl);
  }
  return latest.map(({ r, v }) => ({
    number: r.number, title: r.title, stage: r.stage, format: r.format, updated_at: r.updated_at,
    file_name: v?.file_name ?? null, mime: v?.mime_type ?? null,
    url: v?.storage_path ? signed.get(v.storage_path) ?? null : v?.external_url ?? null,
  }));
}

/** Logo variant for the AI Studio: a "dark" tag means the logo is meant for dark backgrounds (white logo). */
export const logoVariant = (tags: string[]): "on_light" | "on_dark" => (tags.includes("on_dark") ? "on_dark" : "on_light");

const demo = (id: string, title: string, kind: AssetKind, extra: Partial<LibraryAsset> = {}): LibraryAsset => ({
  id, title, kind, product_key: null, tags: [], note: null, storage_path: `${id}/x`, mime: "image/png", bytes: 21_000,
  width: 1470, height: 440, source: "upload", use_in_ai: false, studio_asset_id: null, created_at: "2026-12-10T10:00:00Z", url: null, ...extra,
});
const DEMO_LIBRARY: LibraryAsset[] = [
  demo("d1", "Logo — black", "logo", { use_in_ai: true, tags: ["on_light"] }),
  demo("d2", "Logo — white", "logo", { use_in_ai: true, tags: ["on_dark"] }),
  demo("d3", "LEAFS Brand Book 2026", "brandbook", { mime: "application/pdf", width: null, height: null, bytes: 4_200_000 }),
  demo("d4", "Boxer black — on model, front", "product_photo", { product_key: "boxer_black", use_in_ai: true, mime: "image/jpeg", width: 1254, height: 1254 }),
  demo("d5", "Boxer green — on model, front", "product_photo", { product_key: "boxer_green", use_in_ai: true, mime: "image/jpeg", width: 1254, height: 1254 }),
  demo("d6", "Supplier price list 2026", "document", { mime: "application/pdf", width: null, height: null, bytes: 380_000 }),
];
