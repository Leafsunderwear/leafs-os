"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { isPreview } from "@/lib/env";
import { askResearch, researchConfigured, type Source } from "@/lib/research";
import { getSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";

export interface ChatMessage { id: string; role: "user" | "assistant"; content: string; sources: Source[]; created_at: string }
export interface SendResult { ok: boolean; message?: string; chatId?: string; reply?: ChatMessage }

const text = z.string().trim().min(1, "Type a question").max(4000);

/** Saves the question, asks the assistant, saves the answer with its sources. Chats are private to their owner (RLS). */
export async function sendResearchMessage(chatId: string | null, input: string): Promise<SendResult> {
  const q = text.safeParse(input);
  if (!q.success) return { ok: false, message: q.error.issues[0].message };
  if (isPreview) return { ok: false, message: "Preview mode: nothing is saved." };
  const session = await getSession();
  if (!session.access.canAnywhere("research.use")) return { ok: false, message: "You don't have access to Research." };
  if (!researchConfigured()) return { ok: false, message: "The databank is not connected yet (DATABANK_URL and DATABANK_SERVICE_KEY in Vercel)." };
  const supabase = await createClient();
  let id = chatId;
  if (!id) {
    const { data, error } = await supabase.from("research_chats").insert({ title: q.data.slice(0, 80), owner_id: session.profile.id }).select("id").single();
    if (error || !data) return { ok: false, message: "The chat could not be created." };
    id = data.id as string;
  }
  const { error: e1 } = await supabase.from("research_messages").insert({ chat_id: id, role: "user", content: q.data });
  if (e1) return { ok: false, message: "Your question could not be saved." };
  const { data: history } = await supabase.from("research_messages").select("role, content").eq("chat_id", id).order("created_at");
  let answer: { text: string; sources: Source[] };
  try {
    answer = await askResearch((history ?? []) as { role: "user" | "assistant"; content: string }[]);
  } catch (e) {
    return { ok: false, chatId: id, message: `The assistant could not answer: ${(e as Error).message}` };
  }
  const { data: saved, error: e2 } = await supabase.from("research_messages")
    .insert({ chat_id: id, role: "assistant", content: answer.text, sources: answer.sources }).select("id, role, content, sources, created_at").single();
  await supabase.from("research_chats").update({ updated_at: new Date().toISOString() }).eq("id", id);
  revalidatePath("/research");
  if (e2 || !saved) return { ok: false, chatId: id, message: "The answer could not be saved." };
  return { ok: true, chatId: id, reply: saved as ChatMessage };
}

export async function deleteResearchChat(chatId: string): Promise<{ ok: boolean }> {
  if (isPreview) return { ok: false };
  const supabase = await createClient();
  const { error } = await supabase.from("research_chats").delete().eq("id", z.string().uuid().parse(chatId));
  revalidatePath("/research");
  return { ok: !error };
}

/* ---------- Meta Ad Library: scraping only on a button press ---------- */

async function canScrape() {
  const s = await getSession();
  // Starting a paid run is for founders and admins only.
  return !isPreview && s.access.canAnywhere("research.use") && s.access.isSuperAdmin ? s : null;
}

export async function startAdScrape(input: { limitPerPage: number; period: "" | "last7d" | "last30d" }): Promise<{ ok: boolean; message: string }> {
  const s = await canScrape();
  if (!s) return { ok: false, message: "Only founders can start a scrape." };
  const { startScrape } = await import("@/lib/ad-library");
  const p = z.object({ limitPerPage: z.number().int().min(10).max(500), period: z.enum(["", "last7d", "last30d"]) }).safeParse(input);
  if (!p.success) return { ok: false, message: "Invalid settings." };
  try {
    const run = await startScrape({ ...p.data, startedBy: s.profile.full_name ?? s.profile.email });
    revalidatePath("/research");
    return { ok: true, message: `Started: ${run.pages} pages, max $${run.maxUsd.toFixed(2)}.` };
  } catch (e) {
    return { ok: false, message: (e as Error).message };
  }
}

export async function refreshAdScrape() {
  const s = await getSession();
  if (isPreview || !s.access.canAnywhere("research.use")) return null;
  const { refreshScrape } = await import("@/lib/ad-library");
  try { return await refreshScrape(); } catch { return null; }
}

const PageInput = z.object({
  naam: z.string().trim().min(1, "Give the page a name").max(120),
  merk: z.string().trim().min(1, "Which brand is it?").max(80),
  url: z.string().trim().max(500).refine((u) => /^\d{6,}$/.test(u) || /^https:\/\/(www\.)?facebook\.com\//i.test(u),
    "Paste the page's Ad Library link (best), its facebook.com link, or its page ID"),
});

const BrandInput = z.object({
  merk: z.string().trim().min(1, "Give the brand a name").max(80),
  soort: z.enum(["competitor", "inspiration"]),
  actief: z.boolean(),
  landen: z.array(z.string().regex(/^([A-Z]{2}|ALL)$/)).min(1, "Pick at least one country").max(30),
  alleen_actief: z.boolean(),
  media: z.enum(["all", "video", "image"]),
  notities: z.string().trim().max(1000).nullable(),
});

export async function saveTrackedBrand(input: z.input<typeof BrandInput>, oldName?: string): Promise<{ ok: boolean; message: string }> {
  const s = await canScrape();
  if (!s) return { ok: false, message: "Only founders can change which brands are tracked." };
  const b = BrandInput.safeParse(input);
  if (!b.success) return { ok: false, message: b.error.issues[0].message };
  const { saveBrand } = await import("@/lib/ad-library");
  try { await saveBrand({ ...b.data, notities: b.data.notities || null }, oldName); } catch (e) { return { ok: false, message: (e as Error).message }; }
  revalidatePath("/research");
  return { ok: true, message: "" };
}

export async function deleteTrackedBrand(merk: string): Promise<{ ok: boolean; message: string }> {
  const s = await canScrape();
  if (!s) return { ok: false, message: "Only founders can change which brands are tracked." };
  const { deleteBrand } = await import("@/lib/ad-library");
  try { await deleteBrand(z.string().min(1).max(80).parse(merk)); } catch (e) { return { ok: false, message: (e as Error).message }; }
  revalidatePath("/research");
  return { ok: true, message: "" };
}

export async function addAdPage(input: z.input<typeof PageInput>): Promise<{ ok: boolean; message: string }> {
  const s = await canScrape();
  if (!s) return { ok: false, message: "Only founders can change which pages are followed." };
  const p = PageInput.safeParse(input);
  if (!p.success) return { ok: false, message: p.error.issues[0].message };
  const { addFollowedPage } = await import("@/lib/ad-library");
  try { await addFollowedPage(p.data); } catch (e) { return { ok: false, message: (e as Error).message }; }
  revalidatePath("/research");
  return { ok: true, message: "" };
}

export async function updateAdPage(id: number, actief: boolean | null): Promise<{ ok: boolean; message: string }> {
  const s = await canScrape();
  if (!s) return { ok: false, message: "Only founders can change which pages are followed." };
  const { setFollowedPage } = await import("@/lib/ad-library");
  try { await setFollowedPage(z.number().int().parse(id), actief); } catch (e) { return { ok: false, message: (e as Error).message }; }
  revalidatePath("/research");
  return { ok: true, message: "" };
}
