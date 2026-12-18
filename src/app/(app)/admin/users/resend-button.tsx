"use client";

import { useState, useTransition } from "react";
import { resendInvitation } from "../actions";
import { buttonClass } from "@/components/ui/primitives";

export function ResendButton({ id }: { id: string }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <span className="flex items-center gap-2">
      {msg && <span role="status" className={`text-xs ${msg.ok ? "text-positive" : "text-danger"}`}>{msg.text}</span>}
      <button type="button" disabled={pending} className={buttonClass.ghost}
        onClick={() => start(async () => { const r = await resendInvitation(id); setMsg({ ok: r.ok, text: r.message }); })}>
        {pending ? "Sending…" : "Send again"}
      </button>
    </span>
  );
}
