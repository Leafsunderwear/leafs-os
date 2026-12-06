"use client";

import { useActionState, useState } from "react";
import { createCreative, type FormState } from "./actions";
import { personName } from "@/components/people";
import { buttonClass, cn, inputClass } from "@/components/ui/primitives";
import { CHANNEL_LABEL, FORMAT_LABEL } from "@/lib/creative-meta";
import type { Department, Person } from "@/lib/types";

const label = "flex flex-col gap-1.5 text-xs font-medium text-ink-2";

export function NewCreativeForm({ open: initiallyOpen, people, departments, defaultDept }: {
  open: boolean; people: Person[]; departments: Department[]; defaultDept: string;
}) {
  const [open, setOpen] = useState(initiallyOpen);
  const [state, action, pending] = useActionState<FormState, FormData>(createCreative, { ok: false, message: "" });
  if (!open) return <div><button type="button" onClick={() => setOpen(true)} className={buttonClass.primary}>+ New creative</button></div>;

  return (
    <form action={action} className="flex flex-col gap-4 rounded-lg border border-line bg-bg-subtle p-5">
      <label className={label}>Working title
        <input name="title" required maxLength={300} autoFocus placeholder="Waistband after 50 washes" className={cn(inputClass, "bg-bg")} />
      </label>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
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
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <label className={label}>Product<input name="product" maxLength={200} placeholder="Boxer — Forest green" className={cn(inputClass, "bg-bg")} /></label>
        <label className={label}>Angle<input name="angle" maxLength={300} placeholder="Durability" className={cn(inputClass, "bg-bg")} /></label>
        <label className={label}>Hook<input name="hook" maxLength={300} placeholder="“50 washes later — still flat”" className={cn(inputClass, "bg-bg")} /></label>
      </div>
      {departments.length > 1 ? (
        <label className={cn(label, "max-w-xs")}>Department
          <select name="department_id" defaultValue={defaultDept} className={cn(inputClass, "bg-bg")}>{departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
        </label>
      ) : <input type="hidden" name="department_id" value={defaultDept} />}
      {state.message && <p role="alert" className="text-sm text-danger">{state.message}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={pending} className={buttonClass.primary}>{pending ? "Creating…" : "Create creative"}</button>
        <button type="button" onClick={() => setOpen(false)} className={buttonClass.ghost}>Cancel</button>
      </div>
    </form>
  );
}
