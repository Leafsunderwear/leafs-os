import Link from "next/link";
import type { Metadata } from "next";
import { NewGoalForm } from "./new-goal-form";
import { GoalStatusBadge, ProgressBar, goalRange } from "@/components/goal-bits";
import { personName } from "@/components/people";
import { Avatar, formatDue } from "@/components/ui/primitives";
import { getDepartments, getPeople } from "@/lib/projects";
import { getGoals, goalProgress } from "@/lib/modules";
import { getSession } from "@/lib/session";
import type { Goal } from "@/lib/types";

export const metadata: Metadata = { title: "Goals & KPIs" };

export default async function GoalsPage({ searchParams }: { searchParams: Promise<{ new?: string; view?: string }> }) {
  const { new: openNew, view } = await searchParams;
  const session = await getSession();
  const [goals, departments, people] = await Promise.all([getGoals(), getDepartments(), getPeople()]);
  const deptName = new Map(departments.map((d) => [d.id, d.name]));
  const top = goals.filter((g) => !g.parent_id || !goals.some((p) => p.id === g.parent_id));
  const children = (id: string) => goals.filter((g) => g.parent_id === id);

  const sections = [
    { title: "Company", items: top.filter((g) => g.level === "company") },
    ...departments.map((d) => ({ title: d.name, items: top.filter((g) => g.level === "department" && g.department_id === d.id) })),
    { title: "Personal", items: top.filter((g) => g.level === "personal") },
  ].filter((s) => s.items.length);
  const shown = view ? sections.filter((s) => s.title === view) : sections;

  const summary = { on_track: 0, at_risk: 0, off_track: 0, done: 0 };
  goals.forEach((g) => { summary[g.status]++; });

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-[26px] font-semibold tracking-[-0.02em]">Goals & KPIs</h1>
          <p className="text-ink-2">Company goals and goals per department, each with an owner, a deadline and a measurable target. Goals marked LIVE follow a figure from Data automatically.</p>
        </div>
        <dl className="flex gap-6 text-sm">
          {(Object.keys(summary) as (keyof typeof summary)[]).map((k) => (
            <div key={k} className="flex flex-col"><dt className="text-xs text-ink-2">{k.replace("_", " ").replace(/^./, (c) => c.toUpperCase())}</dt><dd className="text-lg font-semibold">{summary[k]}</dd></div>
          ))}
        </dl>
      </div>

      <NewGoalForm
        open={openNew === "1"}
        departments={departments}
        people={people}
        parents={goals.filter((g) => !g.parent_id)}
        me={session.profile.id}
        canCompany={session.access.can("goals.write")}
        deptWritable={departments.filter((d) => session.access.can("goals.write", d.id)).map((d) => d.id)}
      />

      {sections.length === 0 && <p className="rounded-lg border border-dashed border-line-strong px-4 py-8 text-center text-ink-2">No goals yet. Start with one company goal for this quarter.</p>}

      {sections.length > 1 && (
        <nav aria-label="Goal levels" className="flex flex-wrap gap-2">
          <Link href="/goals" aria-current={!view ? "page" : undefined} className={`rounded-full border px-3 py-1 text-sm ${!view ? "border-brand bg-brand-tint font-medium text-brand" : "border-line text-ink-2 hover:text-ink"}`}>All</Link>
          {sections.map((s) => (
            <Link key={s.title} href={`/goals?view=${encodeURIComponent(s.title)}`} aria-current={view === s.title ? "page" : undefined}
              className={`rounded-full border px-3 py-1 text-sm ${view === s.title ? "border-brand bg-brand-tint font-medium text-brand" : "border-line text-ink-2 hover:text-ink"}`}>
              {s.title} <span className="text-xs">{s.items.length}</span>
            </Link>
          ))}
        </nav>
      )}

      {shown.map((s) => (
        <section key={s.title} className="flex flex-col gap-3">
          <h2 className="text-[13px] font-semibold">{s.title}</h2>
          <ul className="overflow-hidden rounded-lg border border-line">
            {s.items.map((g) => (
              <GoalRow key={g.id} g={g} sub={children(g.id)} deptName={deptName} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function GoalRow({ g, sub, deptName }: { g: Goal; sub: Goal[]; deptName: Map<string, string> }) {
  const row = (x: Goal, child: boolean) => {
    const pct = goalProgress(x);
    return (
      <li key={x.id} className={`grid grid-cols-1 items-center gap-x-6 gap-y-2 border-b border-line px-4 py-3 last:border-b-0 hover:bg-bg-subtle md:grid-cols-[minmax(0,1fr)_200px_120px_110px] ${child ? "bg-bg-subtle/40 pl-10" : ""}`}>
        <Link href={`/goals/${x.id}`} className="flex min-w-0 flex-col">
          <span className={`truncate ${child ? "" : "font-medium"} hover:text-brand`}>{child && <span className="mr-1.5 text-ink-2">↳</span>}{x.title}</span>
          <span className="text-xs text-ink-2">
            {x.level === "department" && x.department_id ? `${deptName.get(x.department_id)} · ` : ""}{x.period ?? ""}{x.due_date ? ` · due ${formatDue(x.due_date)}` : ""}
          </span>
        </Link>
        <div className="flex flex-col gap-1">
          <ProgressBar pct={pct} status={x.status} />
          <span className="text-xs text-ink-2">{goalRange(x)} · {pct}%{x.live && <span className="ml-1.5 rounded bg-brand-tint px-1 py-px text-[10px] font-medium text-brand">LIVE</span>}</span>
        </div>
        <span className="flex items-center gap-2 text-sm">
          {x.owner && <><Avatar name={personName(x.owner)} src={x.owner.avatar_url} size={20} /><span className="truncate">{personName(x.owner)}</span></>}
        </span>
        <span className="justify-self-start md:justify-self-end"><GoalStatusBadge status={x.status} /></span>
      </li>
    );
  };
  return <>{row(g, false)}{sub.map((c) => row(c, true))}</>;
}
