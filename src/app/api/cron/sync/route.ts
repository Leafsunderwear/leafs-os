import { NextResponse } from "next/server";
import { runSync } from "@/lib/integrations/sync";

export const runtime = "nodejs";
export const maxDuration = 300;

/** Daily Command Center sync, called by Vercel Cron with `Authorization: Bearer $CRON_SECRET`. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Not allowed" }, { status: 401 });
  }
  const results = await runSync();
  return NextResponse.json({ results });
}
