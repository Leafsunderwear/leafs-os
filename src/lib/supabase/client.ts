"use client";

import { createBrowserClient } from "@supabase/ssr";

/** Browser Supabase client; stores the session in cookies so the server sees it too. */
export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "",
  );
}
