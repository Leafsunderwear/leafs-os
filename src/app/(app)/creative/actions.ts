"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { isPreview } from "@/lib/env";
import { getSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";

export interface FormState {
  ok: boolean;
  message: string;
}

const PREVIEW: FormState = { ok: false, message: "Preview mode: nothing is saved." };
const uuid = z.string().uuid();
// Fields that are not on the form arrive as undefined: treat them like empty.
const optUuid = z.union([z.literal(""), z.null(), z.string().uuid()]).optional().transform((v) => v || null);
const optText = (max: number) => z.union([z.literal(""), z.null(), z.string().trim().max(max)]).optional().transform((v) => v || null);
const stage = z.enum(["idea", "brief", "production", "review", "approved", "live", "archived"]);
const format = z.enum(["video", "static", "ugc", "carousel", "other"]);
const channel = z.enum(["meta", "tiktok", "email", "website", "other"]);
const dateOrEmpty = z.union([z.literal(""), z.null(), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]).optional().transform((v) => v || null);

function refresh(number?: number) {
  revalidatePath("/creative");
  if (number) revalidatePath(`/creative/${number}`);
}

const createSchema = z.object({
  title: z.string().trim().min(1, "Give the creative its name (code)").max(300),
  format,
  channel,
  stage: stage.default("idea"),
  department_id: optUuid,
  assignee_id: optUuid,
  due_date: dateOrEmpty,
  angle: optText(300),
  hook: optText(300),
  product: optText(200),
  campaign_id: optUuid,
});

export async function createCreative(_prev: FormState, form: FormData): Promise<FormState> {
  const parsed = createSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) { const i = parsed.error.issues[0]; return { ok: false, message: i.path.length ? `${i.path.join(".")}: ${i.message}` : i.message }; }
  if (isPreview) return PREVIEW;
  const session = await getSession();
  const supabase = await createClient();
  // Codes are names: two creatives with the same code would get mixed up.
  const { data: same } = await supabase.from("creatives").select("number").ilike("title", parsed.data.title.replace(/[%_\\]/g, "\\$&")).neq("stage", "archived").limit(1).maybeSingle();
  if (same) return { ok: false, message: `${parsed.data.title} already exists (CR-${same.number}). Use another code.` };
  const { data, error } = await supabase.from("creatives")
    .insert({ ...parsed.data, owner_id: session.profile.id, created_by: session.profile.id }).select("number").single();
  if (error || !data) return { ok: false, message: "You cannot create creatives for that department." };
  refresh();
  redirect(`/creative/${data.number}`);
}

export async function setCreativeStage(id: string, next: string, number: number): Promise<FormState> {
  if (isPreview) return PREVIEW;
  const supabase = await createClient();
  const { data, error } = await supabase.from("creatives").update({ stage: stage.parse(next) }).eq("id", uuid.parse(id)).select("id").maybeSingle();
  if (error || !data) return { ok: false, message: "You cannot move this creative." };
  refresh(number);
  return { ok: true, message: "" };
}

const fieldSchema = z.discriminatedUnion("field", [
  z.object({ field: z.literal("title"), value: z.string().trim().min(1).max(300) }),
  z.object({ field: z.literal("format"), value: format }),
  z.object({ field: z.literal("channel"), value: channel }),
  z.object({ field: z.literal("product"), value: optText(200) }),
  z.object({ field: z.literal("angle"), value: optText(300) }),
  z.object({ field: z.literal("hook"), value: optText(300) }),
  z.object({ field: z.literal("owner_id"), value: optUuid }),
  z.object({ field: z.literal("assignee_id"), value: optUuid }),
  z.object({ field: z.literal("due_date"), value: dateOrEmpty }),
  z.object({ field: z.literal("campaign_id"), value: optUuid }),
  z.object({ field: z.literal("live_url"), value: z.union([z.literal(""), z.null(), z.string().trim().url("Paste a full link, starting with https://").max(1000)]).transform((v) => v || null) }),
  z.object({ field: z.literal("brief"), value: z.string().max(100000) }),
]);

export async function updateCreativeField(id: string, number: number, input: { field: string; value: string | null }): Promise<FormState> {
  const parsed = fieldSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message };
  if (isPreview) return PREVIEW;
  const supabase = await createClient();
  const { data, error } = await supabase.from("creatives").update({ [parsed.data.field]: parsed.data.value }).eq("id", uuid.parse(id)).select("id").maybeSingle();
  if (error || !data) return { ok: false, message: "Could not save this change." };
  refresh(number);
  return { ok: true, message: "" };
}

const versionSchema = z.object({
  creative_id: uuid,
  storage_path: z.string().max(500).nullable(),
  external_url: z.union([z.null(), z.string().trim().url("Paste a full link, starting with https://").max(1000)]),
  file_name: z.string().max(300).nullable(),
  mime_type: z.string().max(100).nullable(),
  size_bytes: z.number().int().nonnegative().nullable(),
  note: optText(2000),
});

/** Registers an uploaded file (already in storage under '<creative id>/…') or a link as the next version. */
export async function addVersion(number: number, input: z.input<typeof versionSchema>): Promise<FormState> {
  const parsed = versionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message };
  if (!parsed.data.storage_path && !parsed.data.external_url) return { ok: false, message: "Add a file or a link." };
  if (parsed.data.storage_path && !parsed.data.storage_path.startsWith(`${parsed.data.creative_id}/`)) return { ok: false, message: "Upload went to the wrong place. Try again." };
  if (isPreview) return PREVIEW;
  const session = await getSession();
  const supabase = await createClient();
  const { error } = await supabase.from("creative_versions").insert({ ...parsed.data, uploaded_by: session.profile.id });
  if (error) return { ok: false, message: "You cannot add versions to this creative." };
  refresh(number);
  return { ok: true, message: "" };
}

export async function reviewVersion(versionId: string, number: number, decision: "approved" | "changes_requested" | "pending"): Promise<FormState> {
  if (isPreview) return PREVIEW;
  const supabase = await createClient();
  const { data, error } = await supabase.from("creative_versions")
    .update({ review_status: z.enum(["approved", "changes_requested", "pending"]).parse(decision) })
    .eq("id", uuid.parse(versionId)).select("id").maybeSingle();
  if (error || !data) return { ok: false, message: "Only people who approve creatives can do this." };
  refresh(number);
  return { ok: true, message: "" };
}

const commentSchema = z.object({
  creative_id: uuid,
  version_id: optUuid,
  body: z.string().trim().min(1, "Write something first").max(5000),
  timecode: z.number().min(0).max(36000).nullable(),
  pos_x: z.number().min(0).max(1).nullable(),
  pos_y: z.number().min(0).max(1).nullable(),
});

export async function addCreativeComment(number: number, input: z.input<typeof commentSchema>): Promise<FormState> {
  const parsed = commentSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message };
  if (isPreview) return PREVIEW;
  const session = await getSession();
  const supabase = await createClient();
  const { error } = await supabase.from("creative_comments").insert({ ...parsed.data, author_id: session.profile.id });
  if (error) return { ok: false, message: "The comment could not be saved." };
  refresh(number);
  return { ok: true, message: "" };
}

export async function resolveCreativeComment(commentId: string, number: number, resolved: boolean): Promise<FormState> {
  if (isPreview) return PREVIEW;
  const session = await getSession();
  const supabase = await createClient();
  const { error } = await supabase.from("creative_comments")
    .update(resolved ? { resolved_at: new Date().toISOString(), resolved_by: session.profile.id } : { resolved_at: null, resolved_by: null })
    .eq("id", uuid.parse(commentId));
  if (error) return { ok: false, message: "Could not update the comment." };
  refresh(number);
  return { ok: true, message: "" };
}
