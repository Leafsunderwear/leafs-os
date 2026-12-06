import { NextResponse } from "next/server";
import { z } from "zod/v3";
import { mutate, read } from "@/lib/studio/server/store";
import { studio } from "@/lib/studio/server/guard";
import type { ProjectDetail } from "@/lib/studio/shared/models";

export const runtime = "nodejs";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return studio({ projectId: id }, async () => {
  const db = read();
  const p = db.projects[id];
  if (!p) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const versions = Object.values(db.versions).filter((v) => v.projectId === id).sort((a, b) => a.number - b.number);
  const jobs = Object.values(db.jobs).filter((j) => j.projectId === id).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const ids = new Set<string>([
    ...p.brief.source_asset_ids,
    ...p.brief.reference_asset_ids,
    ...versions.flatMap((v) => v.outputAssetIds),
    ...jobs.flatMap((j) => [j.inputAssetId, j.brief.mask_asset_id].filter(Boolean) as string[]),
  ]);
  const assets = Object.fromEntries([...ids].filter((i) => db.assets[i]).map((i) => [i, db.assets[i]]));
  const detail: ProjectDetail = { ...p, versions, jobs, assets };
  return NextResponse.json(detail);
  });
}

const Patch = z.object({
  approval: z.enum(["draft", "in_review", "approved", "rejected"]).optional(),
  approvalNote: z.string().max(1000).optional(),
  name: z.string().min(1).max(120).optional(),
  select: z.object({ versionId: z.string(), assetId: z.string() }).optional(),
});

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const parsed = Patch.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: "Invalid update" }, { status: 400 });
  const u = parsed.data;
  return studio({ projectId: id }, async () => {
  const ok = await mutate((db) => {
    const p = db.projects[id];
    if (!p) return false;
    if (u.approval) p.approval = u.approval;
    if (u.approvalNote !== undefined) p.approvalNote = u.approvalNote;
    if (u.name) p.name = u.name;
    if (u.select) {
      const v = db.versions[u.select.versionId];
      if (v && v.projectId === id && v.outputAssetIds.includes(u.select.assetId)) v.selectedAssetId = u.select.assetId;
    }
    p.updatedAt = new Date().toISOString();
    return true;
  });
  if (!ok) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ ok: true });
  });
}
