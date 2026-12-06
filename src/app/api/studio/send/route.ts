import { NextResponse } from "next/server";
import { z } from "zod/v3";
import { currentScopeClient, read, readAssetBuffer } from "@/lib/studio/server/store";
import { studio } from "@/lib/studio/server/guard";
import { getSession } from "@/lib/session";

export const runtime = "nodejs";
export const maxDuration = 60;

const Body = z.object({
  assetIds: z.array(z.string().regex(/^[a-z0-9]{8,32}$/)).min(1).max(6),
  creativeNumber: z.number().int().positive().optional(),
  newTitle: z.string().trim().min(1).max(300).optional(),
  note: z.string().trim().max(2000).optional(),
});

/**
 * Sends studio images to the Creative Studio for review: copies each file into the creative's
 * folder and adds it as the next version (one version per image). Creates the creative first
 * when a new title is given. All writes go through RLS on the creatives tables and bucket.
 */
export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  const b = parsed.data;
  if (!b.creativeNumber && !b.newTitle) return NextResponse.json({ error: "Choose a creative or give the new one a title." }, { status: 400 });
  return studio({ assetIds: b.assetIds }, async () => {
    const session = await getSession();
    const supabase = currentScopeClient();

    let creative: { id: string; number: number } | null = null;
    if (b.creativeNumber) {
      const { data } = await supabase.from("creatives").select("id, number").eq("number", b.creativeNumber).maybeSingle();
      creative = data;
      if (!creative) return NextResponse.json({ error: "That creative was not found." }, { status: 404 });
    } else {
      const { data: dept } = await supabase.from("departments").select("id").eq("slug", "creative").maybeSingle();
      const first = read().assets[b.assetIds[0]];
      const { data, error } = await supabase.from("creatives").insert({
        title: b.newTitle, stage: "review", format: "static", channel: "meta", department_id: dept?.id ?? null,
        owner_id: session.profile.id, created_by: session.profile.id,
        brief: first?.projectId ? `Made in the AI Studio (project ${first.projectId}).` : "Made in the AI Studio.",
      }).select("id, number").single();
      if (error || !data) return NextResponse.json({ error: "You cannot create creatives." }, { status: 403 });
      creative = data;
    }

    for (const id of b.assetIds) {
      const a = read().assets[id];
      if (!a) return NextResponse.json({ error: "Image not found." }, { status: 404 });
      const buf = await readAssetBuffer(id);
      const path = `${creative.id}/${crypto.randomUUID()}-${a.filename.replace(/[^\w.\-]+/g, "_")}`;
      const up = await supabase.storage.from("creatives").upload(path, buf, { contentType: a.mime, upsert: false });
      if (up.error) return NextResponse.json({ error: "You cannot add versions to this creative." }, { status: 403 });
      const { error } = await supabase.from("creative_versions").insert({
        creative_id: creative.id, storage_path: path, file_name: a.filename, mime_type: a.mime, size_bytes: buf.length,
        note: b.note || `From the AI Studio${a.width ? ` · ${a.width}×${a.height}` : ""}`, uploaded_by: session.profile.id,
      });
      if (error) return NextResponse.json({ error: "Could not add the version." }, { status: 500 });
    }
    return NextResponse.json({ number: creative.number });
  });
}
