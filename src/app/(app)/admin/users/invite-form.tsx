"use client";

import { useActionState } from "react";
import { inviteUser, type AdminState } from "../actions";
import { buttonClass, inputClass } from "@/components/ui/primitives";
import type { Department, Role } from "@/lib/types";

export function InviteForm({ roles, departments }: { roles: Role[]; departments: Department[] }) {
  const [state, action, pending] = useActionState<AdminState, FormData>(inviteUser, { ok: false, message: "" });
  const defaultRole = roles.find((r) => r.key === "employee")?.id ?? roles[0]?.id;
  return (
    <form action={action} className="flex flex-col gap-2 rounded-xl border border-line bg-bg-subtle p-4">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex min-w-[220px] flex-[2] flex-col gap-1.5 text-xs font-medium text-ink-2">
          Email
          <input name="email" type="email" required placeholder="name@leafs-underwear.com" className={inputClass} />
        </label>
        <label className="flex min-w-[180px] flex-1 flex-col gap-1.5 text-xs font-medium text-ink-2">
          Role
          <select name="role_id" defaultValue={defaultRole} className={inputClass}>
            {roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        </label>
        <label className="flex min-w-[160px] flex-1 flex-col gap-1.5 text-xs font-medium text-ink-2">
          Department
          <select name="department_id" defaultValue="" className={inputClass}>
            <option value="">Company-wide</option>
            {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </label>
        <button type="submit" disabled={pending} className={buttonClass.primary}>{pending ? "Sending…" : "Send invitation"}</button>
      </div>
      <p className="text-xs text-ink-2">Freelancers see only work assigned to them. Department roles apply only inside the chosen department.</p>
      {state.message && <p role="status" className={`text-sm ${state.ok ? "text-positive" : "text-danger"}`}>{state.message}</p>}
    </form>
  );
}
