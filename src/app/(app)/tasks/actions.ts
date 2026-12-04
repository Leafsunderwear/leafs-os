"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { isPreview } from "@/lib/env";
import { getSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";

export interface ActionState {
  ok: boolean;
  message: string;
}

const NewTask = z.object({
  title: z.string().trim().min(1, "Give the task a title").max(500),
  due_date: z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]).optional(),
  priority: z.coerce.number().int().min(0).max(4).default(0),
});

/** Phase 1 tasks are personal and assigned to their creator; project tasks arrive in Phase 2. */
export async function createTask(_prev: ActionState, form: FormData): Promise<ActionState> {
  const parsed = NewTask.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message };
  if (isPreview) return { ok: false, message: "Preview mode: nothing is saved." };

  const session = await getSession();
  const supabase = await createClient();
  const { data: status } = await supabase.from("statuses").select("id").is("project_id", null).eq("name", "To do").single();
  if (!status) return { ok: false, message: "Default statuses are missing. Run the database migrations." };

  const { data: task, error } = await supabase.from("tasks").insert({
    title: parsed.data.title,
    due_date: parsed.data.due_date || null,
    priority: parsed.data.priority,
    status_id: status.id,
    created_by: session.profile.id,
  }).select("id").single();
  if (error || !task) return { ok: false, message: "The task could not be saved." };

  await supabase.from("task_assignees").insert({ task_id: task.id, user_id: session.profile.id, assigned_by: session.profile.id });
  revalidatePath("/tasks");
  revalidatePath("/home");
  return { ok: true, message: "Task added." };
}

export async function setTaskDone(taskId: string, done: boolean) {
  if (isPreview) return;
  z.string().uuid().parse(taskId);
  const supabase = await createClient();
  const { data: status } = await supabase.from("statuses").select("id")
    .is("project_id", null).eq("name", done ? "Done" : "To do").single();
  if (!status) return;
  await supabase.from("tasks").update({ status_id: status.id }).eq("id", taskId);
  revalidatePath("/tasks");
  revalidatePath("/home");
}
