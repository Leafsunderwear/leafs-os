"use client";

import { Fragment, useOptimistic, useState, useTransition } from "react";
import { AlertTriangle, Check, Coins, Lock } from "lucide-react";
import { setRolePermission } from "../actions";
import { cn } from "@/components/ui/primitives";
import { PERMISSION_GROUPS } from "@/lib/permission-catalog";
import type { Role } from "@/lib/types";

/** What each role may do, in plain words. A Super Admin ticks boxes; the change applies at once and is logged. */
export function RoleMatrix({ roles, grants, canEdit }: { roles: Role[]; grants: { role_id: string; permission_key: string }[]; canEdit: boolean }) {
  const [state, setOptimistic] = useOptimistic(grants, (cur, g: { role_id: string; permission_key: string; on: boolean }) =>
    g.on ? [...cur, g] : cur.filter((x) => !(x.role_id === g.role_id && x.permission_key === g.permission_key)));
  const [, start] = useTransition();
  const [message, setMessage] = useState("");
  const has = (roleId: string, key: string) => state.some((g) => g.role_id === roleId && (g.permission_key === key || g.permission_key === "*"));
  const locked = (r: Role) => r.key === "founder";

  const toggle = (role: Role, key: string) => {
    if (!canEdit || locked(role)) return;
    const on = !has(role.id, key);
    start(async () => {
      setOptimistic({ role_id: role.id, permission_key: key, on });
      const r = await setRolePermission({ role_id: role.id, permission_key: key, on });
      setMessage(r.ok ? `${role.name}: ${on ? "allowed" : "removed"} — ${key}` : r.message);
    });
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex min-h-5 items-center gap-4 text-xs text-ink-2">
        <span className="flex items-center gap-1"><Coins size={12} className="text-warn-ink" />costs money per use</span>
        <span className="flex items-center gap-1"><AlertTriangle size={12} className="text-danger" />sensitive data</span>
        {message && <span role="status" className="ml-auto text-ink">{message}</span>}
      </div>
      <div className="overflow-x-auto rounded-xl border border-line">
        <table className="w-full min-w-[1000px] border-collapse text-xs">
          <thead>
            <tr>
              <th className="sticky left-0 z-10 w-[300px] border-b border-line bg-bg px-3 py-2.5 text-left font-medium text-ink-2">What</th>
              {roles.map((r) => (
                <th key={r.id} className="border-b border-line px-2 py-2.5 text-center align-bottom font-medium" title={r.description ?? ""}>
                  <span className="inline-flex items-center gap-1">{r.name}{locked(r) && <Lock size={11} className="text-ink-2" aria-label="Always everything" />}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {PERMISSION_GROUPS.map((g) => (
              <Fragment key={g.module}>
                <tr><td colSpan={roles.length + 1} className="sticky left-0 bg-bg-subtle px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-2">{g.module}</td></tr>
                {g.items.map((p) => (
                  <tr key={p.key} className="hover:bg-bg-subtle/60">
                    <td className="sticky left-0 border-b border-line bg-bg px-3 py-2">
                      <span className="flex items-center gap-1.5 text-[12.5px] text-ink">
                        {p.label}
                        {p.costly && <Coins size={12} className="text-warn-ink" aria-label="Costs money" />}
                        {p.sensitive && <AlertTriangle size={12} className="text-danger" aria-label="Sensitive" />}
                      </span>
                      <span className="font-mono text-[10.5px] text-ink-2">{p.key}</span>
                    </td>
                    {roles.map((r) => {
                      const on = has(r.id, p.key);
                      const editable = canEdit && !locked(r);
                      return (
                        <td key={r.id} className="border-b border-line px-2 py-2 text-center">
                          <button type="button" role="checkbox" aria-checked={on} disabled={!editable} onClick={() => toggle(r, p.key)}
                            aria-label={`${r.name}: ${p.label}`}
                            className={cn("inline-flex h-5 w-5 items-center justify-center rounded border transition-colors",
                              on ? "border-brand bg-brand text-on-brand" : "border-line-strong bg-bg",
                              editable ? "cursor-pointer hover:border-brand" : "cursor-default opacity-80")}>
                            {on && <Check size={13} strokeWidth={3} />}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
