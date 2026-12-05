import type { Metadata } from "next";
import { NewTaskForm } from "./new-task-form";
import { TaskList } from "@/components/task-list";
import { SectionLabel } from "@/components/ui/primitives";
import { bucketTasks, getMyOpenTasks } from "@/lib/data";
import { getSession } from "@/lib/session";

export const metadata: Metadata = { title: "My tasks" };

export default async function TasksPage({ searchParams }: { searchParams: Promise<{ new?: string }> }) {
  const { new: openNew } = await searchParams;
  const session = await getSession();
  const tasks = await getMyOpenTasks(session);
  const b = bucketTasks(tasks);
  const groups = [
    { label: "Overdue", items: b.overdue },
    { label: "Today", items: b.today },
    { label: "Next 7 days", items: b.upcoming },
    { label: "Later or no date", items: b.later },
  ];

  return (
    <div className="flex flex-col gap-10">
      <div className="flex flex-col gap-2">
        <h1 className="text-[26px] font-semibold tracking-[-0.02em]">My tasks</h1>
        <p className="text-sm text-ink-2">
          Everything assigned to you and your personal tasks. Projects, boards and other views arrive in phase 2.
        </p>
      </div>
      <NewTaskForm autoFocus={openNew === "1"} />
      <div className="grid grid-cols-1 gap-x-12 gap-y-10 md:grid-cols-2">
        {groups.map((g) => (
          <section key={g.label} className="flex flex-col gap-3.5 border-t border-line pt-5">
            <SectionLabel>{g.label} · {g.items.length}</SectionLabel>
            <TaskList tasks={g.items} overdueIds={b.overdue.map((t) => t.id)} />
          </section>
        ))}
      </div>
    </div>
  );
}
