import "server-only";
import { claudeError, claudeKey } from "@/lib/studio/server/providers/claude";
import { createClient as createSupabase, type SupabaseClient } from "@supabase/supabase-js";
import { CLAUDE_MODEL } from "@/lib/studio/server/providers/models";

/**
 * Research assistant (feedback 16 Dec): a chat over the LEAFS databank — 130k+ customer quotes
 * (Trustpilot, Amazon, Reddit, TikTok, YouTube, Instagram, Facebook) and the Meta Ad Library ads of the brands we follow.
 *
 * The databank is a separate Supabase project whose tables only the service role can read. The key lives on the
 * server only (Vercel env DATABANK_URL + DATABANK_SERVICE_KEY) and the assistant can only call the read-only
 * search functions below: it cannot change the databank.
 */

export function databankConfigured() {
  return !!process.env.DATABANK_URL && !!process.env.DATABANK_SERVICE_KEY;
}
export function researchConfigured() {
  return databankConfigured() && !!process.env.ANTHROPIC_API_KEY;
}

let client: SupabaseClient | null = null;
function databank() {
  if (!databankConfigured()) throw new Error("The databank is not connected (DATABANK_URL and DATABANK_SERVICE_KEY are missing).");
  client ??= createSupabase(process.env.DATABANK_URL!, process.env.DATABANK_SERVICE_KEY!, { auth: { persistSession: false } });
  return client;
}

export interface DatabankOverview {
  klanttaal: number; per_bron: Record<string, number>; merken: string[] | null;
  advertenties: number; advertenties_actief: number; gevolgde_paginas: number; laatste_ads_import: string | null;
}
export async function getDatabankOverview(): Promise<DatabankOverview | null> {
  if (!databankConfigured()) return null;
  const { data, error } = await databank().rpc("databank_overzicht");
  if (error) throw new Error(error.message);
  return data as DatabankOverview;
}
export async function getAdOverview() {
  if (!databankConfigured()) return [];
  const { data } = await databank().rpc("advertentie_overzicht");
  return (data ?? []) as { merk: string; totaal: number; actief: number; video: number; beeld: number; langst_dagen: number | null; nieuw_7d: number }[];
}

/** A quote or ad the answer is based on, shown under the answer so every claim can be checked. */
export interface Source {
  kind: "quote" | "ad";
  id: string;
  label: string;
  text: string;
  link: string | null;
  meta?: string;
  image?: string | null;
}

const TOOLS = [
  {
    name: "search_customer_language",
    description: "Full-text search in 130k+ real customer quotes about underwear (reviews, comments, posts). Use short keyword queries; websearch syntax works (\"rides up\" OR chafing -socks). Filter by brand (e.g. OddBalls, Bamigo, Step One, BOXR, KHAIZEN, SAXX, Shinesty, On That Ass, Undiemeister) or source (Trustpilot, Amazon, Reddit, TikTok, YouTube, Instagram, Facebook), and by star rating (1–2 = complaints, 4–5 = praise). Most text is English or Dutch: search in both languages when relevant.",
    input_schema: { type: "object", properties: {
      query: { type: "string" }, brand: { type: "string" }, source: { type: "string" },
      min_rating: { type: "integer", minimum: 1, maximum: 5 }, max_rating: { type: "integer", minimum: 1, maximum: 5 },
      limit: { type: "integer", minimum: 1, maximum: 40 },
    } },
  },
  {
    name: "count_customer_language",
    description: "How often a topic comes up, per source and brand, with average rating. Use it to say how big a pain point is before quoting it.",
    input_schema: { type: "object", properties: { query: { type: "string" }, brand: { type: "string" } } },
  },
  {
    name: "search_ads",
    description: "Search the Meta Ad Library ads of competitor brands in the databank. Results are sorted by how long the ad has run (long-running ads are usually profitable) and by variants (the same creative in many ads = being scaled). Filter by brand, active only, media type (video, image, carousel) and minimum days running.",
    input_schema: { type: "object", properties: {
      query: { type: "string" }, brand: { type: "string" }, active_only: { type: "boolean" },
      media_type: { type: "string", enum: ["video", "image", "carousel"] }, min_days: { type: "integer" }, limit: { type: "integer", minimum: 1, maximum: 30 },
    } },
  },
  {
    name: "ads_overview",
    description: "Per brand: total ads, active ads, video vs image, longest-running ad in days, and new ads in the last 7 days. Use it to see which brands are pushing hardest right now.",
    input_schema: { type: "object", properties: {} },
  },
] as const;

const SYSTEM = `You are the research assistant inside LEAFS OS, the company system of LEAFS: men's bamboo boxer briefs (95% bamboo viscose, 5% elastane) for the Netherlands and Belgium. Brand line "The Unseen Standard": underwear so comfortable you forget you wear it. Key product benefits: doesn't ride up, anti-chafe panels, waistband that doesn't roll, soft and moisture-wicking. 30-Day First Pair Guarantee.

You answer questions and create ad concepts using ONLY what the databank tools return. Rules:
- Search before you answer. Use several searches with different keywords (English and Dutch) when useful.
- Quote customers verbatim and keep the quote short. Never invent quotes, numbers, brands or ads. If the data does not show something, say so.
- Give sizes: how often something comes up (count_customer_language), how long an ad has run, how many variants.
- No medical claims for LEAFS (no "prevents eczema", "antibacterial" etc.).
- When asked for concepts: base each one on what is working for competitors (long-running or scaled ads) and on real customer language. For each concept give: name, angle, hook (first 3 seconds), format (e.g. UGC talking head, problem-solution demo, drama-style), script outline in 4–6 beats, on-screen text, and which quotes/ads it is based on. Write ad copy for LEAFS in Dutch (je/jij), the explanation in English.
- If the ad library is still empty, say that the Meta Ad Library import has not run yet, and work from customer language only.
- Be concise and structured: short headings and bullets. Reply in the language of the question.`;

type ToolInput = Record<string, unknown>;

/**
 * Real customer phrases about common underwear pain points, for ad copy (AI Studio → Recreate).
 * Low-rated reviews of other brands = the problems LEAFS solves. Empty when the databank is not connected.
 */
export async function painQuotes(perTopic = 3): Promise<string[]> {
  if (!databankConfigured()) return [];
  const topics = ["schuren", "kruipt omhoog", "tailleband", "zweet", "chafing", "ride up"];
  const out: string[] = [];
  await Promise.all(topics.map(async (q) => {
    const { data } = await databank().rpc("zoek_klanttaal", { q, p_merk: null, p_bron: null, p_min_rating: null, p_max_rating: 3, max_rows: perTopic });
    for (const r of (data ?? []) as { tekst: string }[]) out.push(`[${q}] ${r.tekst.replace(/\s+/g, " ").slice(0, 220)}`);
  }));
  return out.slice(0, 18);
}

async function runTool(name: string, input: ToolInput, sources: Source[]): Promise<unknown> {
  const db = databank();
  const lim = (v: unknown, max: number, def: number) => Math.min(max, Math.max(1, Number(v) || def));
  if (name === "search_customer_language") {
    const { data, error } = await db.rpc("zoek_klanttaal", {
      q: (input.query as string) ?? null, p_merk: (input.brand as string) || null, p_bron: (input.source as string) || null,
      p_min_rating: input.min_rating ?? null, p_max_rating: input.max_rating ?? null, max_rows: lim(input.limit, 40, 20),
    });
    if (error) return { error: error.message };
    const rows = (data ?? []) as { id: string; bron: string; merk: string | null; rating: number | null; datum: string | null; titel: string | null; tekst: string; link: string | null }[];
    for (const r of rows) if (!sources.some((s) => s.id === r.id)) {
      sources.push({ kind: "quote", id: r.id, label: [r.bron, r.merk].filter(Boolean).join(" · "), text: r.tekst.slice(0, 400), link: r.link, meta: r.rating ? `${r.rating}★` : undefined });
    }
    return rows.map((r) => ({ id: r.id, source: r.bron, brand: r.merk, rating: r.rating, date: r.datum?.slice(0, 10), title: r.titel, text: r.tekst }));
  }
  if (name === "count_customer_language") {
    const { data, error } = await db.rpc("tel_klanttaal", { q: (input.query as string) ?? null, p_merk: (input.brand as string) || null });
    return error ? { error: error.message } : data;
  }
  if (name === "search_ads") {
    const { data, error } = await db.rpc("zoek_advertenties", {
      q: (input.query as string) ?? null, p_merk: (input.brand as string) || null, alleen_actief: !!input.active_only,
      p_media: (input.media_type as string) || null, min_dagen: input.min_days ?? null, max_rows: lim(input.limit, 30, 15),
    });
    if (error) return { error: error.message };
    const rows = (data ?? []) as { id: string; merk: string | null; pagina_naam: string | null; media_type: string | null; start_datum: string | null; dagen: number | null; actief: boolean | null; varianten: number | null; titel: string | null; tekst: string | null; cta: string | null; link: string | null; thumbnail_url: string | null; snapshot_url: string | null }[];
    for (const r of rows) if (!sources.some((s) => s.id === r.id)) {
      sources.push({ kind: "ad", id: r.id, label: r.merk ?? r.pagina_naam ?? "Ad", text: (r.tekst ?? r.titel ?? "").slice(0, 300), link: r.snapshot_url, image: r.thumbnail_url,
        meta: [r.media_type, r.dagen !== null ? `${r.dagen} days` : null, r.varianten && r.varianten > 1 ? `${r.varianten} variants` : null, r.actief ? "active" : null].filter(Boolean).join(" · ") });
    }
    return rows.map((r) => ({ ...r, thumbnail_url: undefined }));
  }
  if (name === "ads_overview") {
    const { data, error } = await db.rpc("advertentie_overzicht");
    return error ? { error: error.message } : data;
  }
  return { error: `Unknown tool ${name}` };
}

interface Msg { role: "user" | "assistant"; content: unknown }

/** One assistant turn: Claude with the databank tools, up to 8 tool rounds. Returns the answer and its sources. */
export async function askResearch(history: { role: "user" | "assistant"; content: string }[]): Promise<{ text: string; sources: Source[] }> {
  const key = claudeKey();
  if (!key) throw new Error("ANTHROPIC_API_KEY is not set.");
  const messages: Msg[] = history.slice(-16).map((m) => ({ role: m.role, content: m.content }));
  const sources: Source[] = [];
  for (let round = 0; round < 8; round++) {
    const res = await fetch(`${process.env.ANTHROPIC_BASE_URL || "https://api.anthropic.com"}/v1/messages`, {
      method: "POST",
      headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model: process.env.RESEARCH_MODEL || CLAUDE_MODEL, max_tokens: 4000, system: SYSTEM, tools: TOOLS, messages }),
    });
    if (!res.ok) throw await claudeError(res);
    const out = (await res.json()) as { stop_reason: string; content: ({ type: "text"; text: string } | { type: "tool_use"; id: string; name: string; input: ToolInput })[] };
    messages.push({ role: "assistant", content: out.content });
    const calls = out.content.filter((b): b is { type: "tool_use"; id: string; name: string; input: ToolInput } => b.type === "tool_use");
    if (out.stop_reason !== "tool_use" || !calls.length) {
      const text = out.content.filter((b): b is { type: "text"; text: string } => b.type === "text").map((b) => b.text).join("\n\n").trim();
      return { text: text || "I could not find an answer in the databank.", sources: sources.slice(0, 40) };
    }
    const results = await Promise.all(calls.map(async (c) => {
      let r: unknown;
      try { r = await runTool(c.name, c.input ?? {}, sources); } catch (e) { r = { error: (e as Error).message }; }
      return { type: "tool_result", tool_use_id: c.id, content: JSON.stringify(r).slice(0, 60_000) };
    }));
    messages.push({ role: "user", content: results });
  }
  return { text: "This question needed more searching than one answer allows. Try a narrower question.", sources };
}
