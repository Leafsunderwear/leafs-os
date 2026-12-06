"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { isPreview } from "@/lib/env";
import { getSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";

export interface SaveResult {
  ok: boolean;
  message: string;
  savedAt?: string;
}

const uuid = z.string().uuid();
const optionalUuid = z.union([z.literal(""), z.string().uuid()]).transform((v) => v || null);

/** New page, optionally under a parent (it inherits the parent's department). Opens it in edit mode. */
export async function createWikiPage(form: FormData) {
  if (isPreview) redirect("/wiki/w1?edit=1");
  const parentId = optionalUuid.parse(form.get("parent_id") ?? "");
  let departmentId = optionalUuid.parse(form.get("department_id") ?? "");
  const session = await getSession();
  const supabase = await createClient();
  if (parentId) {
    const { data: parent } = await supabase.from("wiki_pages").select("department_id").eq("id", parentId).maybeSingle();
    departmentId = parent?.department_id ?? null;
  }
  const { data, error } = await supabase.from("wiki_pages")
    .insert({ title: "Untitled", parent_id: parentId, department_id: departmentId, created_by: session.profile.id, updated_by: session.profile.id })
    .select("id").single();
  if (error || !data) redirect(`/wiki?error=create`);
  revalidatePath("/wiki", "layout");
  redirect(`/wiki/${data.id}?edit=1`);
}

const saveSchema = z.object({
  id: uuid,
  title: z.string().trim().min(1, "Give the page a title").max(200),
  body: z.string().max(200000, "This page is too long"),
});

/** Autosave target. Returns quickly; the page tree is refreshed only when the title changed. */
export async function saveWikiPage(input: { id: string; title: string; body: string; titleChanged?: boolean }): Promise<SaveResult> {
  const parsed = saveSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message };
  if (isPreview) return { ok: true, message: "Preview: not saved", savedAt: new Date().toISOString() };
  const supabase = await createClient();
  const { data, error } = await supabase.from("wiki_pages")
    .update({ title: parsed.data.title, body: parsed.data.body }).eq("id", parsed.data.id).select("updated_at").maybeSingle();
  if (error) return { ok: false, message: "Could not save. Check your connection and try again." };
  if (!data) return { ok: false, message: "You can read this page but not edit it." };
  revalidatePath(`/wiki/${parsed.data.id}`);
  if (input.titleChanged) revalidatePath("/wiki", "layout");
  return { ok: true, message: "", savedAt: data.updated_at as string };
}

export async function setWikiDepartment(id: string, departmentId: string | null): Promise<SaveResult> {
  if (isPreview) return { ok: false, message: "Preview mode: nothing is saved." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("wiki_pages").update({ department_id: departmentId }).eq("id", uuid.parse(id)).select("id").maybeSingle();
  if (error || !data) return { ok: false, message: "You cannot move this page to that space." };
  revalidatePath("/wiki", "layout");
  return { ok: true, message: "" };
}

export async function archiveWikiPage(id: string) {
  if (isPreview) redirect("/wiki");
  const supabase = await createClient();
  // Archive the page together with everything nested under it.
  const { data: all } = await supabase.from("wiki_pages").select("id, parent_id").is("archived_at", null);
  const ids = new Set([uuid.parse(id)]);
  for (let grew = true; grew;) {
    grew = false;
    for (const p of all ?? []) if (p.parent_id && ids.has(p.parent_id) && !ids.has(p.id)) { ids.add(p.id); grew = true; }
  }
  await supabase.from("wiki_pages").update({ archived_at: new Date().toISOString() }).in("id", [...ids]);
  revalidatePath("/wiki", "layout");
  redirect("/wiki");
}

export async function restoreWikiVersion(pageId: string, versionId: string): Promise<SaveResult> {
  if (isPreview) return { ok: false, message: "Preview mode: nothing is saved." };
  const supabase = await createClient();
  const { data: v } = await supabase.from("wiki_page_versions").select("title, body").eq("id", uuid.parse(versionId)).eq("page_id", uuid.parse(pageId)).maybeSingle();
  if (!v) return { ok: false, message: "That version no longer exists." };
  const { data, error } = await supabase.from("wiki_pages").update({ title: v.title, body: v.body }).eq("id", pageId).select("id").maybeSingle();
  if (error || !data) return { ok: false, message: "You cannot edit this page." };
  revalidatePath("/wiki", "layout");
  return { ok: true, message: "Restored. The text you replaced is kept in the history." };
}
