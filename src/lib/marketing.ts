import "server-only";
import { isPreview } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { localDate } from "@/lib/time";
import type { Person } from "@/lib/types";

export type CampaignStatus = "planning" | "live" | "done" | "cancelled";
export interface Campaign {
  id: string; name: string; objective: string | null; channels: string[]; status: CampaignStatus;
  start_date: string | null; end_date: string | null; budget: number | null; owner: Person | null; owner_id: string | null;
  meta_match: string | null; color: string; notes: string | null;
}
export interface CampaignResults { spend: number; purchases: number; value: number; roas: number | null; matched: string[] }

export const CHANNELS = ["Meta", "TikTok", "Email", "SMS", "Website", "Influencers", "Other"];
export const STATUS_LABEL: Record<CampaignStatus, string> = { planning: "Planning", live: "Live", done: "Done", cancelled: "Cancelled" };

export async function getCampaigns(): Promise<Campaign[]> {
  if (isPreview) return DEMO;
  const supabase = await createClient();
  const { data } = await supabase.from("campaigns").select("*, owner:profiles!campaigns_owner_id_fkey(id, full_name, email, avatar_url)")
    .order("start_date", { ascending: true, nullsFirst: false });
  return ((data ?? []) as unknown as Campaign[]).map((c) => ({ ...c, budget: c.budget === null ? null : Number(c.budget) }));
}

/** Lightweight list for pickers (Creative Studio). Empty when the user cannot see Marketing. */
export async function getCampaignOptions(): Promise<{ id: string; name: string; color: string }[]> {
  if (isPreview) return DEMO.map((c) => ({ id: c.id, name: c.name, color: c.color }));
  const supabase = await createClient();
  const { data } = await supabase.from("campaigns").select("id, name, color").neq("status", "cancelled").order("name");
  return data ?? [];
}

/**
 * Meta results for each campaign: every Meta campaign whose name contains the campaign's "Meta match"
 * text, within the campaign's dates (or the last 90 days without dates).
 */
export async function getCampaignResults(campaigns: Campaign[]): Promise<Map<string, CampaignResults>> {
  const out = new Map<string, CampaignResults>();
  const withMatch = campaigns.filter((c) => c.meta_match?.trim());
  if (!withMatch.length) return out;
  const today = localDate();
  const from = withMatch.map((c) => c.start_date ?? "2000-01-01").sort()[0];
  type Row = { metric: string; date: string; dimension: string; value: number };
  let rows: Row[] = [];
  if (isPreview) {
    const { demoMetrics } = await import("@/lib/demo-metrics");
    rows = demoMetrics(from < "2026-01-01" ? "2026-09-16" : from, today).filter((r) => r.source === "meta") as Row[];
  } else {
    const supabase = await createClient();
    for (let offset = 0; offset < 50_000; offset += 1000) {
      const { data } = await supabase.from("metrics_daily").select("metric, date, dimension, value").eq("source", "meta")
        .in("metric", ["campaign_spend", "campaign_purchases", "campaign_purchase_value"]).gte("date", from).lte("date", today)
        .order("date").order("metric").order("dimension").range(offset, offset + 999);
      rows.push(...((data ?? []) as Row[]));
      if (!data || data.length < 1000) break;
    }
  }
  for (const c of withMatch) {
    const needle = c.meta_match!.trim().toLowerCase();
    const lo = c.start_date ?? "0000", hi = c.end_date ?? today;
    const mine = rows.filter((r) => r.dimension.toLowerCase().includes(needle) && r.date >= lo && r.date <= hi);
    const sum = (m: string) => mine.filter((r) => r.metric === m).reduce((a, r) => a + Number(r.value), 0);
    const spend = sum("campaign_spend"), value = sum("campaign_purchase_value");
    out.set(c.id, { spend, purchases: sum("campaign_purchases"), value, roas: spend ? value / spend : null, matched: [...new Set(mine.map((r) => r.dimension))] });
  }
  return out;
}

const DEMO: Campaign[] = [
  { id: "cp-1", name: "Launch Q1 — Black boxer", objective: "First 500 customers at MER 2.5+", channels: ["Meta", "Email"], status: "live", start_date: "2026-12-01", end_date: "2027-01-31", budget: 12000, owner: null, owner_id: null, meta_match: "Prospecting", color: "#005c28", notes: null },
  { id: "cp-2", name: "Green boxer back in stock", objective: "Sell out the restock", channels: ["Email", "SMS", "Meta"], status: "planning", start_date: "2027-01-15", end_date: "2027-02-10", budget: 3000, owner: null, owner_id: null, meta_match: "Retargeting", color: "#2f6fbf", notes: null },
  { id: "cp-3", name: "Valentine's packs", objective: null, channels: ["Meta", "Website"], status: "planning", start_date: "2027-02-01", end_date: "2027-02-14", budget: 2500, owner: null, owner_id: null, meta_match: null, color: "#be185d", notes: null },
];
