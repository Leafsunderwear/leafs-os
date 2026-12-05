"use client";

import { useActionState } from "react";
import { addGoalUpdate, type FormState } from "../actions";
import { buttonClass, cn, inputClass } from "@/components/ui/primitives";
import type { GoalStatus } from "@/lib/types";

export function UpdateForm({ goalId, current, status, unit }: { goalId: string; current: number; status: GoalStatus; unit: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(addGoalUpdate, { ok: false, message: "" });
  return (
    <form action={action} className="flex flex-col gap-3 rounded-lg border border-line bg-bg-subtle p-4">
      <h2 className="text-[13px] font-semibold">Post progress</h2>
      <input type="hidden" name="goal_id" value={goalId} />
      <label className="flex flex-col gap-1.5 text-xs font-medium text-ink-2">Current value {unit && `(${unit})`}
        <input name="value" type="number" step="any" required defaultValue={current} className={cn(inputClass, "bg-bg")} />
      </label>
      <label className="flex flex-col gap-1.5 text-xs font-medium text-ink-2">Status
        <select name="status" defaultValue={status} className={cn(inputClass, "bg-bg")}>
          <option value="on_track">On track</option><option value="at_risk">At risk</option><option value="off_track">Off track</option><option value="done">Done</option>
        </select>
      </label>
      <label className="flex flex-col gap-1.5 text-xs font-medium text-ink-2">Note <span className="font-normal">(optional)</span>
        <textarea name="note" rows={3} maxLength={2000} className={cn(inputClass, "h-auto bg-bg py-2")} />
      </label>
      <button type="submit" disabled={pending} className={buttonClass.primary}>{pending ? "Saving…" : "Update"}</button>
      {state.message && <p role="status" className={cn("text-sm", state.ok ? "text-positive" : "text-danger")}>{state.message}</p>}
    </form>
  );
}
