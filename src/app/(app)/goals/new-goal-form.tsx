"use client";

import { useActionState, useState } from "react";
import { createGoal, type FormState } from "./actions";
import { personName } from "@/components/people";
import { buttonClass, inputClass } from "@/components/ui/primitives";
import type { Department, Goal, Person } from "@/lib/types";

const label = "flex flex-col gap-1.5 text-xs font-medium text-ink-2";

function currentQuarter() {
  const d = new Date();
  return `${d.getFullYear()}-Q${Math.floor(d.getMonth() / 3) + 1}`;
}

export function NewGoalForm({ open: initiallyOpen, departments, people, parents, me, canCompany, deptWritable, parentId }: {
  open: boolean; departments: Department[]; people: Person[]; parents: Goal[]; me: string;
  canCompany: boolean; deptWritable: string[]; parentId?: string;
}) {
  const [open, setOpen] = useState(initiallyOpen);
  const [level, setLevel] = useState(canCompany ? "company" : deptWritable.length ? "department" : "personal");
  const [state, action, pending] = useActionState<FormState, FormData>(createGoal, { ok: false, message: "" });
  const depts = canCompany ? departments : departments.filter((d) => deptWritable.includes(d.id));

  if (!open) {
    return <div><button type="button" onClick={() => setOpen(true)} className={parentId ? buttonClass.secondary : buttonClass.primary}>{parentId ? "+ Add key result" : "+ New goal"}</button></div>;
  }
  return (
    <form action={action} className="flex flex-col gap-4 rounded-lg border border-line bg-bg-subtle p-5">
      <label className={label}>Goal<input name="title" required maxLength={300} autoFocus placeholder="Reach €150k revenue in Q1" className={inputClass} /></label>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <label className={label}>Level
          <select name="level" value={level} onChange={(e) => setLevel(e.target.value)} className={inputClass}>
            {canCompany && <option value="company">Company</option>}
            {depts.length > 0 && <option value="department">Department</option>}
            <option value="personal">Personal</option>
          </select>
        </label>
        {level !== "company" ? (
          <label className={label}>Department
            <select name="department_id" defaultValue={depts[0]?.id ?? ""} className={inputClass}>
              {level === "personal" && <option value="">None</option>}
              {(level === "personal" ? departments : depts).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </label>
        ) : <input type="hidden" name="department_id" value="" />}
        <label className={label}>Owner
          <select name="owner_id" defaultValue={me} className={inputClass}>
            {people.map((p) => <option key={p.id} value={p.id}>{personName(p)}</option>)}
          </select>
        </label>
      </div>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
        <label className={label}>Unit<input name="unit" defaultValue="%" maxLength={10} placeholder="€, %, #" className={inputClass} /></label>
        <label className={label}>Start<input name="start_value" type="number" step="any" defaultValue={0} required className={inputClass} /></label>
        <label className={label}>Target<input name="target_value" type="number" step="any" required className={inputClass} /></label>
        <label className={label}>Period<input name="period" defaultValue={currentQuarter()} maxLength={20} className={inputClass} /></label>
        <label className={label}>Due<input name="due_date" type="date" className={inputClass} /></label>
      </div>
      {parentId ? <input type="hidden" name="parent_id" value={parentId} /> : parents.length > 0 && (
        <label className={label}>Part of <span className="font-normal">(optional, makes this a key result)</span>
          <select name="parent_id" defaultValue="" className={inputClass}>
            <option value="">— Top-level goal —</option>
            {parents.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
          </select>
        </label>
      )}
      <label className={label}>How is it measured? <span className="font-normal">(optional)</span>
        <textarea name="description" rows={2} maxLength={5000} placeholder="Source and calculation, e.g. Shopify net sales excl. VAT" className={`${inputClass} h-auto py-2`} />
      </label>
      {state.message && <p role="alert" className="text-sm text-danger">{state.message}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={pending} className={buttonClass.primary}>{pending ? "Saving…" : "Create goal"}</button>
        <button type="button" onClick={() => setOpen(false)} className={buttonClass.ghost}>Cancel</button>
      </div>
    </form>
  );
}
