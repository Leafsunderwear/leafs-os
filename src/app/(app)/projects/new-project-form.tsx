"use client";

import { useActionState, useState } from "react";
import { createProject, type FormState } from "./actions";
import { buttonClass, inputClass } from "@/components/ui/primitives";
import type { Department } from "@/lib/types";

export function NewProjectForm({ departments, companyWide, open: initiallyOpen }: { departments: Department[]; companyWide: boolean; open: boolean }) {
  const [open, setOpen] = useState(initiallyOpen);
  const [state, action, pending] = useActionState<FormState, FormData>(createProject, { ok: false, message: "" });

  if (!open) {
    return <div><button type="button" onClick={() => setOpen(true)} className={buttonClass.primary}>+ New project</button></div>;
  }
  return (
    <form action={action} className="flex flex-col gap-4 rounded-lg border border-line bg-bg-subtle p-5">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-[120px_1fr]">
        <label className="flex flex-col gap-1.5 text-xs font-medium text-ink-2">
          Key
          <input name="key" required maxLength={10} placeholder="CRE" className={`${inputClass} font-mono uppercase`} />
        </label>
        <label className="flex flex-col gap-1.5 text-xs font-medium text-ink-2">
          Name
          <input name="name" required maxLength={120} placeholder="Q1 creative testing" className={inputClass} />
        </label>
      </div>
      <label className="flex flex-col gap-1.5 text-xs font-medium text-ink-2">
        Description <span className="font-normal">(optional)</span>
        <textarea name="description" rows={2} maxLength={2000} className={`${inputClass} h-auto py-2`} />
      </label>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <label className="flex flex-col gap-1.5 text-xs font-medium text-ink-2">
          Department
          <select name="department_id" defaultValue={departments[0]?.id ?? ""} className={inputClass}>
            {companyWide && <option value="">None</option>}
            {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1.5 text-xs font-medium text-ink-2">
          Visible to
          <select name="visibility" defaultValue="department" className={inputClass}>
            <option value="department">Everyone in the department</option>
            <option value="company">The whole company</option>
            <option value="members">Project members only</option>
          </select>
        </label>
      </div>
      {state.message && <p role="alert" className="text-sm text-danger">{state.message}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={pending} className={buttonClass.primary}>{pending ? "Creating…" : "Create project"}</button>
        <button type="button" onClick={() => setOpen(false)} className={buttonClass.ghost}>Cancel</button>
      </div>
    </form>
  );
}
