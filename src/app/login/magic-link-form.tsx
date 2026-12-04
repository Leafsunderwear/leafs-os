"use client";

import { useActionState } from "react";
import { buttonClass, inputClass } from "@/components/ui/primitives";
import { sendMagicLink, type MagicLinkState } from "./actions";

export function MagicLinkForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState<MagicLinkState, FormData>(sendMagicLink, { sent: false, error: "" });
  if (state.sent) {
    return <p role="status" className="text-sm text-ink-body">If this address has been invited, a sign-in link is on its way. Check your inbox.</p>;
  }
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="next" value={next} />
      <label className="flex flex-col gap-1.5 text-xs font-medium text-ink-2">
        Email address
        <input name="email" type="email" required autoComplete="email" className={inputClass} />
      </label>
      {state.error && <p role="alert" className="text-sm text-danger">{state.error}</p>}
      <button type="submit" disabled={pending} className={buttonClass.secondary}>{pending ? "Sending…" : "Email me a sign-in link"}</button>
    </form>
  );
}
