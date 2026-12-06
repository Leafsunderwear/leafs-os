import "server-only";
import { createClient } from "@supabase/supabase-js";
import { supabaseUrl } from "@/lib/env";

/**
 * Service-role client. Bypasses RLS, so it is used only where no user session exists or Supabase
 * Auth requires it: sending invitations, blocking deactivated accounts, and the daily Command Center
 * sync (cron), always after the caller was checked (permission or CRON_SECRET).
 * The key never reaches the browser: this module is server-only.
 */
export function createAdminClient() {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) throw new Error("SUPABASE_SECRET_KEY is not set");
  return createClient(supabaseUrl, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
