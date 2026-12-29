import { NextResponse } from "next/server";
import { BriefSchema } from "@/lib/studio/shared/brief";
import { read } from "@/lib/studio/server/store";
import { startJob } from "@/lib/studio/server/jobs";
import { studio } from "@/lib/studio/server/guard";
import { logoIntent } from "@/lib/studio/server/logo-intent";
import { productsFromInstructions } from "@/lib/studio/server/product-intent";

export const runtime = "nodejs";
export const maxDuration = 300;

/**
 * Revision = a targeted edit on top of a chosen version (default: latest selected output),
 * or on the original upload. The previous versions are always kept.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = (await req.json()) as {
    brief: Record<string, unknown>;
    from: "latest" | "original" | { versionId: string };
  };
  const extra = [((body.brief as { mask_asset_id?: string }).mask_asset_id), ...(((body.brief as { reference_asset_ids?: string[] }).reference_asset_ids) ?? [])].filter(Boolean) as string[];
  return studio({ projectId: id, assetIds: extra }, async () => {
  const db = read();
  const p = db.projects[id];
  if (!p) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const versions = Object.values(db.versions).filter((v) => v.projectId === id).sort((a, b) => b.number - a.number);
  let inputAssetId: string | undefined = p.brief.source_asset_ids[0];
  if (body.from === "latest" && versions[0]) inputAssetId = versions[0].selectedAssetId ?? versions[0].outputAssetIds[0];
  if (typeof body.from === "object") {
    const v = db.versions[body.from.versionId];
    if (!v || v.projectId !== id) return NextResponse.json({ error: "Version not found" }, { status: 404 });
    inputAssetId = v.selectedAssetId ?? v.outputAssetIds[0];
  }
  if ((body.brief.editing_operation ?? p.brief.editing_operation) === "ad_layout") {
    const ad = { ...p.brief.ad, ...((body.brief.ad as object) ?? {}) };
    const mergedAd = { ...p.brief, ...body.brief, ad, project_name: p.name, production_mode: "create_new", source_asset_ids: [] };
    const parsedAd = BriefSchema.safeParse(mergedAd);
    if (!parsedAd.success) {
      return NextResponse.json({ error: "Revision is not valid", issues: parsedAd.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })) }, { status: 422 });
    }
    const adJob = await startJob(id, parsedAd.data, parsedAd.data.ad.reference_ad_asset_id);
    return NextResponse.json({ job: adJob });
  }
  const merged = {
    ...p.brief,
    ...body.brief,
    project_name: p.name,
    // The revision edits the chosen image; keep the lineage via job.inputAssetId.
    source_asset_ids: inputAssetId ? [inputAssetId] : [],
    // An explicit mode from the request (e.g. feedback = edit of the chosen image) wins.
    production_mode:
      (body.brief.production_mode as string | undefined) ??
      (inputAssetId ? (p.brief.production_mode === "create_new" ? "edit_existing" : p.brief.production_mode) : p.brief.production_mode),
  };
  // Revisions on a generated image become an edit of that image.
  if (p.brief.production_mode === "create_new" && inputAssetId && merged.editing_operation === "generate_image") {
    merged.editing_operation = "custom_edit";
    merged.creative_type = "photo.custom_photo_editing_request";
  }
  // "Put the logo on it": place the official logo file instead of letting the AI draw one.
  const intent = logoIntent(String(merged.instructions ?? ""));
  // "Het logo mag weg": stop placing the logo overlay in this and later versions.
  if (intent.removeOverlay) merged.logo = { ...(merged.logo as NonNullable<typeof merged.logo>), enabled: false };
  if (intent.wanted) {
    const logo = { ...(merged.logo as object), enabled: true, ...(intent.position ? { position: intent.position } : {}) };
    if (intent.logoOnly) {
      Object.assign(merged, { logo, editing_operation: "add_logo", creative_type: "photo.custom_photo_editing_request", production_mode: "edit_existing", instructions: "" });
    } else {
      Object.assign(merged, {
        logo,
        instructions: intent.rest,
        additional_instructions: [String(merged.additional_instructions ?? ""), "Do not draw any logo or brand-name lettering; the official logo is placed afterwards. Keep the boxer's own waistband print as it is."].filter(Boolean).join(" "),
      });
    }
  }
  // "Make it the LEAFS boxer" needs the LEAFS product photos as reference.
  if (merged.editing_operation !== "ad_layout" && !(merged.product_ids as string[] | undefined)?.length) {
    const ids = productsFromInstructions(String(merged.instructions ?? ""));
    if (ids.length) merged.product_ids = ids;
  }
  const parsed = BriefSchema.safeParse(merged);
  if (!parsed.success) {
    return NextResponse.json({ error: "Revision is not valid", issues: parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })) }, { status: 422 });
  }
  const job = await startJob(id, parsed.data, inputAssetId);
  return NextResponse.json({ job });
  });
}
