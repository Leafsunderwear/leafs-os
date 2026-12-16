import "server-only";
import { createClient as createSupabase } from "@supabase/supabase-js";
import { databankConfigured } from "@/lib/research";

/**
 * Meta Ad Library scraping — ONLY on a button press (Mitch, 16 Dec: never automatic).
 * A run scrapes the followed Facebook pages with Apify (curious_coder/facebook-ads-library-scraper,
 * $0.75 per 1,000 ads), with a hard spend cap per run. When the run has finished, the next status check imports
 * the ads into the databank via its import-meta-ads function.
 */

export const ACTOR = "curious_coder~facebook-ads-library-scraper";
export const PRICE_PER_AD_USD = 0.00075;
export const MAX_CHARGE_USD = 5; // hard cap per run, whatever the settings

export function apifyConfigured() {
  return !!process.env.APIFY_TOKEN;
}

function db() {
  if (!databankConfigured()) throw new Error("The databank is not connected.");
  return createSupabase(process.env.DATABANK_URL!, process.env.DATABANK_SERVICE_KEY!, { auth: { persistSession: false } });
}

export interface FollowedPage { id: number; naam: string; merk: string | null; url: string; actief: boolean; laatst_bijgewerkt: string | null }
export interface ScrapeRun {
  runId: string; datasetId: string; startedAt: string; startedBy: string; pages: number; limitPerPage: number; period: string;
  maxUsd: number; status: string; imported?: { nieuw: number; bijgewerkt: number; at: string } | null; error?: string | null; costUsd?: number | null;
}

export async function getFollowedPages(): Promise<FollowedPage[]> {
  if (!databankConfigured()) return [];
  const { data } = await db().from("bronnen").select("id, naam, merk, url, actief, laatst_bijgewerkt").eq("platform", "meta_ads").order("merk").order("naam");
  return (data ?? []) as FollowedPage[];
}

export async function addFollowedPage(input: { naam: string; merk: string; url: string }) {
  const { error } = await db().from("bronnen").insert({ naam: input.naam, merk: input.merk, url: input.url, platform: "meta_ads", actief: true, frequentie: "handmatig" });
  if (error) throw new Error(error.message);
}
export async function setFollowedPage(id: number, actief: boolean | null) {
  const q = actief === null ? db().from("bronnen").delete().eq("id", id).eq("platform", "meta_ads") : db().from("bronnen").update({ actief }).eq("id", id).eq("platform", "meta_ads");
  const { error } = await q;
  if (error) throw new Error(error.message);
}

async function getSetting<T>(key: string): Promise<T | null> {
  const { data } = await db().from("instellingen").select("waarde").eq("sleutel", key).maybeSingle();
  if (!data?.waarde) return null;
  try { return JSON.parse(data.waarde) as T; } catch { return data.waarde as unknown as T; }
}
async function setSetting(key: string, value: unknown) {
  const { error } = await db().from("instellingen").upsert({ sleutel: key, waarde: typeof value === "string" ? value : JSON.stringify(value) });
  if (error) throw new Error(error.message);
}

export const getLastRun = () => getSetting<ScrapeRun>("ads_laatste_run");

export function estimateUsd(pages: number, limitPerPage: number) {
  // The actor may go up to ~30 ads over the limit per page.
  return Math.min(MAX_CHARGE_USD, pages * (limitPerPage + 30) * PRICE_PER_AD_USD + 0.01);
}

/** Starts one paid run. Refuses while another run is still busy. */
export async function startScrape(opts: { limitPerPage: number; period: "" | "last7d" | "last30d"; startedBy: string }): Promise<ScrapeRun> {
  if (!apifyConfigured()) throw new Error("APIFY_TOKEN is not set in Vercel.");
  const last = await getLastRun();
  if (last && ["READY", "RUNNING"].includes(last.status)) throw new Error("A scrape is already running. Wait until it has finished.");
  const pages = (await getFollowedPages()).filter((p) => p.actief);
  if (!pages.length) throw new Error("Add at least one Facebook page to follow first.");
  const limit = Math.min(500, Math.max(10, Math.round(opts.limitPerPage)));
  const maxUsd = Math.round(estimateUsd(pages.length, limit) * 100) / 100;
  const input = {
    urls: pages.map((p) => ({ url: p.url })),
    limitPerSource: limit,
    count: pages.length * limit,
    "scrapePageAds.period": opts.period,
    "scrapePageAds.activeStatus": "all",
    "scrapePageAds.sortBy": "impressions_desc",
    "scrapePageAds.countryCode": "ALL",
  };
  const res = await fetch(`https://api.apify.com/v2/acts/${ACTOR}/runs?maxTotalChargeUsd=${maxUsd}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.APIFY_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok) throw new Error(`Apify could not start the run (${res.status}): ${(await res.text()).slice(0, 200)}`);
  const { data } = (await res.json()) as { data: { id: string; defaultDatasetId: string; status: string } };
  const run: ScrapeRun = {
    runId: data.id, datasetId: data.defaultDatasetId, startedAt: new Date().toISOString(), startedBy: opts.startedBy,
    pages: pages.length, limitPerPage: limit, period: opts.period, maxUsd, status: data.status, imported: null,
  };
  await setSetting("ads_laatste_run", run);
  return run;
}

/** Checks the last run; once it has finished, imports its ads into the databank (once). */
export async function refreshScrape(): Promise<ScrapeRun | null> {
  const run = await getLastRun();
  if (!run || run.imported || ["FAILED", "ABORTED", "TIMED-OUT"].includes(run.status)) return run;
  const res = await fetch(`https://api.apify.com/v2/actor-runs/${run.runId}`, { headers: { Authorization: `Bearer ${process.env.APIFY_TOKEN}` }, cache: "no-store" });
  if (!res.ok) return run;
  const { data } = (await res.json()) as { data: { status: string; usageTotalUsd?: number; chargedEventCounts?: Record<string, number> } };
  run.status = data.status;
  run.costUsd = data.usageTotalUsd ?? null;
  if (data.status === "SUCCEEDED") {
    const token = await getSetting<string>("import_token");
    let nieuw = 0, bijgewerkt = 0;
    for (let offset = 0; offset < 20_000; offset += 1000) {
      const r = await fetch(`${process.env.DATABANK_URL}/functions/v1/import-meta-ads`, {
        method: "POST", headers: { "Content-Type": "application/json", "x-import-token": String(token) },
        body: JSON.stringify({ dataset: run.datasetId, offset, limit: 1000 }),
      });
      const out = (await r.json().catch(() => ({}))) as { ok?: boolean; opgehaald?: number; nieuw?: number; bijgewerkt?: number; fout?: string };
      if (!out.ok) { run.error = out.fout ?? `Import failed (${r.status})`; break; }
      nieuw += out.nieuw ?? 0; bijgewerkt += out.bijgewerkt ?? 0;
      if ((out.opgehaald ?? 0) < 1000) break;
    }
    if (!run.error) {
      run.imported = { nieuw, bijgewerkt, at: new Date().toISOString() };
      await db().from("bronnen").update({ laatst_bijgewerkt: new Date().toISOString() }).eq("platform", "meta_ads").eq("actief", true);
    }
  }
  await setSetting("ads_laatste_run", run);
  return run;
}
