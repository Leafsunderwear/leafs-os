"use client";

import { useActionState, useEffect, useRef } from "react";
import { createTask, type ActionState } from "./actions";
import { buttonClass, inputClass } from "@/components/ui/primitives";

export function NewTaskForm({ autoFocus }: { autoFocus?: boolean }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(createTask, { ok: false, message: "" });
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state.ok) formRef.current?.reset(); }, [state]);

  return (
    <form ref={formRef} action={action} className="flex flex-col gap-2 rounded-xl border border-line bg-bg-subtle p-4">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex min-w-[240px] flex-[3] flex-col gap-1.5 text-xs font-medium text-ink-2">
          New task
          <input name="title" required maxLength={500} autoFocus={autoFocus} placeholder="What needs to happen?" className={inputClass} />
        </label>
        <label className="flex min-w-[150px] flex-1 flex-col gap-1.5 text-xs font-medium text-ink-2">
          Due date
          <input name="due_date" type="date" className={inputClass} />
        </label>
        <label className="flex min-w-[130px] flex-1 flex-col gap-1.5 text-xs font-medium text-ink-2">
          Priority
          <select name="priority" defaultValue="0" className={inputClass}>
            <option value="0">None</option>
            <option value="1">Low</option>
            <option value="2">Medium</option>
            <option value="3">High</option>
            <option value="4">Urgent</option>
          </select>
        </label>
        <button type="submit" disabled={pending} className={buttonClass.primary}>{pending ? "Adding…" : "Add task"}</button>
      </div>
      {state.message && (
        <p role="status" className={`text-sm ${state.ok ? "text-positive" : "text-danger"}`}>{state.message}</p>
      )}
    </form>
  );
}
