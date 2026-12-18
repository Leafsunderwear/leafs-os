import type { Metadata } from "next";
import { AlertTriangle, Coins, ShieldCheck, ShieldOff } from "lucide-react";
import { Avatar, cn } from "@/components/ui/primitives";
import { Icon } from "@/components/ui/icon";
import { getAdminData, getRolePermissions } from "@/lib/data";
import { isPreview } from "@/lib/env";
import { visibleNav } from "@/lib/nav";
import { ADMIN_PERMISSIONS, PERMISSION_GROUPS } from "@/lib/permission-catalog";
import { Access, type Grant } from "@/lib/permissions";
import { createAdminClient } from "@/lib/supabase/admin";

export const metadata: Metadata = { title: "Who sees what" };

/** Last sign-in and two-step status per account (Supabase Auth; admin-only page, read on the server). */
async function authInfo(): Promise<Record<string, { last: string | null; twoStep: boolean }>> {
  if (isPreview) return {};
  try {
    const { data } = await createAdminClient().auth.admin.listUsers({ perPage: 1000 });
    return Object.fromEntries(data.users.map((u) => [u.id, { last: u.last_sign_in_at ?? null, twoStep: (u.factors ?? []).some((f) => f.status === "verified") }]));
  } catch {
    return {};
  }
}

const LEVEL = { view: 1, edit: 2, manage: 3 } as const;
const LEVEL_LABEL = ["", "View", "Edit", "Manage"];

export default async function AccessPage() {
  const [{ profiles, roles, departments, userRoles }, grants, auth] = await Promise.all([getAdminData(), getRolePermissions(), authInfo()]);
  const roleName = new Map(roles.map((r) => [r.id, r.name]));
  const deptName = new Map(departments.map((d) => [d.id, d.name]));
  const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "Never signed in");

  const people = profiles.map((p) => {
    const theirs = userRoles.filter((ur) => ur.user_id === p.id);
    const g: Grant[] = theirs.flatMap((ur) => grants.filter((x) => x.role_id === ur.role_id).map((x) => ({ permission: x.permission_key, departmentId: ur.department_id })));
    const access = new Access(g);
    const modules = PERMISSION_GROUPS.map((grp) => {
      const items = grp.items.filter((i) => access.canAnywhere(i.key));
      const scoped = items.length > 0 && !access.isSuperAdmin && items.every((i) => g.filter((x) => x.permission === i.key).every((x) => x.departmentId));
      return { module: grp.module, items, level: Math.max(0, ...items.map((i) => LEVEL[i.level])), scoped, costly: items.some((i) => i.costly), sensitive: items.some((i) => i.sensitive) };
    }).filter((m) => m.items.length);
    const admin = ADMIN_PERMISSIONS.some((k) => (k === "*" ? access.isSuperAdmin : access.canAnywhere(k)));
    return { p, theirs, access, modules, admin, nav: visibleNav(access) };
  });

  return (
    <div className="flex flex-col gap-5">
      <p className="max-w-3xl text-sm leading-relaxed text-ink-2">
        Per person: what is in their menu and what they may do there. Everyone also has Home, Tasks, Calendar and the projects they are a member of.
        To change it, give someone another role (Users) or change what a role may do (Roles &amp; permissions).
      </p>
      <ul className="flex flex-col gap-3">
        {people.map(({ p, theirs, access, modules, admin, nav }) => {
          const a = auth[p.id];
          return (
            <li key={p.id} className={cn("rounded-xl border border-line", p.status !== "active" && "opacity-60")}>
              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
                <div className="flex min-w-[240px] flex-1 items-center gap-3">
                  <Avatar name={p.full_name ?? p.email} src={p.avatar_url} size={32} />
                  <div className="flex min-w-0 flex-col">
                    <span className="truncate font-medium">{p.full_name ?? p.email}{p.status !== "active" && <span className="ml-2 text-xs text-danger">Deactivated</span>}</span>
                    <span className="truncate text-xs text-ink-2">{p.email}{p.department_id ? ` · ${deptName.get(p.department_id)}` : ""}</span>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {theirs.length === 0 && <span className="text-xs text-ink-2">No role — only their own tasks</span>}
                  {theirs.map((ur) => (
                    <span key={`${ur.role_id}-${ur.department_id}`} className={cn("rounded-full px-2.5 py-0.5 text-xs", access.isSuperAdmin ? "bg-brand text-on-brand" : "bg-bg-muted")}>
                      {roleName.get(ur.role_id)}{ur.department_id ? ` · ${deptName.get(ur.department_id)}` : ""}
                    </span>
                  ))}
                </div>
                <div className="flex flex-col items-end text-xs text-ink-2">
                  <span>{a ? fmt(a.last) : ""}</span>
                  {admin && (a?.twoStep
                    ? <span className="flex items-center gap-1 text-brand"><ShieldCheck size={12} />Two-step on</span>
                    : <span className="flex items-center gap-1 text-warn-ink"><ShieldOff size={12} />Two-step at next sign-in</span>)}
                </div>
              </div>
              <div className="flex flex-col gap-3 border-t border-line px-4 py-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="mr-1 text-[11px] font-medium uppercase tracking-wide text-ink-2">Menu</span>
                  {nav.map((n) => (
                    <span key={n.href} className="inline-flex items-center gap-1 rounded-md border border-line px-2 py-0.5 text-xs"><Icon name={n.icon} size={12} />{n.short ?? n.label}</span>
                  ))}
                </div>
                <details className="group">
                  <summary className="cursor-pointer list-none text-xs text-brand">What they may do <span className="group-open:hidden">▾</span><span className="hidden group-open:inline">▴</span></summary>
                  <div className="mt-2 grid grid-cols-1 gap-2 md:grid-cols-2 lg:grid-cols-3">
                    {modules.length === 0 && <span className="text-xs text-ink-2">Nothing beyond their own work.</span>}
                    {modules.map((m) => (
                      <div key={m.module} className="rounded-lg bg-bg-subtle px-3 py-2">
                        <div className="flex items-center gap-1.5 text-xs font-medium">
                          {m.module}
                          <span className="rounded bg-bg px-1.5 py-px text-[10px] text-ink-2">{LEVEL_LABEL[m.level]}{m.scoped ? " · own dept" : ""}</span>
                          {m.costly && <Coins size={11} className="text-warn-ink" aria-label="Costs money" />}
                          {m.sensitive && <AlertTriangle size={11} className="text-danger" aria-label="Sensitive" />}
                        </div>
                        <ul className="mt-1 flex flex-col gap-0.5 text-[11.5px] text-ink-body">
                          {m.items.map((i) => <li key={i.key}>· {i.label}</li>)}
                        </ul>
                      </div>
                    ))}
                  </div>
                </details>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
