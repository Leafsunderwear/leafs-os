"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useTransition } from "react";
import { addActionItem, convertToTask, type FormState } from "../actions";
import { personName } from "@/components/people";
import { buttonClass, cn, formatDue, inputClass } from "@/components/ui/primitives";
import type { ActionItem, Person } from "@/lib/types";

export function ActionItems({ eventId, items, people, canEdit }: { eventId: string; items: ActionItem[]; people: Person[]; canEdit: boolean }) {
  const [state, action, adding] = useActionState<FormState, FormData>(addActionItem, { ok: false, message: "" });
  const [pending, start] = useTransition();
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state.ok) ref.current?.reset(); }, [state]);
  const name = (id: string | null) => { const p = people.find((x) => x.id === id); return p ? personName(p) : "Unassigned"; };

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-[13px] font-semibold">Action items · {items.length}</h2>
      <ul className="overflow-hidden rounded-lg border border-line">
        {items.length === 0 && <li className="px-4 py-3 text-sm text-ink-2">No action items yet.</li>}
        {items.map((i) => (
          <li key={i.id} className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-2.5 last:border-b-0">
            <span className="min-w-[200px] flex-1">{i.title}</span>
            <span className="text-xs text-ink-2">{name(i.assignee_id)}{i.due_date ? ` · ${formatDue(i.due_date)}` : ""}</span>
            {i.task_id ? (
              <Link href={`/tasks/${i.task_identifier ?? ""}`} className="rounded border border-line-strong px-2 py-0.5 font-mono text-[11px] text-brand">{i.task_identifier ?? "Task"}</Link>
            ) : canEdit ? (
              <button type="button" disabled={pending} onClick={() => start(async () => { await convertToTask(i.id, eventId); })}
                className="text-xs font-medium text-brand hover:underline">Make task</button>
            ) : null}
          </li>
        ))}
      </ul>
      {canEdit && (
        <form ref={ref} action={action} className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="event_id" value={eventId} />
          <label className="sr-only" htmlFor="ai-title">Action</label>
          <input id="ai-title" name="title" required placeholder="New action item…" className={cn(inputClass, "min-w-[220px] flex-1")} />
          <select name="assignee_id" aria-label="Owner" className={cn(inputClass, "w-40")}>
            <option value="">Unassigned</option>
            {people.map((p) => <option key={p.id} value={p.id}>{personName(p)}</option>)}
          </select>
          <input type="date" name="due_date" aria-label="Due date" className={cn(inputClass, "w-40")} />
          <button type="submit" disabled={adding} className={buttonClass.secondary}>Add</button>
          {state.message && <p role="alert" className="w-full text-sm text-danger">{state.message}</p>}
        </form>
      )}
      <p className="text-xs text-ink-2">&ldquo;Make task&rdquo; creates a task for the owner, linked back to this meeting, and it shows up on their dashboard.</p>
    </section>
  );
}
