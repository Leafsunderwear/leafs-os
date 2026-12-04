"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

/**
 * Invitation and some email links from Supabase Auth arrive as `#access_token=…&refresh_token=…`.
 * The server never sees the part after `#`, so this picks it up in the browser, stores the session
 * in cookies and continues to the dashboard. Error fragments go to the login page with a message.
 */
export function AuthHashHandler() {
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const hash = window.location.hash.startsWith("#") ? window.location.hash.slice(1) : "";
    if (!hash) return;
    const params = new URLSearchParams(hash);
    const accessToken = params.get("access_token");
    const refreshToken = params.get("refresh_token");

    if (params.get("error") || params.get("error_code")) {
      window.location.replace("/login?error=callback");
      return;
    }
    if (!accessToken || !refreshToken) return;

    setBusy(true);
    createClient()
      .auth.setSession({ access_token: accessToken, refresh_token: refreshToken })
      .then(({ error }) => window.location.replace(error ? "/login?error=callback" : "/home"))
      .catch(() => window.location.replace("/login?error=callback"));
  }, []);

  if (!busy) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-bg">
      <p role="status" className="text-sm text-ink-2">Signing you in…</p>
    </div>
  );
}
