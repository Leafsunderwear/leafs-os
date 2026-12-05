import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { UpdateForm } from "./update-form";
import { NewGoalForm } from "../new-goal-form";
import { GoalStatusBadge, ProgressBar, STATUS_LABEL, formatValue, goalRange } from "@/components/goal-bits";
import { personName } from "@/components/people";
import { Avatar, formatDue, relativeTime } from "@/components/ui/primitives";
import { getDepartments, getPeople } from "@/lib/projects";
import { getGoal, goalProgress } from "@/lib/modules";
import { getSession } from "@/lib/session";

export const metadata: Metadata = { title: "Goal" };

export default async function GoalPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  const data = await getGoal(id);
  if (!data) notFound();
  const { goal, children, updates } = data;
  const [departments, people] = await Promise.all([getDepartments(), getPeople()]);
  const pct = goalProgress(goal);
  const canUpdate = session.preview || goal.owner_id === session.profile.id || session.access.isSuperAdmin ||
    (goal.level === "company" ? session.access.can("goals.write") : !!goal.department_id && session.access.can("goals.write", goal.department_id));

  return (
    <div className="grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_300px]">
      <div className="flex min-w-0 flex-col gap-8">
        <div className="flex flex-col gap-3">
          <Link href="/goals" className="text-sm text-ink-2 hover:text-ink">← Goals & KPIs</Link>
          <div className="flex flex-wrap items-center gap-2 text-xs text-ink-2">
            <span>{goal.level === "company" ? "Company" : goal.level === "department" ? "Department" : "Personal"} goal</span>{goal.period && <span>· {goal.period}</span>}{goal.due_date && <span>· due {formatDue(goal.due_date)}</span>}
          </div>
          <h1 className="text-[26px] font-semibold tracking-[-0.02em]">{goal.title}</h1>
          {goal.description && <p className="whitespace-pre-wrap text-ink-body">{goal.description}</p>}
          <div className="flex flex-col gap-2 rounded-lg border border-line p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-[28px] font-semibold tracking-[-0.02em]">{formatValue(goal.current_value, goal.unit)}</span>
              <span className="text-sm text-ink-2">target {formatValue(goal.target_value, goal.unit)} · from {formatValue(goal.start_value, goal.unit)}</span>
            </div>
            <ProgressBar pct={pct} status={goal.status} className="h-2" />
            <div className="flex items-center justify-between text-xs text-ink-2"><span>{pct}% of the way</span><GoalStatusBadge status={goal.status} /></div>
          </div>
        </div>

        {!goal.parent_id && (
          <section className="flex flex-col gap-3">
            <h2 className="text-[13px] font-semibold">Key results · {children.length}</h2>
            {children.length > 0 && (
              <ul className="overflow-hidden rounded-lg border border-line">
                {children.map((c) => {
                  const p = goalProgress(c);
                  return (
                    <li key={c.id} className="grid grid-cols-1 items-center gap-x-6 gap-y-2 border-b border-line px-4 py-3 last:border-b-0 md:grid-cols-[minmax(0,1fr)_200px_100px]">
                      <Link href={`/goals/${c.id}`} className="font-medium hover:text-brand">{c.title}</Link>
                      <div className="flex flex-col gap-1"><ProgressBar pct={p} status={c.status} /><span className="text-xs text-ink-2">{goalRange(c)}</span></div>
                      <span className="justify-self-start md:justify-self-end"><GoalStatusBadge status={c.status} /></span>
                    </li>
                  );
                })}
              </ul>
            )}
            {canUpdate && (
              <NewGoalForm open={false} departments={departments} people={people} parents={[]} me={session.profile.id} parentId={goal.id}
                canCompany={session.access.can("goals.write")} deptWritable={departments.filter((d) => session.access.can("goals.write", d.id)).map((d) => d.id)} />
            )}
          </section>
        )}

        <section className="flex flex-col gap-3">
          <h2 className="text-[13px] font-semibold">Progress history</h2>
          {updates.length === 0 && <p className="text-sm text-ink-2">No updates yet.</p>}
          <ol className="flex flex-col gap-3">
            {updates.map((u) => (
              <li key={u.id} className="flex gap-3">
                <Avatar name={u.author ? personName(u.author) : "?"} src={u.author?.avatar_url} size={26} />
                <div className="flex flex-col gap-0.5">
                  <span className="text-sm"><span className="font-semibold">{formatValue(u.value, goal.unit)}</span> · {STATUS_LABEL[u.status]}</span>
                  {u.note && <span className="text-sm text-ink-body">{u.note}</span>}
                  <span className="text-xs text-ink-2">{u.author ? personName(u.author) : "Someone"} · {relativeTime(u.created_at)}</span>
                </div>
              </li>
            ))}
          </ol>
        </section>
      </div>

      <aside className="flex flex-col gap-5 lg:border-l lg:border-line lg:pl-8">
        <div className="flex flex-col gap-2">
          <span className="text-xs font-medium text-ink-2">Owner</span>
          {goal.owner && <span className="flex items-center gap-2"><Avatar name={personName(goal.owner)} src={goal.owner.avatar_url} size={24} />{personName(goal.owner)}</span>}
        </div>
        {canUpdate ? <UpdateForm goalId={goal.id} current={goal.current_value} status={goal.status} unit={goal.unit} /> :
          <p className="text-sm text-ink-2">Only the owner or someone who manages goals can post progress.</p>}
      </aside>
    </div>
  );
}
