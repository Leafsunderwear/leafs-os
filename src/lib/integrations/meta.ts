import "server-only";
import { fetchJson, num, type MetricRow } from "./types";

const API = "https://graph.facebook.com/v26.0";

export function metaConfigured() {
  return !!(process.env.META_ACCESS_TOKEN && process.env.META_AD_ACCOUNT_ID);
}

/** Accepts "act_123", "123" or a pasted URL containing act=123. */
export function adAccount() {
  const raw = process.env.META_AD_ACCOUNT_ID!.trim();
  const digits = raw.match(/(\d{6,})/)?.[1];
  if (!digits) throw new Error("META_AD_ACCOUNT_ID should be the ad account number (e.g. act_1234567890).");
  return `act_${digits}`;
}

type Action = { action_type: string; value: string };
type InsightRow = {
  date_start: string;
  campaign_id?: string;
  campaign_name?: string;
  spend?: string;
  impressions?: string;
  clicks?: string;
  inline_link_clicks?: string;
  actions?: Action[];
  action_values?: Action[];
};

/**
 * Purchases as Meta counts them. "omni_purchase" combines web, app and offline; older setups only report
 * the pixel event. We take the first that exists so nothing is counted twice.
 */
const PURCHASE_TYPES = ["omni_purchase", "purchase", "offsite_conversion.fb_pixel_purchase"];
export function pick(list: Action[] | undefined, types = PURCHASE_TYPES) {
  for (const t of types) {
    const hit = list?.find((a) => a.action_type === t);
    if (hit) return num(hit.value);
  }
  return 0;
}

async function insights(params: Record<string, string>): Promise<InsightRow[]> {
  const q = new URLSearchParams({ ...params, access_token: process.env.META_ACCESS_TOKEN!, limit: "500" });
  let url: string | null = `${API}/${adAccount()}/insights?${q}`;
  const out: InsightRow[] = [];
  for (let page = 0; url && page < 40; page++) {
    const r = await fetchJson(url, { timeoutMs: 60_000 });
    const b = r.body as { data?: InsightRow[]; paging?: { next?: string }; error?: { message?: string; code?: number } } | null;
    if (!r.ok || !b?.data) {
      const m = b?.error?.message ?? `HTTP ${r.status}`;
      // Never echo the request URL: it carries the access token.
      throw new Error(`Meta Ads: ${m.replace(/access_token=[^&\s]+/g, "access_token=…")}`.slice(0, 400));
    }
    out.push(...b.data);
    url = b.paging?.next ?? null;
  }
  return out;
}

/**
 * Daily account totals (spend, impressions, link clicks, purchases and purchase value as Meta attributes
 * them, using the ad account's own attribution setting) and the same per campaign.
 * Dates are in the ad account's time zone.
 */
export async function syncMeta(from: string, to: string) {
  const fields = "spend,impressions,clicks,inline_link_clicks,actions,action_values";
  const base = { time_range: JSON.stringify({ since: from, until: to }), time_increment: "1" };
  const [account, campaigns] = await Promise.all([
    insights({ ...base, level: "account", fields }),
    insights({ ...base, level: "campaign", fields: `campaign_id,campaign_name,${fields}` }),
  ]);
  const rows: MetricRow[] = [];
  const push = (metric: string, date: string, value: number, dimension = "") => rows.push({ source: "meta", metric, date, dimension, value });

  for (const r of account) {
    push("spend", r.date_start, num(r.spend));
    push("impressions", r.date_start, num(r.impressions));
    push("link_clicks", r.date_start, num(r.inline_link_clicks));
    push("purchases", r.date_start, pick(r.actions));
    push("purchase_value", r.date_start, pick(r.action_values));
  }
  for (const r of campaigns) {
    const name = (r.campaign_name || r.campaign_id || "Unnamed campaign").slice(0, 200);
    push("campaign_spend", r.date_start, num(r.spend), name);
    push("campaign_purchases", r.date_start, pick(r.actions), name);
    push("campaign_purchase_value", r.date_start, pick(r.action_values), name);
  }
  return { rows, details: { account: adAccount(), days: account.length, campaigns: new Set(campaigns.map((c) => c.campaign_id)).size } };
}
