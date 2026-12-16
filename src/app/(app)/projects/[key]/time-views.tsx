import Link from "next/link";
import { AvatarStack, StatusDot } from "@/components/people";
import { cn } from "@/components/ui/primitives";
import { addDays, localDate, startOfMonth, startOfWeek } from "@/lib/time";
import type { ProjectTask } from "@/lib/types";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const isClosed = (t: ProjectTask) => !!t.completed_at || t.status?.category === "canceled";
const dayNum = (d: string) => Number(d.slice(8, 10));
const monthLabel = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

function shiftMonth(month: string, by: number) {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + by, 1));
  return d.toISOString().slice(0, 7);
}

function MonthNav({ projectKey, view, month }: { projectKey: string; view: string; month: string }) {
  const href = (m: string) => `/projects/${projectKey}?view=${view}&month=${m}`;
  const link = "rounded-md border border-line px-2.5 py-1 text-sm hover:bg-bg-subtle";
  return (
    <div className="flex items-center gap-2">
      <Link href={href(shiftMonth(month, -1))} className={link} aria-label="Previous month">←</Link>
      <Link href={href(localDate().slice(0, 7))} className={link}>Today</Link>
      <Link href={href(shiftMonth(month, 1))} className={link} aria-label="Next month">→</Link>
      <span className="ml-2 text-sm font-semibold">{monthLabel(`${month}-01`)}</span>
    </div>
  );
}

/** Month grid with each task on its due date. Tasks without a due date are listed underneath. */
export function ProjectCalendar({ tasks, projectKey, month }: { tasks: ProjectTask[]; projectKey: string; month: string }) {
  const today = localDate();
  const first = startOfWeek(startOfMonth(`${month}-01`));
  const days = Array.from({ length: 42 }, (_, i) => addDays(first, i));
  const byDay = new Map<string, ProjectTask[]>();
  tasks.filter((t) => t.due_date).forEach((t) => byDay.set(t.due_date!, [...(byDay.get(t.due_date!) ?? []), t]));
  const undated = tasks.filter((t) => !t.due_date && !isClosed(t));

  return (
    <div className="flex flex-col gap-4">
      <MonthNav projectKey={projectKey} view="calendar" month={month} />
      <div className="overflow-x-auto">
        <div className="grid min-w-[760px] grid-cols-7 overflow-hidden rounded-lg border border-line">
          {WEEKDAYS.map((d) => <div key={d} className="border-b border-line bg-bg-subtle px-2 py-1.5 text-xs font-medium text-ink-2">{d}</div>)}
          {days.map((d, i) => {
            const items = byDay.get(d) ?? [];
            const inMonth = d.startsWith(month);
            return (
              <div key={d} className={cn("flex min-h-[104px] flex-col gap-1 border-line p-1.5", i % 7 !== 6 && "border-r", i < 35 && "border-b", !inMonth && "bg-bg-subtle/60")}>
                <span className={cn("self-start rounded px-1 text-xs", d === today ? "bg-brand font-semibold text-white" : inMonth ? "text-ink" : "text-ink-2/70")}>{dayNum(d)}</span>
                {items.slice(0, 3).map((t) => (
                  <Link key={t.id} href={`/projects/${projectKey}?view=calendar&month=${month}&task=${t.identifier}`} scroll={false} title={t.title}
                    className={cn("flex items-center gap-1.5 truncate rounded border border-line bg-bg px-1.5 py-0.5 text-xs hover:border-line-strong", isClosed(t) && "text-ink-2 line-through")}>
                    <StatusDot category={t.status?.category ?? "unstarted"} color={t.status?.color ?? "#8a918d"} />
                    <span className="truncate">{t.title}</span>
                  </Link>
                ))}
                {items.length > 3 && <span className="px-1 text-[11px] text-ink-2">+{items.length - 3} more</span>}
              </div>
            );
          })}
        </div>
      </div>
      {undated.length > 0 && (
        <p className="text-sm text-ink-2">{undated.length} open {undated.length === 1 ? "task has" : "tasks have"} no due date and {undated.length === 1 ? "is" : "are"} not shown. Set a due date in the list view.</p>
      )}
    </div>
  );
}

/**
 * Timeline: one bar per open task from its start date (or, without one, the day it was created) to its due date.
 */
export function ProjectTimeline({ tasks, projectKey, month }: { tasks: ProjectTask[]; projectKey: string; month: string }) {
  const today = localDate();
  const start = startOfWeek(`${month}-01`);
  const span = 6 * 7; // six weeks visible
  const end = addDays(start, span - 1);
  const dated = tasks.filter((t) => t.due_date && !isClosed(t)).sort((a, b) => a.due_date!.localeCompare(b.due_date!));
  const begin = (t: ProjectTask) => t.start_date ?? t.created_at.slice(0, 10);
  const visible = dated.filter((t) => t.due_date! >= start && begin(t) <= end);
  const idx = (d: string) => Math.round((Date.parse(`${d}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86400000);
  const weeks = Array.from({ length: 6 }, (_, i) => addDays(start, i * 7));
  const todayIdx = idx(today);

  return (
    <div className="flex flex-col gap-4">
      <MonthNav projectKey={projectKey} view="timeline" month={month} />
      <div className="overflow-x-auto rounded-lg border border-line">
        <div className="min-w-[880px]">
          <div className="grid grid-cols-[240px_1fr] border-b border-line bg-bg-subtle text-xs text-ink-2">
            <div className="px-3 py-1.5 font-medium">Task</div>
            <div className="grid grid-cols-6">
              {weeks.map((w) => <div key={w} className="border-l border-line px-2 py-1.5">{new Date(`${w}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })}</div>)}
            </div>
          </div>
          {visible.length === 0 && <p className="px-3 py-8 text-center text-sm text-ink-2">No open tasks with a due date in these six weeks.</p>}
          {visible.map((t) => {
            const from = Math.max(0, idx(begin(t)));
            const to = Math.min(span - 1, idx(t.due_date!));
            const overdue = t.due_date! < today;
            return (
              <div key={t.id} className="grid grid-cols-[240px_1fr] border-b border-line last:border-b-0 hover:bg-bg-subtle/60">
                <Link href={`/projects/${projectKey}?view=timeline&month=${month}&task=${t.identifier}`} scroll={false} className="flex min-w-0 items-center gap-2 px-3 py-2 text-sm">
                  <StatusDot category={t.status?.category ?? "unstarted"} color={t.status?.color ?? "#8a918d"} />
                  <span className="truncate hover:text-brand">{t.title}</span>
                </Link>
                <div className="relative grid grid-cols-6">
                  {weeks.map((w) => <div key={w} className="border-l border-line" />)}
                  {todayIdx >= 0 && todayIdx < span && (
                    <div aria-hidden="true" className="absolute inset-y-0 w-px bg-brand/50" style={{ left: `${((todayIdx + 0.5) / span) * 100}%` }} />
                  )}
                  <div
                    className={cn("absolute top-1/2 flex h-5 -translate-y-1/2 items-center justify-end gap-1 rounded px-1", overdue ? "bg-[#fbeceb] [[data-theme=dark]_&]:bg-[#2c1716]" : "bg-brand-tint")}
                    style={{ left: `${(from / span) * 100}%`, width: `${(Math.max(1, to - from + 1) / span) * 100}%` }}
                    title={`${t.start_date ? `Start ${t.start_date}` : `Created ${t.created_at.slice(0, 10)}`} · due ${t.due_date}`}
                  >
                    <span className={cn("h-3 w-1 rounded-sm", overdue ? "bg-danger" : "bg-brand")} />
                  </div>
                  {t.assignees.length > 0 && (
                    <div className="absolute right-2 top-1/2 -translate-y-1/2"><AvatarStack people={t.assignees} size={18} /></div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <p className="text-xs text-ink-2">Bars run from a task&apos;s start date (or the day it was created, when it has none) to its due date. Closed tasks and tasks without a due date are left out.</p>
    </div>
  );
}
