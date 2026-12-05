"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { deleteAnnouncement, publishAnnouncement, setPinned, type FormState } from "./actions";
import { buttonClass, cn, inputClass } from "@/components/ui/primitives";
import type { Department } from "@/lib/types";

export function ComposeAnnouncement({ canCompany, departments }: { canCompany: boolean; departments: Department[] }) {
  const [open, setOpen] = useState(false);
  const [audience, setAudience] = useState(canCompany ? "company" : "department");
  const [state, action, pending] = useActionState<FormState, FormData>(publishAnnouncement, { ok: false, message: "" });
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state.ok) { ref.current?.reset(); setOpen(false); } }, [state]);

  if (!open) return <div><button type="button" onClick={() => setOpen(true)} className={buttonClass.primary}>+ New announcement</button></div>;
  return (
    <form ref={ref} action={action} className="flex flex-col gap-4 rounded-lg border border-line bg-bg-subtle p-5">
      <label className="flex flex-col gap-1.5 text-xs font-medium text-ink-2">Title<input name="title" required maxLength={200} autoFocus className={cn(inputClass, "bg-bg")} /></label>
      <label className="flex flex-col gap-1.5 text-xs font-medium text-ink-2">Message<textarea name="body" required rows={5} maxLength={10000} className={cn(inputClass, "h-auto bg-bg py-2 leading-relaxed")} /></label>
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex flex-col gap-1.5 text-xs font-medium text-ink-2">Audience
          <select name="audience" value={audience} onChange={(e) => setAudience(e.target.value)} className={cn(inputClass, "w-44 bg-bg")}>
            {canCompany && <option value="company">Whole company</option>}
            <option value="department">One department</option>
          </select>
        </label>
        {audience === "department" ? (
          <label className="flex flex-col gap-1.5 text-xs font-medium text-ink-2">Department
            <select name="department_id" className={cn(inputClass, "w-44 bg-bg")}>{departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
          </label>
        ) : <input type="hidden" name="department_id" value="" />}
        <label className="flex items-center gap-2 pb-2 text-sm"><input type="checkbox" name="pinned" className="accent-brand" />Pin to dashboards</label>
      </div>
      {state.message && !state.ok && <p role="alert" className="text-sm text-danger">{state.message}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={pending} className={buttonClass.primary}>{pending ? "Publishing…" : "Publish"}</button>
        <button type="button" onClick={() => setOpen(false)} className={buttonClass.ghost}>Cancel</button>
      </div>
    </form>
  );
}

export function AnnouncementControls({ id, pinned }: { id: string; pinned: boolean }) {
  const [pending, start] = useTransition();
  return (
    <span className="flex gap-3 text-xs">
      <button type="button" disabled={pending} onClick={() => start(async () => { await setPinned(id, !pinned); })} className="text-ink-2 hover:text-ink">{pinned ? "Unpin" : "Pin"}</button>
      <button type="button" disabled={pending} onClick={() => { if (confirm("Delete this announcement?")) start(async () => { await deleteAnnouncement(id); }); }} className="text-ink-2 hover:text-danger">Delete</button>
    </span>
  );
}
