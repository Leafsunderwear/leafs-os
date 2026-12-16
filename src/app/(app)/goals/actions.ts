"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { isPreview } from "@/lib/env";
import { getSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";

export interface FormState { ok: boolean; message: string }
const PREVIEW: FormState = { ok: false, message: "Preview mode: nothing is saved." };
const uuid = z.string().uuid();
const number = z.coerce.number({ message: "Enter a number" }).finite();

const NewGoal = z.object({
  title: z.string().trim().min(1, "Give the goal a title").max(300),
  description: z.string().max(5000).optional(),
  level: z.enum(["company", "department", "personal"]),
  department_id: z.union([z.literal(""), uuid]),
  owner_id: uuid,
  parent_id: z.union([z.literal(""), uuid]).optional(),
  period: z.string().trim().max(20).optional(),
  due_date: z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]),
  unit: z.string().trim().max(10),
  start_value: number,
  target_value: number,
  metric: z.union([z.literal(""), z.enum(["revenue", "net_sales", "orders", "new_customers", "aov", "conversion", "sessions", "email_revenue", "meta_spend", "roas", "mer"])]).optional(),
  category: z.union([z.literal(""), z.enum(["revenue", "growth", "customer", "brand", "operations", "team"])]).optional(),
  metric_start: z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]).optional(),
});

export async function createGoal(_prev: FormState, form: FormData): Promise<FormState> {
  const parsed = NewGoal.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message };
  if (isPreview) return PREVIEW;
  const g = parsed.data;
  if (g.level === "department" && !g.department_id) return { ok: false, message: "Choose a department for a department goal." };
  const session = await getSession();
  const supabase = await createClient();
  const { data, error } = await supabase.from("goals").insert({
    title: g.title, description: g.description || null, level: g.level, department_id: g.department_id || null,
    owner_id: g.owner_id, parent_id: g.parent_id || null, period: g.period || null, due_date: g.due_date || null,
    unit: g.unit, start_value: g.start_value, target_value: g.target_value, current_value: g.start_value,
    category: g.category || null,
    metric: g.metric || null, metric_start: g.metric ? g.metric_start || new Date().toISOString().slice(0, 10) : null,
    created_by: session.profile.id,
  }).select("id").single();
  if (error || !data) {
    return { ok: false, message: error?.code === "42501" ? "You can't set goals at that level." : "The goal could not be saved." };
  }
  revalidatePath("/goals");
  revalidatePath("/home");
  redirect(`/goals/${g.parent_id || data.id}`);
}

const Update = z.object({
  goal_id: uuid,
  value: number,
  status: z.enum(["on_track", "at_risk", "off_track", "done"]),
  note: z.string().trim().max(2000).optional(),
});

export async function addGoalUpdate(_prev: FormState, form: FormData): Promise<FormState> {
  const parsed = Update.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message };
  if (isPreview) return PREVIEW;
  const session = await getSession();
  const supabase = await createClient();
  const { error } = await supabase.from("goal_updates").insert({
    goal_id: parsed.data.goal_id, value: parsed.data.value, status: parsed.data.status,
    note: parsed.data.note || null, author_id: session.profile.id,
  });
  if (error) return { ok: false, message: "Only the owner or someone who manages goals can post an update." };
  revalidatePath(`/goals/${parsed.data.goal_id}`);
  revalidatePath("/goals");
  revalidatePath("/home");
  return { ok: true, message: "Progress updated." };
}

export async function archiveGoal(goalId: string) {
  if (isPreview) return;
  const supabase = await createClient();
  await supabase.from("goals").update({ archived_at: new Date().toISOString() }).eq("id", uuid.parse(goalId));
  revalidatePath("/goals");
  redirect("/goals");
}
