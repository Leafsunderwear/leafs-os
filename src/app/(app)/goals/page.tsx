import Link from "next/link";
import type { Metadata } from "next";
import { Building2, CalendarClock, User, Users } from "lucide-react";
import { NewGoalForm } from "./new-goal-form";
import { GoalStatusBadge, ProgressBar, STATUS_LABEL, formatValue } from "@/components/goal-bits";
import { personName } from "@/components/people";
import { Avatar, cn, formatDue } from "@/components/ui/primitives";
import { getDepartments, getPeople } from "@/lib/projects";
import { getGoals, goalProgress } from "@/lib/modules";
import { getSession } from "@/lib/session";
import type { Department, Goal, GoalStatus } from "@/lib/types";

export const metadata: Metadata = { title: "Goals" };

const CATEGORY_LABEL: Record<string, string> = { revenue: "Revenue", growth: "Growth", customer: "Customer", brand: "Brand", operations: "Operations", team: "Team" };
const STATUS_COLOR: Record<GoalStatus, string> = { on_track: "var(--color-brand)", at_risk: "#c98a00", off_track: "var(--color-danger)", done: "var(--color-ink-2)" };
type View = "overview" | "company" | "departments" | "personal";

/** Progress ring: the goal's progress as an arc, in its status color. */
function Ring({ pct, status, size = 64, stroke = 6 }: { pct: number; status: GoalStatus; size?: number; stroke?: number }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <span className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }} role="img" aria-label={`${pct}%`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--color-bg-muted)" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={STATUS_COLOR[status]} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={`${(pct / 100) * c} ${c}`} />
      </svg>
      <span className="absolute text-[13px] font-semibold tabular-nums">{pct}%</span>
    </span>
  );
}

function daysLeft(due: string | null) {
  if (!due) return null;
  const d = Math.ceil((new Date(`${due}T23:59:59`).getTime() - Date.now()) / 86_400_000);
  return d < 0 ? `${-d}d overdue` : d === 0 ? "due today" : `${d}d left`;
}

export default async function GoalsPage({ searchParams }: { searchParams: Promise<{ new?: string; view?: string }> }) {
  const { new: openNew, view: v } = await searchParams;
  const view: View = (["company", "departments", "personal"] as const).includes(v as "company") ? (v as View) : "overview";
  const session = await getSession();
  const [goals, departments, people] = await Promise.all([getGoals(), getDepartments(), getPeople()]);
  const tops = goals.filter((g) => !g.parent_id || !goals.some((p) => p.id === g.parent_id));
  const children = (id: string) => goals.filter((g) => g.parent_id === id);
  const company = tops.filter((g) => g.level === "company");
  const personal = tops.filter((g) => g.level === "personal");
  const byDept = departments.map((d) => ({ dept: d, goals: tops.filter((g) => g.level === "department" && g.department_id === d.id) }));
  const activeDepts = byDept.filter((d) => d.goals.length);

  const open = goals.filter((g) => g.status !== "done");
  const avg = tops.length ? Math.round(tops.reduce((a, g) => a + goalProgress(g), 0) / tops.length) : 0;
  const summary: Record<GoalStatus, number> = { on_track: 0, at_risk: 0, off_track: 0, done: 0 };
  tops.forEach((g) => { summary[g.status]++; });
  const soon = open.filter((g) => g.due_date).sort((a, b) => a.due_date!.localeCompare(b.due_date!)).slice(0, 4);
  const tab = (id: View, label: string, n: number, icon: React.ReactNode) => (
    <Link href={id === "overview" ? "/goals" : `/goals?view=${id}`} aria-current={view === id ? "page" : undefined}
      className={cn("-mb-px flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm", view === id ? "border-brand font-medium text-ink" : "border-transparent text-ink-2 hover:text-ink")}>
      {icon}{label}<span className="text-xs text-ink-2">{n}</span>
    </Link>
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-[26px] font-semibold tracking-[-0.02em]">Goals</h1>
          <p className="text-ink-2">Where LEAFS is heading: company goals, the goals of each department, and personal targets. Goals marked <span className="rounded bg-brand-tint px-1 py-px text-[10px] font-semibold text-brand">LIVE</span> update themselves from Data.</p>
        </div>
        <NewGoalForm open={openNew === "1"} departments={departments} people={people} parents={goals.filter((g) => !g.parent_id)} me={session.profile.id}
          canCompany={session.access.can("goals.write")} deptWritable={departments.filter((d) => session.access.can("goals.write", d.id)).map((d) => d.id)} />
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-[1.2fr_1fr_1fr]">
        <div className="flex items-center gap-4 rounded-2xl border border-line p-4">
          <Ring pct={avg} status={avg >= 70 ? "on_track" : summary.off_track > summary.on_track ? "off_track" : "at_risk"} size={76} stroke={7} />
          <div className="flex flex-col gap-0.5">
            <span className="text-xs text-ink-2">Average progress</span>
            <span className="text-lg font-semibold">{tops.length} {tops.length === 1 ? "goal" : "goals"}</span>
            <span className="text-xs text-ink-2">{company.length} company · {activeDepts.reduce((a, d) => a + d.goals.length, 0)} department · {personal.length} personal</span>
          </div>
        </div>
        <div className="flex flex-col gap-2.5 rounded-2xl border border-line p-4">
          <span className="text-xs text-ink-2">Health</span>
          <div className="flex h-2.5 overflow-hidden rounded-full bg-bg-muted" role="img" aria-label={(Object.keys(summary) as GoalStatus[]).map((k) => `${STATUS_LABEL[k]}: ${summary[k]}`).join(", ")}>
            {(Object.keys(summary) as GoalStatus[]).map((k) => summary[k] > 0 && <div key={k} style={{ width: `${(summary[k] / Math.max(1, tops.length)) * 100}%`, background: STATUS_COLOR[k] }} />)}
          </div>
          <dl className="grid grid-cols-4 gap-1 text-center">
            {(Object.keys(summary) as GoalStatus[]).map((k) => (
              <div key={k} className="flex flex-col"><dd className="text-lg font-semibold tabular-nums" style={{ color: summary[k] ? STATUS_COLOR[k] : undefined }}>{summary[k]}</dd><dt className="text-[11px] text-ink-2">{STATUS_LABEL[k]}</dt></div>
            ))}
          </dl>
        </div>
        <div className="flex flex-col gap-2 rounded-2xl border border-line p-4">
          <span className="flex items-center gap-1.5 text-xs text-ink-2"><CalendarClock size={13} />Coming up</span>
          {soon.length === 0 ? <span className="text-sm text-ink-2">No deadlines set.</span> : soon.map((g) => (
            <Link key={g.id} href={`/goals/${g.id}`} className="flex items-center justify-between gap-2 text-sm hover:text-brand">
              <span className="truncate">{g.title}</span><span className={cn("shrink-0 text-xs", g.due_date! < new Date().toISOString().slice(0, 10) ? "text-danger" : "text-ink-2")}>{daysLeft(g.due_date)}</span>
            </Link>
          ))}
        </div>
      </div>

      <nav aria-label="Goal levels" className="flex flex-wrap gap-1 border-b border-line">
        {tab("overview", "Overview", tops.length, null)}
        {tab("company", "Company", company.length, <Building2 size={14} />)}
        {tab("departments", "Departments", activeDepts.reduce((a, d) => a + d.goals.length, 0), <Users size={14} />)}
        {tab("personal", "Personal", personal.length, <User size={14} />)}
      </nav>

      {tops.length === 0 && <p className="rounded-2xl border border-dashed border-line-strong px-4 py-12 text-center text-ink-2">No goals yet. Start with one company goal for this quarter, then let each department add its own.</p>}

      {(view === "overview" || view === "company") && company.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="flex items-center gap-2 text-[15px] font-semibold"><Building2 size={16} className="text-ink-2" />Company goals</h2>
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {company.map((g) => <GoalCard key={g.id} g={g} sub={children(g.id)} />)}
          </div>
        </section>
      )}

      {(view === "overview" || view === "departments") && (view === "departments" ? byDept : activeDepts).length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="flex items-center gap-2 text-[15px] font-semibold"><Users size={16} className="text-ink-2" />Departments</h2>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {(view === "departments" ? byDept : activeDepts).map(({ dept, goals: list }) => <DeptCard key={dept.id} dept={dept} goals={list} />)}
          </div>
        </section>
      )}

      {(view === "overview" || view === "personal") && personal.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="flex items-center gap-2 text-[15px] font-semibold"><User size={16} className="text-ink-2" />Personal</h2>
          <ul className="overflow-hidden rounded-2xl border border-line">{personal.map((g) => <CompactRow key={g.id} g={g} />)}</ul>
        </section>
      )}
    </div>
  );
}

function GoalCard({ g, sub }: { g: Goal; sub: Goal[] }) {
  const pct = goalProgress(g);
  return (
    <article className="flex flex-col gap-4 rounded-2xl border border-line p-5 transition hover:border-line-strong">
      <div className="flex items-start gap-4">
        <Ring pct={pct} status={g.status} />
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {g.category && <span className="rounded-full bg-bg-muted px-2 py-0.5 text-[11px] text-ink-body">{CATEGORY_LABEL[g.category]}</span>}
            {g.live && <span className="rounded bg-brand-tint px-1 py-px text-[10px] font-semibold text-brand">LIVE</span>}
            <GoalStatusBadge status={g.status} />
          </div>
          <Link href={`/goals/${g.id}`} className="text-[17px] font-semibold leading-snug tracking-[-0.01em] hover:text-brand">{g.title}</Link>
          <span className="text-sm tabular-nums text-ink-body"><span className="font-semibold text-ink">{formatValue(g.current_value, g.unit)}</span> of {formatValue(g.target_value, g.unit)}</span>
        </div>
      </div>
      {sub.length > 0 && (
        <ul className="flex flex-col gap-2.5 border-t border-line pt-3">
          {sub.map((k) => {
            const p = goalProgress(k);
            return (
              <li key={k.id}>
                <Link href={`/goals/${k.id}`} className="grid grid-cols-[minmax(0,1fr)_96px_36px] items-center gap-3 text-sm hover:text-brand">
                  <span className="truncate">{k.title}</span><ProgressBar pct={p} status={k.status} /><span className="text-right text-xs tabular-nums text-ink-2">{p}%</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      <div className="mt-auto flex items-center justify-between text-xs text-ink-2">
        <span className="flex items-center gap-1.5">{g.owner && <><Avatar name={personName(g.owner)} src={g.owner.avatar_url} size={20} />{personName(g.owner)}</>}</span>
        <span>{g.period ?? ""}{g.due_date ? ` · ${daysLeft(g.due_date)}` : ""}</span>
      </div>
    </article>
  );
}

function DeptCard({ dept, goals }: { dept: Department; goals: Goal[] }) {
  const avg = goals.length ? Math.round(goals.reduce((a, g) => a + goalProgress(g), 0) / goals.length) : 0;
  const color = dept.color ?? "#005c28";
  return (
    <article className="flex flex-col overflow-hidden rounded-2xl border border-line">
      <div className="flex items-center justify-between gap-3 px-4 py-3" style={{ background: `color-mix(in srgb, ${color} 10%, transparent)` }}>
        <span className="flex items-center gap-2 font-semibold"><span className="h-2.5 w-2.5 rounded-full" style={{ background: color }} />{dept.name}</span>
        {goals.length > 0 && <span className="text-xs tabular-nums text-ink-2">{avg}% avg</span>}
      </div>
      {goals.length === 0 ? <p className="px-4 py-5 text-sm text-ink-2">No goals yet.</p> : (
        <ul className="flex flex-col divide-y divide-line">
          {goals.map((g) => {
            const p = goalProgress(g);
            return (
              <li key={g.id}>
                <Link href={`/goals/${g.id}`} className="flex flex-col gap-1.5 px-4 py-3 hover:bg-bg-subtle">
                  <span className="flex items-start justify-between gap-2 text-sm"><span className="font-medium">{g.title}</span><GoalStatusBadge status={g.status} /></span>
                  <ProgressBar pct={p} status={g.status} />
                  <span className="flex justify-between text-xs tabular-nums text-ink-2"><span>{formatValue(g.current_value, g.unit)} / {formatValue(g.target_value, g.unit)}{g.live && " · LIVE"}</span><span>{g.due_date ? formatDue(g.due_date) : ""}</span></span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </article>
  );
}

function CompactRow({ g }: { g: Goal }) {
  const p = goalProgress(g);
  return (
    <li className="grid grid-cols-1 items-center gap-x-6 gap-y-2 border-b border-line px-4 py-3 last:border-b-0 hover:bg-bg-subtle md:grid-cols-[minmax(0,1fr)_200px_140px_100px]">
      <Link href={`/goals/${g.id}`} className="truncate font-medium hover:text-brand">{g.title}</Link>
      <span className="flex items-center gap-2"><ProgressBar pct={p} status={g.status} className="flex-1" /><span className="text-xs tabular-nums text-ink-2">{p}%</span></span>
      <span className="flex items-center gap-2 text-sm">{g.owner && <><Avatar name={personName(g.owner)} src={g.owner.avatar_url} size={20} /><span className="truncate">{personName(g.owner)}</span></>}</span>
      <span className="md:justify-self-end"><GoalStatusBadge status={g.status} /></span>
    </li>
  );
}
