"use client";

import { useActionState, useState } from "react";
import { createCreative, type FormState } from "./actions";
import { personName } from "@/components/people";
import { buttonClass, cn, inputClass } from "@/components/ui/primitives";
import { CHANNEL_LABEL, FORMAT_LABEL, PRODUCT_OPTIONS } from "@/lib/creative-meta";
import type { Person } from "@/lib/types";

const label = "flex flex-col gap-1.5 text-xs font-medium text-ink-2";

/** New creative: the code is the name; everything else can be filled in later on the creative itself. */
export function NewCreativeForm({ open: initiallyOpen, people, departmentId, campaigns }: {
  open: boolean; people: Person[]; departmentId: string; campaigns: { id: string; name: string }[];
}) {
  const [open, setOpen] = useState(initiallyOpen);
  const [state, action, pending] = useActionState<FormState, FormData>(createCreative, { ok: false, message: "" });
  if (!open) return <div><button type="button" onClick={() => setOpen(true)} className={buttonClass.primary}>+ New creative</button></div>;

  return (
    <form action={action} className="flex flex-col gap-4 rounded-lg border border-line bg-bg-subtle p-5">
      <input type="hidden" name="department_id" value={departmentId} />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <label className={label}>Creative name (code)
          <input name="title" required maxLength={300} autoFocus placeholder="e.g. LF-0142" className={cn(inputClass, "bg-bg font-mono")} />
        </label>
        <label className={label}>Product
          <select name="product" defaultValue={PRODUCT_OPTIONS[0]} className={cn(inputClass, "bg-bg")}>
            {PRODUCT_OPTIONS.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </label>
      </div>
      <div className={cn("grid grid-cols-2 gap-4", campaigns.length ? "md:grid-cols-5" : "md:grid-cols-4")}>
        <label className={label}>Format
          <select name="format" defaultValue="video" className={cn(inputClass, "bg-bg")}>{Object.entries(FORMAT_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        </label>
        <label className={label}>Channel
          <select name="channel" defaultValue="meta" className={cn(inputClass, "bg-bg")}>{Object.entries(CHANNEL_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        </label>
        <label className={label}>Maker
          <select name="assignee_id" defaultValue="" className={cn(inputClass, "bg-bg")}>
            <option value="">Not yet</option>
            {people.map((p) => <option key={p.id} value={p.id}>{personName(p)}</option>)}
          </select>
        </label>
        <label className={label}>Due<input name="due_date" type="date" className={cn(inputClass, "bg-bg")} /></label>
        {campaigns.length > 0 && (
          <label className={label}>Campaign
            <select name="campaign_id" defaultValue="" className={cn(inputClass, "bg-bg")}>
              <option value="">None</option>
              {campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
        )}
      </div>
      {state.message && <p role="alert" className="text-sm text-danger">{state.message}</p>}
      <div className="flex items-center gap-2">
        <button type="submit" disabled={pending} className={buttonClass.primary}>{pending ? "Creating…" : "Create creative"}</button>
        <button type="button" onClick={() => setOpen(false)} className={buttonClass.ghost}>Cancel</button>
        <span className="ml-auto text-xs text-ink-2">Brief, versions and review follow on the creative itself.</span>
      </div>
    </form>
  );
}
