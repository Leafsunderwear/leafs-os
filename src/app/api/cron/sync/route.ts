import { NextResponse } from "next/server";
import { runSync } from "@/lib/integrations/sync";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const maxDuration = 300;

const MIN_GAP_HOURS = 6;

/**
 * Daily Command Center sync, called by Vercel Cron.
 *
 * With CRON_SECRET set, Vercel sends `Authorization: Bearer $CRON_SECRET` and only that call is accepted.
 * Without it, the endpoint still runs, but at most once every MIN_GAP_HOURS: the only thing a caller can
 * trigger is a read-only refresh of aggregated figures, and it never returns any data.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret) {
    if (req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "Not allowed" }, { status: 401 });
  } else {
    const db = createAdminClient();
    const { data } = await db.from("integration_status").select("last_run_at").order("last_run_at", { ascending: false }).limit(1);
    const last = data?.[0]?.last_run_at ? new Date(data[0].last_run_at).getTime() : 0;
    if (Date.now() - last < MIN_GAP_HOURS * 3600_000) return NextResponse.json({ skipped: "ran recently" });
  }
  const results = await runSync();
  return NextResponse.json({ ok: results.every((r) => r.status !== "error") });
}
