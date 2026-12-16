import type { Metadata } from "next";
import { NewTaskForm } from "./new-task-form";
import { TaskList } from "@/components/task-list";
import { bucketTasks, getMyOpenTasks } from "@/lib/data";
import { getSession } from "@/lib/session";

export const metadata: Metadata = { title: "My tasks" };

export default async function TasksPage({ searchParams }: { searchParams: Promise<{ new?: string }> }) {
  const { new: openNew } = await searchParams;
  const session = await getSession();
  const tasks = await getMyOpenTasks(session);
  const b = bucketTasks(tasks);
  const groups = [
    { label: "Overdue", note: "Past the due date", items: b.overdue, tone: "danger" },
    { label: "Today", note: "Due today", items: b.today, tone: "brand" },
    { label: "Next 7 days", note: "Coming up this week", items: b.upcoming, tone: "neutral" },
    { label: "Later or no date", note: "Plan these in when you can", items: b.later, tone: "neutral" },
  ] as const;
  const accent = { danger: "var(--color-danger)", brand: "var(--color-brand)", neutral: "var(--color-line-strong)" };

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-2">
        <h1 className="text-[26px] font-semibold tracking-[-0.02em]">My tasks</h1>
        <p className="text-ink-2">Everything assigned to you across all boards, plus your personal tasks. Tick a task to finish it.</p>
      </div>

      <section aria-label="Overview" className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {groups.map((g) => (
          <a key={g.label} href={`#${g.label.replace(/\W+/g, "-").toLowerCase()}`} className="relative flex flex-col gap-1 overflow-hidden rounded-xl border border-line px-4 py-3 hover:border-line-strong">
            <span aria-hidden="true" className="absolute inset-x-0 top-0 h-[3px]" style={{ background: accent[g.tone] }} />
            <span className="text-xs text-ink-2">{g.label}</span>
            <span className={`text-[24px] font-semibold tabular-nums ${g.tone === "danger" && g.items.length ? "text-danger" : ""}`}>{g.items.length}</span>
          </a>
        ))}
      </section>

      <NewTaskForm autoFocus={openNew === "1"} />

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        {groups.map((g) => (
          <section key={g.label} id={g.label.replace(/\W+/g, "-").toLowerCase()} className="flex scroll-mt-24 flex-col gap-2 rounded-2xl border border-line p-4">
            <div className="flex items-baseline justify-between gap-2 px-1">
              <h2 className="flex items-center gap-2 text-[15px] font-semibold"><span className="h-2 w-2 rounded-full" style={{ background: accent[g.tone] }} />{g.label}<span className="text-xs font-normal text-ink-2">{g.items.length}</span></h2>
              <span className="text-xs text-ink-2">{g.note}</span>
            </div>
            <TaskList tasks={g.items} overdueIds={b.overdue.map((t) => t.id)} />
          </section>
        ))}
      </div>
    </div>
  );
}
