"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { isPreview } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

export interface Result { ok: boolean; message?: string }
const PREVIEW: Result = { ok: false, message: "Preview mode: nothing is saved." };
const uuid = z.string().uuid();
const money = z.coerce.number().finite().min(0).max(100_000_000);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date");
const optText = (max: number) => z.union([z.literal(""), z.null(), z.string().trim().max(max)]).transform((v) => v || null);
const refresh = () => revalidatePath("/finance");
const fail = (e: { message: string; code?: string }): Result => ({ ok: false, message: e.code === "42501" || e.message.includes("row-level") ? "Only founders can change finance figures." : "Not saved." });

const AssumptionFields = z.object({
  cogs_per_unit: money,
  cogs_overrides: z.array(z.object({ product: z.string().trim().min(1).max(200), cost: money })).max(50),
  fulfilment_per_order: money,
  payment_fee_pct: z.coerce.number().min(0).max(0.2),
  payment_fee_fixed: money,
  links: z.array(z.object({ title: z.string().trim().min(1).max(120), url: z.string().trim().url("Links need a full web address").max(1000) })).max(20),
});

export async function saveAssumptions(input: z.input<typeof AssumptionFields>): Promise<Result> {
  if (isPreview) return PREVIEW;
  const f = AssumptionFields.safeParse(input);
  if (!f.success) return { ok: false, message: f.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase.from("finance_settings").upsert({ key: "assumptions", doc: f.data, updated_at: new Date().toISOString() });
  if (error) return fail(error);
  refresh();
  return { ok: true, message: "Saved." };
}

const CostFields = z.object({
  name: z.string().trim().min(1, "Name the cost").max(120),
  category: z.enum(["software", "salaries", "freelancers", "marketing", "fulfilment", "office", "finance", "other"]),
  amount: money,
  frequency: z.enum(["monthly", "yearly", "one_off"]),
  start_date: date,
  end_date: z.union([z.literal(""), z.null(), date]).transform((v) => v || null),
  note: optText(1000),
});

export async function saveCost(id: string | null, input: z.input<typeof CostFields>): Promise<Result> {
  if (isPreview) return PREVIEW;
  const f = CostFields.safeParse(input);
  if (!f.success) return { ok: false, message: f.error.issues[0].message };
  if (f.data.end_date && f.data.end_date < f.data.start_date) return { ok: false, message: "The end date is before the start date." };
  const supabase = await createClient();
  const { error } = id ? await supabase.from("finance_costs").update(f.data).eq("id", uuid.parse(id)) : await supabase.from("finance_costs").insert(f.data);
  if (error) return fail(error);
  refresh();
  return { ok: true };
}

export async function deleteCost(id: string): Promise<Result> {
  if (isPreview) return PREVIEW;
  const supabase = await createClient();
  const { error } = await supabase.from("finance_costs").delete().eq("id", uuid.parse(id));
  if (error) return fail(error);
  refresh();
  return { ok: true };
}

const CashFields = z.object({
  date,
  kind: z.enum(["balance", "in", "out"]),
  amount: z.coerce.number().finite().min(-100_000_000).max(100_000_000),
  account: optText(80),
  description: optText(300),
});

export async function saveCash(input: z.input<typeof CashFields>): Promise<Result> {
  if (isPreview) return PREVIEW;
  const f = CashFields.safeParse(input);
  if (!f.success) return { ok: false, message: f.error.issues[0].message };
  if (f.data.kind !== "balance" && f.data.amount < 0) return { ok: false, message: "Enter planned payments as positive amounts; choose 'in' or 'out'." };
  const supabase = await createClient();
  const { error } = await supabase.from("finance_cash").insert(f.data);
  if (error) return fail(error);
  refresh();
  return { ok: true };
}

export async function deleteCash(id: string): Promise<Result> {
  if (isPreview) return PREVIEW;
  const supabase = await createClient();
  const { error } = await supabase.from("finance_cash").delete().eq("id", uuid.parse(id));
  if (error) return fail(error);
  refresh();
  return { ok: true };
}
