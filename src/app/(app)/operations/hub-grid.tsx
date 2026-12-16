import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { AvatarStack } from "@/components/people";
import { Icon } from "@/components/ui/icon";
import { HUBS, hubDepartments, hubDocs } from "@/lib/departments";
import type { IconName } from "@/lib/nav";
import { getDepartments, getPeople } from "@/lib/projects";
import { getSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { isPreview } from "@/lib/env";

/** Can this person open a hub? Their own department, wiki access there, or the Operations workspace. */
export function canSeeHub(session: Awaited<ReturnType<typeof getSession>>, deptIds: string[]) {
  return session.access.canAny(["ops.read", "ops.write"])
    || deptIds.some((id) => session.access.can("wiki.read", id) || session.profile.department_id === id);
}

export async function peopleByDepartment(): Promise<Map<string, string[]>> {
  const map = new Map<string, string[]>();
  if (isPreview) return map;
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("id, department_id").eq("status", "active");
  for (const p of data ?? []) if (p.department_id) map.set(p.department_id, [...(map.get(p.department_id) ?? []), p.id]);
  return map;
}

export async function HubGrid() {
  const [session, departments, people, members] = await Promise.all([getSession(), getDepartments(), getPeople(), peopleByDepartment()]);
  const cards = await Promise.all(HUBS.map(async (h) => {
    const depts = hubDepartments(h.slug, departments);
    const ids = depts.map((d) => d.id);
    if (!canSeeHub(session, ids)) return null;
    const { docs } = await hubDocs(h.slug, ids);
    const sections = [...new Set(docs.map((d) => d.section))];
    const team = ids.flatMap((id) => members.get(id) ?? []).map((id) => people.find((p) => p.id === id)).filter((p) => !!p);
    return { h, dept: depts[0], docs: docs.length, sections, team };
  }));

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      {cards.filter((c) => !!c).map(({ h, dept, docs, sections, team }) => {
        const color = dept?.color ?? "#005c28";
        return (
          <Link key={h.slug} href={`/operations/${h.slug}`}
            className="group relative flex flex-col overflow-hidden rounded-2xl border border-line bg-bg transition hover:-translate-y-0.5 hover:border-line-strong hover:shadow-[0_8px_24px_-12px_rgba(0,0,0,0.25)]">
            <div className="relative h-24 overflow-hidden" style={{ background: `linear-gradient(135deg, ${color} 0%, color-mix(in srgb, ${color} 55%, #000) 100%)` }}>
              <div aria-hidden="true" className="absolute -right-6 -top-8 h-36 w-36 rounded-full opacity-20" style={{ background: "radial-gradient(circle, #fff 0%, transparent 70%)" }} />
              <span className="absolute bottom-3 left-4 flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 text-white backdrop-blur">
                <Icon name={h.icon as IconName} size={20} />
              </span>
              <ArrowUpRight size={18} className="absolute right-4 top-4 text-white/70 transition group-hover:text-white" aria-hidden="true" />
            </div>
            <div className="flex flex-1 flex-col gap-3 p-4">
              <div className="flex flex-col gap-1">
                <h2 className="text-[17px] font-semibold tracking-[-0.01em]">{h.title}</h2>
                {dept?.tagline && <p className="text-sm text-ink-2">{dept.tagline}</p>}
              </div>
              {sections.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {sections.slice(0, 5).map((s) => <span key={s} className="rounded-full bg-bg-muted px-2 py-0.5 text-[11px] text-ink-body">{s}</span>)}
                </div>
              )}
              <div className="mt-auto flex items-center justify-between pt-1 text-xs text-ink-2">
                <span>{docs} {docs === 1 ? "page" : "pages"}</span>
                {team.length > 0 ? <AvatarStack people={team} size={22} /> : <span>No team members yet</span>}
              </div>
            </div>
          </Link>
        );
      })}
    </div>
  );
}
