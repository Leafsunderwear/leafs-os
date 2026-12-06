import "server-only";
import { cache } from "react";
import { isPreview } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import * as demo from "@/lib/demo-studio";
import type { Creative, CreativeComment, CreativeVersion, Person, WikiPage, WikiPageSummary, WikiVersion } from "@/lib/types";

const PERSON = "id, full_name, email, avatar_url";

/* ---------------- Wiki ---------------- */

/** Every page the user may read, without bodies: enough to draw the tree. */
export const getWikiTree = cache(async (): Promise<WikiPageSummary[]> => {
  if (isPreview) return demo.demoWikiPages.map(({ id, parent_id, title, department_id, position, updated_at }) => ({ id, parent_id, title, department_id, position, updated_at }));
  const supabase = await createClient();
  const { data } = await supabase.from("wiki_pages").select("id, parent_id, title, department_id, position, updated_at")
    .is("archived_at", null).order("position").order("title");
  return (data ?? []) as WikiPageSummary[];
});

export async function getWikiPage(id: string): Promise<WikiPage | null> {
  if (isPreview) return demo.demoWikiPages.find((p) => p.id === id) ?? null;
  const supabase = await createClient();
  const { data } = await supabase.from("wiki_pages")
    .select(`id, parent_id, title, body, department_id, position, updated_at, created_by, updated_by, editor:profiles!wiki_pages_updated_by_fkey(${PERSON})`)
    .eq("id", id).is("archived_at", null).maybeSingle();
  return (data as unknown as WikiPage) ?? null;
}

export async function getWikiVersions(id: string): Promise<WikiVersion[]> {
  if (isPreview) return demo.demoWikiVersions;
  const supabase = await createClient();
  const { data } = await supabase.from("wiki_page_versions")
    .select(`id, title, body, created_at, editor:profiles!wiki_page_versions_edited_by_fkey(${PERSON})`)
    .eq("page_id", id).order("created_at", { ascending: false }).limit(30);
  return (data ?? []) as unknown as WikiVersion[];
}

/* ---------------- Creative Studio ---------------- */

const CREATIVE_SELECT = `*, owner:profiles!creatives_owner_id_fkey(${PERSON}), assignee:profiles!creatives_assignee_id_fkey(${PERSON}),
  versions:creative_versions(version, review_status)`;
type RawCreative = Omit<Creative, "version_count" | "latest_review"> & { versions: { version: number; review_status: Creative["latest_review"] }[] };
const shapeCreative = (c: RawCreative): Creative => {
  const latest = [...c.versions].sort((a, b) => b.version - a.version)[0];
  const { versions, ...rest } = c;
  return { ...rest, version_count: versions.length, latest_review: latest?.review_status ?? null };
};

export async function getCreatives(): Promise<Creative[]> {
  if (isPreview) return demo.demoCreatives;
  const supabase = await createClient();
  const { data } = await supabase.from("creatives").select(CREATIVE_SELECT).neq("stage", "archived").order("updated_at", { ascending: false });
  return ((data ?? []) as unknown as RawCreative[]).map(shapeCreative);
}

export interface CreativeDetail {
  creative: Creative;
  versions: CreativeVersion[];
  comments: CreativeComment[];
}

export async function getCreative(number: number): Promise<CreativeDetail | null> {
  if (isPreview) {
    const creative = demo.demoCreatives.find((c) => c.number === number);
    if (!creative) return null;
    const own = creative.number === 14;
    return { creative, versions: own ? demo.demoVersions : [], comments: own ? demo.demoCreativeComments : [] };
  }
  const supabase = await createClient();
  const { data } = await supabase.from("creatives").select(CREATIVE_SELECT).eq("number", number).maybeSingle();
  if (!data) return null;
  const creative = shapeCreative(data as unknown as RawCreative);
  const [{ data: versions }, { data: comments }] = await Promise.all([
    supabase.from("creative_versions")
      .select(`*, uploader:profiles!creative_versions_uploaded_by_fkey(${PERSON}), decider:profiles!creative_versions_decided_by_fkey(${PERSON})`)
      .eq("creative_id", creative.id).order("version", { ascending: false }),
    supabase.from("creative_comments")
      .select(`id, version_id, body, timecode, pos_x, pos_y, resolved_at, created_at, author:profiles!creative_comments_author_id_fkey(${PERSON})`)
      .eq("creative_id", creative.id).order("created_at"),
  ]);
  type RawVersion = Omit<CreativeVersion, "url">;
  const raw = (versions ?? []) as unknown as RawVersion[];
  // Signed links are valid for two hours and only issued for files the user may read (storage RLS).
  const paths = raw.map((v) => v.storage_path).filter((p): p is string => !!p);
  const signed = new Map<string, string>();
  if (paths.length) {
    const { data: urls } = await supabase.storage.from("creatives").createSignedUrls(paths, 7200);
    for (const u of urls ?? []) if (u.path && u.signedUrl) signed.set(u.path, u.signedUrl);
  }
  return {
    creative,
    versions: raw.map((v) => ({ ...v, size_bytes: v.size_bytes === null ? null : Number(v.size_bytes), url: v.storage_path ? signed.get(v.storage_path) ?? null : v.external_url })),
    comments: ((comments ?? []) as unknown as CreativeComment[]).map((c) => ({
      ...c, timecode: c.timecode === null ? null : Number(c.timecode), pos_x: c.pos_x === null ? null : Number(c.pos_x), pos_y: c.pos_y === null ? null : Number(c.pos_y),
    })),
  };
}

export { STAGES } from "@/lib/creative-meta";
export type { Person };
