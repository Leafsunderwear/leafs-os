"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ArrowRight, CheckCircle2, ExternalLink } from "lucide-react";
import { setCreativeStage } from "../actions";
import { personName } from "@/components/people";
import { buttonClass, cn } from "@/components/ui/primitives";
import { nextStep } from "@/lib/creative-meta";
import type { Creative } from "@/lib/types";

/** One clear line on top of every creative: what has to happen now, and the button that does it. */
export function NextStep({ creative: c, canEdit }: { creative: Creative; canEdit: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const step = nextStep(c);
  const move = (stage: Creative["stage"]) => start(async () => {
    const r = await setCreativeStage(c.id, stage, c.number);
    setError(r.ok ? "" : r.message);
    if (r.ok) router.refresh();
  });

  let action: { label: string; href?: string; stage?: Creative["stage"] } | null = null;
  if (c.stage === "idea") action = c.brief.trim() ? { label: "Move to Brief", stage: "brief" } : { label: "Write the brief", href: "#brief" };
  else if (c.stage === "brief") action = c.assignee_id ? { label: "Start production", stage: "production" } : { label: "Choose a maker", href: "#details" };
  else if (c.stage === "production") action = c.version_count && c.latest_review === "pending" ? { label: "Send to review", stage: "review" } : { label: "Upload a version", href: "#versions" };
  // Review: Approve / Request changes sit right below, so no extra button here.
  else if (c.stage === "review" && c.latest_review === "changes_requested") action = { label: "Upload a new version", href: "#versions" };
  else if (c.stage === "approved") action = { label: "Mark as live", stage: "live" };
  else if (c.stage === "live" && !c.live_url) action = { label: "Add the live link", href: "#details" };

  const tone = step.who === "reviewer" ? "border-[#d9c4ec] bg-[#f7f1fc] [[data-theme=dark]_&]:border-[#4a345e] [[data-theme=dark]_&]:bg-[#221a2b]"
    : c.latest_review === "changes_requested" && !["approved", "live"].includes(c.stage) ? "border-warn-ink/30 bg-warn-bg"
    : c.stage === "live" ? "border-brand/30 bg-brand-tint" : "border-line bg-bg-subtle";
  const who = step.who === "reviewer" ? "Reviewer" : step.who === "maker" ? (c.assignee ? `Maker · ${personName(c.assignee)}` : "Maker") : (c.owner ? `Owner · ${personName(c.owner)}` : "Owner");

  return (
    <div className={cn("flex flex-wrap items-center gap-3 rounded-lg border px-4 py-3", tone)}>
      {c.stage === "live" && c.live_url ? <CheckCircle2 size={18} className="text-brand" /> : <ArrowRight size={18} className="text-ink-2" />}
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="text-[11px] font-medium uppercase tracking-wide text-ink-2">Next step · {who}</span>
        <span className="font-medium">{step.text}</span>
      </div>
      {error && <span role="alert" className="text-xs text-danger">{error}</span>}
      {c.stage === "live" && c.live_url && (
        <a href={c.live_url} target="_blank" rel="noreferrer noopener" className={cn(buttonClass.secondary, "inline-flex items-center gap-1.5")}>Open live ad <ExternalLink size={14} /></a>
      )}
      {action && canEdit && (action.href
        ? <a href={action.href} className={buttonClass.primary}>{action.label}</a>
        : <button type="button" disabled={pending} onClick={() => move(action.stage!)} className={buttonClass.primary}>{pending ? "Saving…" : action.label}</button>)}
    </div>
  );
}
