import Link from "next/link";
import type { Metadata } from "next";
import { Avatar, cn } from "@/components/ui/primitives";
import { isPreview } from "@/lib/env";
import { getDepartments } from "@/lib/projects";
import { requirePermission } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { demoProfiles } from "@/lib/demo";

export const metadata: Metadata = { title: "People" };

type Row = { id: string; full_name: string | null; email: string; avatar_url: string | null; title: string | null; department_id: string | null };

async function getDirectory(): Promise<Row[]> {
  if (isPreview) return demoProfiles.map(({ id, full_name, email, avatar_url, title, department_id }) => ({ id, full_name, email, avatar_url, title, department_id }));
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("id, full_name, email, avatar_url, title, department_id").eq("status", "active").order("full_name");
  return (data ?? []) as Row[];
}

async function getOpenCounts(): Promise<Map<string, number>> {
  if (isPreview) return new Map([["u-mitch", 9], ["u-nick", 6], ["u-sanne", 4], ["u-jordy", 5]]);
  const supabase = await createClient();
  const { data } = await supabase.from("task_assignees").select("user_id, task:tasks!inner(completed_at, archived_at)")
    .is("task.completed_at", null).is("task.archived_at", null);
  const m = new Map<string, number>();
  for (const r of data ?? []) m.set(r.user_id as string, (m.get(r.user_id as string) ?? 0) + 1);
  return m;
}

export default async function PeoplePage({ searchParams }: { searchParams: Promise<{ dept?: string }> }) {
  await requirePermission("admin.users.read"); // People sits under Settings: admins only (feedback 14 Dec)
  const { dept = "all" } = await searchParams;
  const [people, departments, open] = await Promise.all([getDirectory(), getDepartments(), getOpenCounts()]);
  const deptName = new Map(departments.map((d) => [d.id, d.name]));
  const shown = people.filter((p) => dept === "all" || (dept === "none" ? !p.department_id : p.department_id === dept));
  const chip = (active: boolean) => cn("rounded-full border px-3 py-1 text-xs", active ? "border-brand bg-brand-tint text-brand" : "border-line text-ink-2 hover:text-ink");
  const used = departments.filter((d) => people.some((p) => p.department_id === d.id));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1.5">
        <h1 className="text-[26px] font-semibold tracking-[-0.02em]">People</h1>
        <p className="text-ink-2">{people.length} active {people.length === 1 ? "person" : "people"}. Roles and access are managed in Admin.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Link href="/people" className={chip(dept === "all")}>Everyone</Link>
        {used.map((d) => <Link key={d.id} href={`/people?dept=${d.id}`} className={chip(dept === d.id)}>{d.name}</Link>)}
        {people.some((p) => !p.department_id) && <Link href="/people?dept=none" className={chip(dept === "none")}>No department</Link>}
      </div>
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map((p) => (
          <li key={p.id} id={p.id} className="flex items-center gap-3 rounded-lg border border-line p-4 target:border-brand">
            <Avatar name={p.full_name ?? p.email} src={p.avatar_url} size={40} />
            <div className="flex min-w-0 flex-col">
              <span className="truncate font-medium">{p.full_name ?? p.email}</span>
              <span className="truncate text-sm text-ink-2">{[p.title, p.department_id ? deptName.get(p.department_id) : null].filter(Boolean).join(" · ") || "—"}</span>
              <span className="flex gap-2 text-xs text-ink-2">
                <a href={`mailto:${p.email}`} className="truncate hover:text-brand">{p.email}</a>
                {open.get(p.id) ? <span className="shrink-0">· {open.get(p.id)} open tasks</span> : null}
              </span>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
