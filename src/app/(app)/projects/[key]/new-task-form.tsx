"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { createProjectTask, type FormState } from "../actions";
import { personName } from "@/components/people";
import { buttonClass, cn, inputClass } from "@/components/ui/primitives";
import type { Person, Status } from "@/lib/types";

export function NewTaskForm({ projectId, projectKey, statuses, people }: { projectId: string; projectKey: string; statuses: Status[]; people: Person[] }) {
  const [state, action, pending] = useActionState<FormState, FormData>(createProjectTask, { ok: false, message: "" });
  const [more, setMore] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state.ok) formRef.current?.reset(); }, [state]);
  const todo = statuses.find((s) => s.name === "To do") ?? statuses[0];

  return (
    <form ref={formRef} action={action} className="flex flex-col gap-3 rounded-lg border border-line bg-bg-subtle p-3">
      <input type="hidden" name="project_id" value={projectId} />
      <input type="hidden" name="project_key" value={projectKey} />
      <div className="flex flex-wrap items-center gap-2">
        <label className="sr-only" htmlFor="new-task-title">New task</label>
        <input id="new-task-title" name="title" required maxLength={500} placeholder={`Add a task to ${projectKey}…`} className={cn(inputClass, "min-w-[240px] flex-1 bg-bg")} />
        <button type="button" onClick={() => setMore((m) => !m)} aria-expanded={more} className={buttonClass.ghost}>
          {more ? "Fewer options" : "Status, date, people"}
        </button>
        <button type="submit" disabled={pending} className={buttonClass.primary}>{pending ? "Adding…" : "Add"}</button>
      </div>
      <div className={cn("flex flex-wrap items-end gap-3", !more && "hidden")}>
        <label className="flex w-40 flex-col gap-1.5 text-xs font-medium text-ink-2">
          Status
          <select name="status_id" defaultValue={todo?.id} className={cn(inputClass, "bg-bg")}>
            {statuses.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
        <label className="flex w-40 flex-col gap-1.5 text-xs font-medium text-ink-2">
          Due date
          <input type="date" name="due_date" className={cn(inputClass, "bg-bg")} />
        </label>
        <label className="flex w-36 flex-col gap-1.5 text-xs font-medium text-ink-2">
          Priority
          <select name="priority" defaultValue="0" className={cn(inputClass, "bg-bg")}>
            <option value="0">None</option><option value="1">Low</option><option value="2">Medium</option><option value="3">High</option><option value="4">Urgent</option>
          </select>
        </label>
        <fieldset className="flex flex-col gap-1.5">
          <legend className="mb-1.5 text-xs font-medium text-ink-2">Assign to</legend>
          <div className="flex flex-wrap gap-1.5">
            {people.map((p) => (
              <label key={p.id} className="flex cursor-pointer items-center gap-1.5 rounded-md border border-line-strong bg-bg px-2 py-1 text-xs has-[:checked]:border-brand has-[:checked]:bg-brand-tint has-[:checked]:text-brand">
                <input type="checkbox" name="assignee" value={p.id} className="sr-only" />
                {personName(p)}
              </label>
            ))}
          </div>
        </fieldset>
      </div>
      {state.message && <p role="status" className={cn("text-sm", state.ok ? "text-positive" : "text-danger")}>{state.message}</p>}
    </form>
  );
}
