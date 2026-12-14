"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Pencil, Plus, Trash2, X } from "lucide-react";
import { deleteCampaign, saveCampaign } from "./actions";
import { buttonClass, cn, inputClass } from "@/components/ui/primitives";
import type { Campaign } from "@/lib/marketing";
import type { Person } from "@/lib/types";

const CHANNELS = ["Meta", "TikTok", "Email", "SMS", "Website", "Influencers", "Other"];
const COLORS = ["#005c28", "#2f6fbf", "#c2410c", "#7c3aed", "#b45309", "#0f766e", "#be185d", "#6b716e"];

export function CampaignButton({ campaign, people }: { campaign?: Campaign; people: Person[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={campaign ? buttonClass.secondary : buttonClass.primary}>
        {campaign ? <><Pencil size={14} />Edit</> : <><Plus size={15} />New campaign</>}
      </button>
      {open && <CampaignDialog campaign={campaign} people={people} onClose={() => setOpen(false)} />}
    </>
  );
}

function CampaignDialog({ campaign, people, onClose }: { campaign?: Campaign; people: Person[]; onClose: () => void }) {
  const router = useRouter();
  const [f, setF] = useState({
    name: campaign?.name ?? "", objective: campaign?.objective ?? "", channels: campaign?.channels ?? ["Meta"], status: campaign?.status ?? "planning",
    start_date: campaign?.start_date ?? "", end_date: campaign?.end_date ?? "", budget: campaign?.budget === null || campaign?.budget === undefined ? "" : String(campaign.budget),
    owner_id: campaign?.owner_id ?? "", meta_match: campaign?.meta_match ?? "", color: campaign?.color ?? COLORS[0], notes: campaign?.notes ?? "",
  });
  const [error, setError] = useState("");
  const [pending, go] = useTransition();
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const save = () => go(async () => {
    const r = await saveCampaign(campaign?.id ?? null, { ...f, budget: f.budget.replace(",", "."), status: f.status as Campaign["status"] });
    if (!r.ok) { setError(r.message ?? "Not saved."); return; }
    onClose();
    if (!campaign && r.id) router.push(`/marketing/${r.id}`); else router.refresh();
  });
  return (
    <div role="dialog" aria-modal="true" aria-label="Campaign" className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col gap-4 overflow-y-auto rounded-lg border border-line bg-bg p-5 shadow-lg" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between"><h2 className="text-[15px] font-semibold">{campaign ? "Edit campaign" : "New campaign"}</h2>
          <button type="button" onClick={onClose} className={buttonClass.ghost} aria-label="Close"><X size={16} /></button></div>
        <label className="flex flex-col gap-1.5 text-sm"><span className="font-medium">Name</span><input autoFocus value={f.name} onChange={set("name")} maxLength={160} className={inputClass} placeholder="e.g. Green boxer back in stock" /></label>
        <label className="flex flex-col gap-1.5 text-sm"><span className="font-medium">Goal</span><input value={f.objective} onChange={set("objective")} maxLength={1000} className={inputClass} placeholder="e.g. Sell out the restock at MER 2.5+" /></label>
        <fieldset className="flex flex-col gap-1.5 text-sm"><legend className="mb-1.5 font-medium">Channels</legend>
          <div className="flex flex-wrap gap-2">
            {CHANNELS.map((c) => {
              const on = f.channels.includes(c);
              return <button key={c} type="button" aria-pressed={on} onClick={() => setF({ ...f, channels: on ? f.channels.filter((x) => x !== c) : [...f.channels, c] })}
                className={cn("rounded-full border px-3 py-1 text-xs", on ? "border-brand bg-brand-tint text-brand" : "border-line text-ink-2")}>{c}</button>;
            })}
          </div>
        </fieldset>
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1.5 text-sm"><span className="font-medium">Start</span><input type="date" value={f.start_date} onChange={set("start_date")} className={inputClass} /></label>
          <label className="flex flex-col gap-1.5 text-sm"><span className="font-medium">End</span><input type="date" value={f.end_date} onChange={set("end_date")} className={inputClass} /></label>
          <label className="flex flex-col gap-1.5 text-sm"><span className="font-medium">Status</span>
            <select value={f.status} onChange={set("status")} className={inputClass}><option value="planning">Planning</option><option value="live">Live</option><option value="done">Done</option><option value="cancelled">Cancelled</option></select></label>
          <label className="flex flex-col gap-1.5 text-sm"><span className="font-medium">Budget (€)</span><input inputMode="decimal" value={f.budget} onChange={set("budget")} className={inputClass} /></label>
          <label className="flex flex-col gap-1.5 text-sm"><span className="font-medium">Owner</span>
            <select value={f.owner_id} onChange={set("owner_id")} className={inputClass}><option value="">Nobody</option>{people.map((p) => <option key={p.id} value={p.id}>{p.full_name ?? p.email}</option>)}</select></label>
          <div className="flex flex-col gap-1.5 text-sm"><span className="font-medium">Color</span>
            <div className="flex h-9 flex-wrap items-center gap-1.5">{COLORS.map((c) => <button key={c} type="button" aria-label={`Color ${c}`} aria-pressed={c === f.color} onClick={() => setF({ ...f, color: c })} className={cn("h-6 w-6 rounded-full border-2", c === f.color ? "border-ink" : "border-transparent")} style={{ background: c }} />)}</div></div>
        </div>
        <label className="flex flex-col gap-1.5 text-sm"><span className="font-medium">Meta campaign name contains</span>
          <input value={f.meta_match} onChange={set("meta_match")} maxLength={120} className={inputClass} placeholder="e.g. Q1 Launch" />
          <span className="text-xs text-ink-2">Spend and results come from every Meta campaign whose name contains this text, within the campaign dates.</span></label>
        <label className="flex flex-col gap-1.5 text-sm"><span className="font-medium">Notes</span><textarea value={f.notes} onChange={set("notes")} rows={3} maxLength={4000} className={cn(inputClass, "h-auto py-2")} /></label>
        {error && <p className="text-sm text-danger">{error}</p>}
        <div className="flex items-center gap-2">
          {campaign && <button type="button" disabled={pending} className={buttonClass.danger}
            onClick={() => go(async () => { if (window.confirm(`Remove ${campaign.name}? Linked creatives stay.`)) { const r = await deleteCampaign(campaign.id); if (r.ok) router.push("/marketing"); else setError(r.message ?? ""); } })}><Trash2 size={14} />Remove</button>}
          <div className="flex-1" />
          <button type="button" onClick={onClose} className={buttonClass.ghost}>Cancel</button>
          <button type="button" disabled={pending} onClick={save} className={buttonClass.primary}>Save</button>
        </div>
      </div>
    </div>
  );
}
