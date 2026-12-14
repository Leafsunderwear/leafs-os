"use server";

import { revalidatePath } from "next/cache";
import { isPreview } from "@/lib/env";
import { runSync } from "@/lib/integrations/sync";
import { getSession } from "@/lib/session";

/** "Sync now" for people who see the whole Command Center. The daily cron does the same at 05:00. */
export async function syncNow(): Promise<{ ok: boolean; message: string }> {
  const session = await getSession();
  if (!session.access.canAnywhere("commandcenter.read")) return { ok: false, message: "Only people with the full Command Center can start a sync." };
  if (isPreview) return { ok: false, message: "Preview mode: demonstration data is not synced." };
  const results = await runSync();
  revalidatePath("/command-center");
  revalidatePath("/customer-success");
  revalidatePath("/home");
  const failed = results.filter((r) => r.status === "error");
  const off = results.filter((r) => r.status === "not_configured").map((r) => r.source);
  return {
    ok: failed.length === 0,
    message: [
      ...results.filter((r) => r.status === "ok").map((r) => `${r.source}: ${r.message}`),
      ...failed.map((r) => `${r.source}: ${r.message}`),
      off.length ? `Not connected: ${off.join(", ")}` : "",
    ].filter(Boolean).join(" · "),
  };
}
