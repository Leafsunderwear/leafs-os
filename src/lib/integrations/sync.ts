import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { addDays, localDate } from "@/lib/time";
import { commslayerConfigured, syncCommslayer } from "./commslayer";
import { klaviyoConfigured, syncKlaviyo } from "./klaviyo";
import { metaConfigured, syncMeta } from "./meta";
import { shopifyConfigured, syncShopify } from "./shopify";
import type { MetricRow, Source, SyncResult } from "./types";

/** First sync fetches 90 days of history; later syncs refresh the last 14 days (late refunds, resolutions). */
const BACKFILL_DAYS = 90;
const REFRESH_DAYS = 14;

/**
 * Runs the daily sync for every configured source. Uses the service role because no user is signed in
 * (cron); callers must check that the request is the cron job or a founder. Sources are independent:
 * one failing does not stop the others.
 */
export async function runSync(only?: Source[]): Promise<SyncResult[]> {
  const db = createAdminClient();
  const { data: status } = await db.from("integration_status").select("source, last_ok_at");
  const lastOk = new Map((status ?? []).map((s) => [s.source as Source, s.last_ok_at as string | null]));
  const to = localDate();
  const fromFor = (s: Source) => addDays(to, -((lastOk.get(s) ? REFRESH_DAYS : BACKFILL_DAYS) - 1));

  const jobs: { source: Source; configured: boolean; run: (from: string) => Promise<{ rows: MetricRow[]; details?: Record<string, unknown>; inventory?: unknown[] }> }[] = [
    { source: "shopify", configured: shopifyConfigured(), run: (from) => syncShopify(from, to) },
    { source: "klaviyo", configured: klaviyoConfigured(), run: (from) => syncKlaviyo(from, to) },
    { source: "commslayer", configured: commslayerConfigured(), run: (from) => syncCommslayer(from, to) },
    { source: "meta", configured: metaConfigured(), run: (from) => syncMeta(from, to) },
  ];

  const results = await Promise.all(jobs.filter((j) => !only || only.includes(j.source)).map(async (j): Promise<SyncResult> => {
    const now = new Date().toISOString();
    if (!j.configured) {
      await db.from("integration_status").upsert({ source: j.source, status: "not_configured", message: "No API credentials set on the server.", last_run_at: now });
      return { source: j.source, status: "not_configured", message: "Not connected", rows: 0 };
    }
    try {
      const from = fromFor(j.source);
      const out = await j.run(from);
      // Upsert in batches; the primary key makes re-syncing a day replace its numbers.
      const stamped = out.rows.map((r) => ({ ...r, dimension: r.dimension ?? "", updated_at: now }));
      for (let i = 0; i < stamped.length; i += 1000) {
        const { error } = await db.from("metrics_daily").upsert(stamped.slice(i, i + 1000));
        if (error) throw new Error(`Saving figures failed: ${error.message}`);
      }
      if (out.inventory) {
        const inv = (out.inventory as { variant_id: string }[]).map((v) => ({ ...v, updated_at: now }));
        if (inv.length) {
          const { error } = await db.from("inventory_levels").upsert(inv);
          if (error) throw new Error(`Saving stock failed: ${error.message}`);
        }
        // Variants no longer active disappear from the stock list.
        await db.from("inventory_levels").delete().lt("updated_at", now);
      }
      const message = `${stamped.length} figures for ${from} – ${to}`;
      await db.from("integration_status").upsert({ source: j.source, status: "ok", message, last_run_at: now, last_ok_at: now, details: out.details ?? {} });
      return { source: j.source, status: "ok", message, rows: stamped.length, details: out.details };
    } catch (e) {
      const message = (e as Error).message.slice(0, 500);
      await db.from("integration_status").upsert({ source: j.source, status: "error", message, last_run_at: now, last_ok_at: lastOk.get(j.source) ?? null });
      return { source: j.source, status: "error", message, rows: 0 };
    }
  }));
  return results;
}
