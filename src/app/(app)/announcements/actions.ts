"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { isPreview } from "@/lib/env";
import { getSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";

export interface FormState { ok: boolean; message: string }

const NewAnnouncement = z.object({
  title: z.string().trim().min(1, "Add a title").max(200),
  body: z.string().trim().min(1, "Write the announcement").max(10000),
  audience: z.enum(["company", "department"]),
  department_id: z.union([z.literal(""), z.string().uuid()]),
  pinned: z.literal("on").optional(),
});

export async function publishAnnouncement(_prev: FormState, form: FormData): Promise<FormState> {
  const parsed = NewAnnouncement.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message };
  if (isPreview) return { ok: false, message: "Preview mode: nothing is saved." };
  const a = parsed.data;
  if (a.audience === "department" && !a.department_id) return { ok: false, message: "Choose the department." };
  const session = await getSession();
  const supabase = await createClient();
  const { error } = await supabase.from("announcements").insert({
    title: a.title, body: a.body, audience: a.audience, department_id: a.audience === "department" ? a.department_id : null,
    pinned: a.pinned === "on", author_id: session.profile.id,
  });
  if (error) return { ok: false, message: error.code === "42501" ? "You can't publish to that audience." : "The announcement could not be published." };
  revalidatePath("/announcements");
  revalidatePath("/home");
  return { ok: true, message: "Published." };
}

export async function setPinned(id: string, pinned: boolean) {
  if (isPreview) return;
  const supabase = await createClient();
  await supabase.from("announcements").update({ pinned }).eq("id", z.string().uuid().parse(id));
  revalidatePath("/announcements");
  revalidatePath("/home");
}

export async function deleteAnnouncement(id: string) {
  if (isPreview) return;
  const supabase = await createClient();
  await supabase.from("announcements").delete().eq("id", z.string().uuid().parse(id));
  revalidatePath("/announcements");
  revalidatePath("/home");
}
