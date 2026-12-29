import { NextResponse } from "next/server";
import { BriefSchema } from "@/lib/studio/shared/brief";
import { logoIntent } from "@/lib/studio/server/logo-intent";
import { wantsEditOfReference } from "@/lib/studio/server/edit-intent";
import { productsFromInstructions } from "@/lib/studio/server/product-intent";
import { mutate, newId, read } from "@/lib/studio/server/store";
import { startJob } from "@/lib/studio/server/jobs";
import { studio } from "@/lib/studio/server/guard";
import type { Project } from "@/lib/studio/shared/models";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function GET() {
  return studio({ allProjects: true }, async () => {
  const db = read();
  const list = Object.values(db.projects)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .map((p) => {
      const versions = Object.values(db.versions).filter((v) => v.projectId === p.id).sort((a, b) => b.number - a.number);
      const jobs = Object.values(db.jobs).filter((j) => j.projectId === p.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      return {
        ...p,
        versionCount: versions.length,
        thumbnailAssetId: versions[0]?.selectedAssetId ?? p.brief.source_asset_ids[0],
        lastJobStatus: jobs[0]?.status,
      };
    });
  return NextResponse.json(list);
  });
}

export async function POST(req: Request) {
  const body = await req.json();
  const parsed = BriefSchema.safeParse(body.brief);
  if (!parsed.success) {
    return NextResponse.json({ error: "Brief is not valid", issues: parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })) }, { status: 422 });
  }
  const brief = parsed.data;
  // One uploaded image + "keep it the same / only change X" means: edit that image, not make a new one.
  if (
    brief.editing_operation === "generate_image" &&
    brief.source_asset_ids.length === 0 &&
    brief.reference_asset_ids.length === 1 &&
    wantsEditOfReference(brief.instructions)
  ) {
    brief.source_asset_ids = [brief.reference_asset_ids[0]];
    brief.reference_asset_ids = [];
    brief.production_mode = "edit_existing";
    brief.editing_operation = "custom_edit";
    brief.creative_type = "photo.custom_photo_editing_request";
    brief.product_ids = productsFromInstructions(brief.instructions); // only when the LEAFS boxer is asked for
  }
  if (brief.editing_operation !== "ad_layout" && brief.product_ids.length === 0) {
    brief.product_ids = productsFromInstructions(brief.instructions);
  }
  // "With the logo": the app places the official logo file; the image model must not draw one.
  if (brief.editing_operation !== "ad_layout") {
    const intent = logoIntent(brief.instructions);
    if (intent.wanted && !intent.logoOnly) {
      brief.logo = { ...brief.logo, enabled: true, ...(intent.position ? { position: intent.position } : {}) };
      brief.instructions = intent.rest;
      brief.additional_instructions = [brief.additional_instructions, "Do not draw any logo or brand-name lettering; the official logo is placed afterwards. Keep the boxer's own waistband print as it is."].filter(Boolean).join(" ");
    }
  }
  const refIds = [...brief.source_asset_ids, ...brief.reference_asset_ids, ...(brief.mask_asset_id ? [brief.mask_asset_id] : []), ...(brief.ad.reference_ad_asset_id ? [brief.ad.reference_ad_asset_id] : [])];
  return studio({ assetIds: refIds }, async () => {
  const db = read();
  for (const id of [...brief.source_asset_ids, ...brief.reference_asset_ids, ...(brief.mask_asset_id ? [brief.mask_asset_id] : []), ...(brief.ad.reference_ad_asset_id ? [brief.ad.reference_ad_asset_id] : [])]) {
    if (!db.assets[id]) return NextResponse.json({ error: `Asset ${id} not found` }, { status: 422 });
  }
  const now = new Date().toISOString();
  const project: Project = { id: newId(), name: brief.project_name, brief, createdAt: now, updatedAt: now, approval: "draft" };
  await mutate((d) => {
    d.projects[project.id] = project;
    for (const id of brief.source_asset_ids) if (d.assets[id] && !d.assets[id].projectId) d.assets[id].projectId = project.id;
  });
  const input = brief.editing_operation === "ad_layout" ? brief.ad.reference_ad_asset_id : brief.source_asset_ids[0];
  const job = await startJob(project.id, brief, input);
  return NextResponse.json({ project, job });
  });
}
