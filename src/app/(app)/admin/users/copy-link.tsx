"use client";

import { useState, useTransition } from "react";
import { Check, Copy, Link2 } from "lucide-react";
import type { AdminState } from "../actions";
import { buttonClass, cn } from "@/components/ui/primitives";

/** Shows a personal link with a copy button. The link is shown once; making a new one replaces it. */
export function LinkBox({ state }: { state: AdminState }) {
  const [copied, setCopied] = useState(false);
  if (!state.link) return null;
  return (
    <div className="flex flex-col gap-1.5 rounded-lg border border-brand/40 bg-brand-tint/40 p-3">
      <span className="text-xs text-ink-body">{state.message}</span>
      <div className="flex items-center gap-2">
        <code className="min-w-0 flex-1 truncate rounded bg-bg px-2 py-1.5 font-mono text-xs">{state.link}</code>
        <button type="button" className={cn(buttonClass.secondary, "inline-flex items-center gap-1.5")}
          onClick={async () => { await navigator.clipboard.writeText(state.link!); setCopied(true); setTimeout(() => setCopied(false), 2000); }}>
          {copied ? <Check size={14} /> : <Copy size={14} />}{copied ? "Copied" : "Copy"}
        </button>
      </div>
      <span className="text-[11px] text-ink-2">Send it privately (WhatsApp, Slack, mail). Don’t open it yourself — it would sign you in as them.</span>
    </div>
  );
}

/** Button that asks the server for a fresh link, then shows it. */
export function LinkButton({ label, make }: { label: string; make: () => Promise<AdminState> }) {
  const [pending, start] = useTransition();
  const [state, setState] = useState<AdminState | null>(null);
  return (
    <span className="flex flex-col items-start gap-2">
      <button type="button" disabled={pending} className={cn(buttonClass.ghost, "inline-flex items-center gap-1.5")}
        onClick={() => start(async () => setState(await make()))}>
        <Link2 size={14} />{pending ? "Making link…" : label}
      </button>
      {state && (state.link ? <LinkBox state={state} /> : <span role="status" className="text-xs text-danger">{state.message}</span>)}
    </span>
  );
}
