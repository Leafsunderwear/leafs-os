"use client";

import { useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { buttonClass, cn, inputClass } from "@/components/ui/primitives";

type Mode = { kind: "loading" } | { kind: "enroll"; factorId: string; qr: string; secret: string } | { kind: "verify"; factorId: string } | { kind: "error"; message: string };

/**
 * Two-step sign-in with an authenticator app (Google Authenticator, 1Password, Authy…).
 * First time: scan the QR code and confirm a code. After that: only the 6-digit code at each new sign-in.
 */
export function TwoStep() {
  const [mode, setMode] = useState<Mode>({ kind: "loading" });
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      const supabase = createClient();
      const { data, error } = await supabase.auth.mfa.listFactors();
      if (error) return setMode({ kind: "error", message: error.message });
      const verified = data.totp.find((f) => f.status === "verified");
      if (verified) return setMode({ kind: "verify", factorId: verified.id });
      // Remove half-finished enrolments so a fresh QR code can be made.
      for (const f of data.all.filter((f) => f.status === "unverified")) await supabase.auth.mfa.unenroll({ factorId: f.id });
      const en = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: `LEAFS OS ${new Date().toISOString().slice(0, 10)}` });
      if (en.error) return setMode({ kind: "error", message: en.error.message });
      setMode({ kind: "enroll", factorId: en.data.id, qr: en.data.totp.qr_code, secret: en.data.totp.secret });
    })();
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode.kind !== "enroll" && mode.kind !== "verify") return;
    setBusy(true);
    setError("");
    const { error } = await createClient().auth.mfa.challengeAndVerify({ factorId: mode.factorId, code: code.replace(/\s/g, "") });
    if (error) {
      setBusy(false);
      setError(error.message.toLowerCase().includes("invalid") ? "That code is not right. Check the time on your phone and try the newest code." : error.message);
      return;
    }
    window.location.assign("/home");
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-2 text-brand"><ShieldCheck size={20} /><span className="text-sm font-medium">Two-step sign-in</span></div>
      {mode.kind === "loading" && <p className="text-sm text-ink-2">One moment…</p>}
      {mode.kind === "error" && <p role="alert" className="text-sm text-danger">{mode.message}</p>}
      {mode.kind === "enroll" && (
        <div className="flex flex-col gap-3">
          <h1 className="text-[22px] font-semibold tracking-[-0.02em]">Protect your admin account</h1>
          <p className="text-sm leading-relaxed text-ink-body">
            You can change who has access to LEAFS OS, so your account needs a second step. Scan this code with an authenticator app
            (Google Authenticator, Microsoft Authenticator, 1Password or Authy), then type the 6-digit code it shows.
          </p>
          {/* eslint-disable-next-line @next/next/no-img-element -- SVG data URI from Supabase */}
          <img src={mode.qr} alt="QR code for your authenticator app" className="h-48 w-48 self-center rounded-lg border border-line bg-white p-2" />
          <details className="text-xs text-ink-2">
            <summary className="cursor-pointer">Can&rsquo;t scan? Enter this key instead</summary>
            <code className="mt-1 block break-all rounded bg-bg-muted px-2 py-1 font-mono">{mode.secret}</code>
          </details>
        </div>
      )}
      {mode.kind === "verify" && (
        <div className="flex flex-col gap-2">
          <h1 className="text-[22px] font-semibold tracking-[-0.02em]">Enter your code</h1>
          <p className="text-sm text-ink-body">Open your authenticator app and type the 6-digit code for LEAFS OS.</p>
        </div>
      )}
      {(mode.kind === "enroll" || mode.kind === "verify") && (
        <form onSubmit={submit} className="flex flex-col gap-3">
          <input value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" autoComplete="one-time-code" autoFocus
            placeholder="123 456" aria-label="6-digit code" maxLength={7} className={cn(inputClass, "text-center font-mono text-lg tracking-[0.3em]")} />
          {error && <p role="alert" className="text-sm text-danger">{error}</p>}
          <button type="submit" disabled={busy || code.replace(/\s/g, "").length !== 6} className={buttonClass.primary}>{busy ? "Checking…" : "Continue"}</button>
        </form>
      )}
      <form action="/auth/signout" method="post"><button type="submit" className="text-xs text-ink-2 hover:text-ink">Sign out</button></form>
    </div>
  );
}
