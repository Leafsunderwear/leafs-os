"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { isPreview } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

export interface Result { ok: boolean; message?: string; id?: string }
const uuid = z.string().uuid();
const date = z.union([z.literal(""), z.null(), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]).transform((v) => v || null);
const optText = (max: number) => z.union([z.literal(""), z.null(), z.string().trim().max(max)]).transform((v) => v || null);

const Fields = z.object({
  name: z.string().trim().min(1, "Name the campaign").max(160),
  objective: optText(1000),
  channels: z.array(z.string().max(40)).max(10),
  status: z.enum(["planning", "live", "done", "cancelled"]),
  start_date: date,
  end_date: date,
  budget: z.union([z.literal(""), z.null(), z.coerce.number().min(0).max(10_000_000)]).transform((v) => (v === "" || v === null ? null : v)),
  owner_id: z.union([z.literal(""), z.null(), uuid]).transform((v) => v || null),
  meta_match: optText(120),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  notes: optText(4000),
});

export async function saveCampaign(id: string | null, input: z.input<typeof Fields>): Promise<Result> {
  if (isPreview) return { ok: false, message: "Preview mode: nothing is saved." };
  const f = Fields.safeParse(input);
  if (!f.success) return { ok: false, message: f.error.issues[0].message };
  if (f.data.start_date && f.data.end_date && f.data.end_date < f.data.start_date) return { ok: false, message: "The end date is before the start date." };
  const supabase = await createClient();
  const q = id ? supabase.from("campaigns").update(f.data).eq("id", uuid.parse(id)).select("id").single() : supabase.from("campaigns").insert(f.data).select("id").single();
  const { data, error } = await q;
  if (error) return { ok: false, message: error.message.includes("row-level") ? "Only people who manage marketing can change campaigns." : "Not saved." };
  revalidatePath("/marketing", "layout");
  revalidatePath("/creative");
  return { ok: true, id: data.id };
}

export async function deleteCampaign(id: string): Promise<Result> {
  if (isPreview) return { ok: false, message: "Preview mode: nothing is saved." };
  const supabase = await createClient();
  const { error } = await supabase.from("campaigns").delete().eq("id", uuid.parse(id));
  if (error) return { ok: false, message: "Not removed." };
  revalidatePath("/marketing", "layout");
  revalidatePath("/creative");
  return { ok: true };
}
