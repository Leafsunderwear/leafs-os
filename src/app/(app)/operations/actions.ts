"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { isPreview } from "@/lib/env";
import { getSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";

export interface Result { ok: boolean; message?: string; id?: string }
const PREVIEW: Result = { ok: false, message: "Preview mode: nothing is saved." };
const uuid = z.string().uuid();
const optText = (max: number) => z.union([z.literal(""), z.null(), z.string().trim().max(max)]).transform((v) => v || null);
const optUuid = z.union([z.literal(""), z.null(), uuid]).transform((v) => v || null);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const refresh = () => revalidatePath("/operations", "layout");
const denied = (e: { message: string } | null): Result => ({ ok: false, message: e?.message.includes("row-level") ? "You don't have rights to change this." : "Not saved." });

/* ---------- Templates ---------- */

const TemplateFields = z.object({ title: z.string().trim().min(1, "Give the onboarding a name").max(120), role_label: optText(80), description: optText(4000) });

export async function saveTemplate(id: string | null, input: z.input<typeof TemplateFields>): Promise<Result> {
  if (isPreview) return PREVIEW;
  const f = TemplateFields.safeParse(input);
  if (!f.success) return { ok: false, message: f.error.issues[0].message };
  const supabase = await createClient();
  const q = id ? supabase.from("onboarding_templates").update(f.data).eq("id", uuid.parse(id)).select("id").single()
    : supabase.from("onboarding_templates").insert(f.data).select("id").single();
  const { data, error } = await q;
  if (error) return denied(error);
  refresh();
  return { ok: true, id: data.id };
}

export async function archiveTemplate(id: string): Promise<Result> {
  if (isPreview) return PREVIEW;
  const supabase = await createClient();
  const { error } = await supabase.from("onboarding_templates").update({ archived_at: new Date().toISOString() }).eq("id", uuid.parse(id));
  if (error) return denied(error);
  refresh();
  return { ok: true };
}

const StepFields = z.object({ section: z.string().trim().min(1).max(80), title: z.string().trim().min(1, "Describe the step").max(300), detail: optText(4000), link: optText(1000) });

export async function saveStep(templateId: string, stepId: string | null, input: z.input<typeof StepFields>): Promise<Result> {
  if (isPreview) return PREVIEW;
  const f = StepFields.safeParse(input);
  if (!f.success) return { ok: false, message: f.error.issues[0].message };
  const supabase = await createClient();
  let error;
  if (stepId) ({ error } = await supabase.from("onboarding_steps").update(f.data).eq("id", uuid.parse(stepId)));
  else {
    const { data: last } = await supabase.from("onboarding_steps").select("position").eq("template_id", uuid.parse(templateId)).order("position", { ascending: false }).limit(1);
    ({ error } = await supabase.from("onboarding_steps").insert({ ...f.data, template_id: templateId, position: (last?.[0]?.position ?? 0) + 1 }));
  }
  if (error) return denied(error);
  refresh();
  return { ok: true };
}

export async function deleteStep(stepId: string): Promise<Result> {
  if (isPreview) return PREVIEW;
  const supabase = await createClient();
  const { error } = await supabase.from("onboarding_steps").delete().eq("id", uuid.parse(stepId));
  if (error) return denied(error);
  refresh();
  return { ok: true };
}

/** Swaps a step with its neighbour (up or down). */
export async function moveStep(stepId: string, direction: -1 | 1): Promise<Result> {
  if (isPreview) return PREVIEW;
  const supabase = await createClient();
  const { data: step } = await supabase.from("onboarding_steps").select("id, template_id, position").eq("id", uuid.parse(stepId)).single();
  if (!step) return { ok: false, message: "Step not found." };
  const { data: all } = await supabase.from("onboarding_steps").select("id, position").eq("template_id", step.template_id).order("position");
  const list = all ?? [];
  const i = list.findIndex((s) => s.id === stepId);
  const j = i + direction;
  if (j < 0 || j >= list.length) return { ok: true };
  await supabase.from("onboarding_steps").update({ position: list[j].position }).eq("id", list[i].id);
  await supabase.from("onboarding_steps").update({ position: list[i].position }).eq("id", list[j].id);
  refresh();
  return { ok: true };
}

/* ---------- Running onboardings ---------- */

const StartFields = z.object({ template_id: uuid, person_id: optUuid, person_name: z.string().trim().max(120), buddy_id: optUuid, start_date: date });

export async function startOnboarding(input: z.input<typeof StartFields>): Promise<Result> {
  if (isPreview) return PREVIEW;
  const f = StartFields.safeParse(input);
  if (!f.success) return { ok: false, message: "Choose an onboarding and a start date." };
  const supabase = await createClient();
  let name = f.data.person_name;
  if (f.data.person_id && !name) {
    const { data: p } = await supabase.from("profiles").select("full_name, email").eq("id", f.data.person_id).single();
    name = p?.full_name ?? p?.email ?? "";
  }
  if (!name) return { ok: false, message: "Choose a person, or type the name of someone who has no account yet." };
  const { data, error } = await supabase.from("onboardings").insert({ ...f.data, person_name: name }).select("id").single();
  if (error) return denied(error);
  refresh();
  return { ok: true, id: data.id };
}

export async function tickStep(onboardingId: string, stepId: string, done: boolean): Promise<Result> {
  if (isPreview) return PREVIEW;
  const session = await getSession();
  const supabase = await createClient();
  const { error } = done
    ? await supabase.from("onboarding_progress").insert({ onboarding_id: uuid.parse(onboardingId), step_id: uuid.parse(stepId), done_by: session.profile.id })
    : await supabase.from("onboarding_progress").delete().eq("onboarding_id", uuid.parse(onboardingId)).eq("step_id", uuid.parse(stepId));
  if (error && error.code !== "23505") return denied(error);
  refresh();
  return { ok: true };
}

export async function completeOnboarding(id: string, done: boolean): Promise<Result> {
  if (isPreview) return PREVIEW;
  const supabase = await createClient();
  const { error } = await supabase.from("onboardings").update({ completed_at: done ? new Date().toISOString() : null }).eq("id", uuid.parse(id));
  if (error) return denied(error);
  refresh();
  return { ok: true };
}

/* ---------- Tools & access ---------- */

const ToolFields = z.object({
  name: z.string().trim().min(1, "Give the tool a name").max(80),
  category: z.string().trim().min(1).max(60),
  used_for: optText(500),
  url: z.union([z.literal(""), z.null(), z.string().trim().url("Use a full web address, starting with https://").max(500)]).transform((v) => v || null),
  owner_id: optUuid,
  cost_monthly: z.union([z.literal(""), z.null(), z.coerce.number().min(0).max(1_000_000)]).transform((v) => (v === "" || v === null ? null : v)),
  credentials_location: optText(200),
  notes: optText(2000),
});

/** Passwords are never stored: only where they live (e.g. "1Password › Shared"). */
const looksLikeSecret = (s: string | null) => !!s && /(password|wachtwoord|pw)\s*[:=]\s*\S+|sk_live|pk_[a-z0-9]{10,}|[A-Za-z0-9_\-]{32,}/i.test(s);

export async function saveTool(id: string | null, input: z.input<typeof ToolFields>): Promise<Result> {
  if (isPreview) return PREVIEW;
  const f = ToolFields.safeParse(input);
  if (!f.success) return { ok: false, message: f.error.issues[0].message };
  if (looksLikeSecret(f.data.credentials_location) || looksLikeSecret(f.data.notes)) {
    return { ok: false, message: "This looks like a password or key. Store it in your password manager and write only where it lives here." };
  }
  const supabase = await createClient();
  const { error } = id ? await supabase.from("tools").update(f.data).eq("id", uuid.parse(id)) : await supabase.from("tools").insert(f.data);
  if (error) return denied(error);
  refresh();
  return { ok: true };
}

export async function deleteTool(id: string): Promise<Result> {
  if (isPreview) return PREVIEW;
  const supabase = await createClient();
  const { error } = await supabase.from("tools").delete().eq("id", uuid.parse(id));
  if (error) return denied(error);
  refresh();
  return { ok: true };
}

export async function setToolAccess(toolId: string, userId: string, level: "admin" | "user" | "viewer" | null): Promise<Result> {
  if (isPreview) return PREVIEW;
  const supabase = await createClient();
  const { error } = level
    ? await supabase.from("tool_access").upsert({ tool_id: uuid.parse(toolId), user_id: uuid.parse(userId), level })
    : await supabase.from("tool_access").delete().eq("tool_id", uuid.parse(toolId)).eq("user_id", uuid.parse(userId));
  if (error) return denied(error);
  refresh();
  return { ok: true };
}

/* ---------- Department hubs ---------- */

/**
 * Imports a hub's Notion pages (shipped in the repo) into the wiki, in that department, so they can be edited.
 * Pages already imported are left alone: edits made in LEAFS OS are never overwritten.
 */
export async function importHubDocs(slug: string): Promise<Result> {
  if (isPreview) return PREVIEW;
  const { hubBySlug, repoDocs, sourceKey } = await import("@/lib/departments");
  const hub = hubBySlug(slug);
  if (!hub) return { ok: false, message: "Unknown department." };
  const session = await getSession();
  const supabase = await createClient();
  const { data: dept } = await supabase.from("departments").select("id").eq("slug", hub.depts[0]).single();
  if (!dept) return { ok: false, message: "Department not found." };
  if (!session.access.can("wiki.write", dept.id)) return { ok: false, message: "You need wiki edit rights in this department to import pages." };
  const docs = await repoDocs(slug);
  const keys = docs.map((d) => sourceKey(slug, d));
  const { data: existing } = await supabase.from("wiki_pages").select("source_url").in("source_url", keys);
  const have = new Set((existing ?? []).map((r) => r.source_url));
  const rows = docs.map((d, i) => ({ d, i, key: keys[i] })).filter((x) => !have.has(x.key)).map(({ d, i, key }) => ({
    title: d.title, body: d.body, section: d.section, source_url: key, department_id: dept.id, position: i,
    created_by: session.profile.id, updated_by: session.profile.id,
  }));
  if (rows.length) {
    const { error } = await supabase.from("wiki_pages").insert(rows);
    if (error) return denied(error);
  }
  revalidatePath("/operations", "layout");
  revalidatePath("/wiki", "layout");
  return { ok: true, message: rows.length ? `${rows.length} page${rows.length === 1 ? "" : "s"} imported into the wiki.` : "Everything was already imported." };
}

const DeptProfile = z.object({ tagline: optText(200), description: optText(4000), lead_id: optUuid });

export async function saveDepartmentProfile(id: string, input: z.input<typeof DeptProfile>): Promise<Result> {
  if (isPreview) return PREVIEW;
  const f = DeptProfile.safeParse(input);
  if (!f.success) return { ok: false, message: f.error.issues[0].message };
  const supabase = await createClient();
  const { data, error } = await supabase.from("departments").update(f.data).eq("id", uuid.parse(id)).select("id").maybeSingle();
  if (error || !data) return { ok: false, message: "Only admins can edit the department profile." };
  refresh();
  return { ok: true };
}
