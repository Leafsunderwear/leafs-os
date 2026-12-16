import "server-only";
import path from "node:path";
import { LIBRARY_BUCKET } from "@/lib/assets";
import { currentScopeClient, read, saveAsset } from "./store";
import { claudeConfigured, classifyBoxerPhoto } from "./providers/claude";

/**
 * Every product photo in the Asset Library counts as approved: the AI Studio uses them all without
 * anyone ticking "Use in AI Studio". This copies photos the studio does not have yet into its own
 * bucket (its engine reads from there) and files each under the boxer colour(s) it shows — the
 * colour set in Assets when there is one, otherwise read from the photo by Claude. A photo someone
 * switched off with "Use in AI Studio" stays off.
 * Idempotent: photos already linked are skipped, so after the first run it is one cheap query.
 */
export async function syncLibraryProductPhotos(): Promise<{ added: number }> {
  const supabase = currentScopeClient();
  if (!supabase) return { added: 0 }; // preview mode: no library
  const { data, error } = await supabase
    .from("library_assets")
    .select("id, title, product_key, tags, storage_path, mime, width, height, studio_asset_id")
    .eq("kind", "product_photo");
  if (error || !data) return { added: 0 };

  let added = 0;
  for (const row of data as { id: string; title: string; product_key: string | null; tags: string[] | null; storage_path: string; mime: string; width: number | null; height: number | null; studio_asset_id: string | null }[]) {
    // Linked already (on), or switched off on purpose in Assets (studio copy archived): leave as is.
    if (row.studio_asset_id) continue;
    if (!row.mime.startsWith("image/")) continue;
    // Copied before but the link could not be saved (e.g. no rights on Assets): reuse that copy.
    const name = path.basename(row.storage_path);
    const copied = Object.values(read().assets).find((a) => a.kind === "product_ref" && !a.archived && a.filename === name && a.tags?.includes("from_library"));
    if (copied) continue;
    const file = await supabase.storage.from(LIBRARY_BUCKET).download(row.storage_path);
    if (file.error || !file.data) continue;
    const buf = Buffer.from(await file.data.arrayBuffer());

    let productIds: string[] = row.product_key ? [row.product_key] : [];
    if (!productIds.length && claudeConfigured()) productIds = await classifyBoxerPhoto(buf).catch(() => []);
    if (!productIds.length) productIds = ["unsorted"]; // still usable as a fallback reference

    const a = await saveAsset(buf, {
      kind: "product_ref",
      filename: path.basename(row.storage_path),
      mime: row.mime,
      width: row.width ?? undefined,
      height: row.height ?? undefined,
      tags: ["from_library", "auto", ...(row.tags ?? [])],
      productIds,
    });
    await supabase.from("library_assets").update({ use_in_ai: true, studio_asset_id: a.id }).eq("id", row.id);
    added++;
  }
  return { added };
}

/**
 * Product photos for the chosen boxers. Exact colour matches first; when a colour has none, any
 * other approved product photo is used (the prompt still names the colour) so a job never fails
 * just because a photo was not sorted.
 */
export function productPhotosFor(productIds: string[], perProduct = 3): { ids: string[]; fallback: boolean } {
  const all = Object.values(read().assets)
    .filter((a) => a.kind === "product_ref" && !a.archived)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const ids: string[] = [];
  let fallback = false;
  for (const pid of productIds) {
    const exact = all.filter((a) => a.productIds?.includes(pid)).slice(0, perProduct);
    if (exact.length) ids.push(...exact.map((a) => a.id));
    else { fallback = true; ids.push(...all.slice(0, perProduct).map((a) => a.id)); }
  }
  return { ids: [...new Set(ids)], fallback: fallback && ids.length > 0 };
}
