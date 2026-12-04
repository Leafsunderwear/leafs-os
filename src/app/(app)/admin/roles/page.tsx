import type { Metadata } from "next";
import { Fragment } from "react";
import { Check } from "lucide-react";
import { getAdminData, getRolePermissions } from "@/lib/data";

export const metadata: Metadata = { title: "Roles & permissions" };

const MODULES: { label: string; keys: string[] }[] = [
  { label: "Admin", keys: ["admin.users.read", "admin.users.manage", "admin.roles.manage", "admin.audit.read"] },
  { label: "Work", keys: ["projects.read", "projects.write", "projects.create", "projects.read_all", "projects.write_all"] },
  { label: "People", keys: ["directory.read", "people.team.read", "people.sensitive.read"] },
  { label: "Command Center", keys: ["commandcenter.read", "commandcenter.read_marketing"] },
  { label: "Finance", keys: ["finance.read", "finance.read_department_budget"] },
  { label: "Creative", keys: ["creative.read", "creative.read_assigned", "creative.approve"] },
  { label: "Marketing", keys: ["marketing.read", "marketing.write"] },
  { label: "Customer Success", keys: ["cs.read"] },
  { label: "Operations", keys: ["ops.read", "ops.read_stock"] },
  { label: "Knowledge", keys: ["wiki.read", "wiki.write"] },
];

export default async function RolesPage() {
  const [{ roles }, grants] = await Promise.all([getAdminData(), getRolePermissions()]);
  const has = (roleId: string, key: string) => grants.some((g) => g.role_id === roleId && (g.permission_key === key || g.permission_key === "*"));

  return (
    <div className="flex flex-col gap-4">
      <p className="max-w-2xl text-sm leading-relaxed text-ink-2">
        What each role may do. The database enforces this on every request; the interface only follows it.
        Roles given with a department apply inside that department only. Changing the matrix itself is limited to Super Admins and arrives with custom roles.
      </p>
      <div className="overflow-x-auto rounded-xl border border-line">
        <table className="w-full min-w-[980px] border-collapse text-xs">
          <thead>
            <tr>
              <th className="sticky left-0 border-b border-line bg-bg px-3 py-2 text-left font-medium text-ink-2">Permission</th>
              {roles.map((r) => (
                <th key={r.id} className="border-b border-line px-2 py-2 text-center font-medium">{r.name}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {MODULES.map((m) => (
              <Fragment key={m.label}>
                <tr>
                  <td colSpan={roles.length + 1} className="bg-bg-subtle px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-2">{m.label}</td>
                </tr>
                {m.keys.map((k) => (
                  <tr key={k}>
                    <td className="sticky left-0 border-b border-line bg-bg px-3 py-2 font-mono text-[11px] text-ink-body">{k}</td>
                    {roles.map((r) => (
                      <td key={r.id} className="border-b border-line px-2 py-2 text-center">
                        {has(r.id, k) ? <Check size={14} className="inline text-brand" aria-label="Allowed" /> : <span className="text-ink-2" aria-label="Not allowed">·</span>}
                      </td>
                    ))}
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
