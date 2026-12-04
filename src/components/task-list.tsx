"use client";

import { useOptimistic, useTransition } from "react";
import { setTaskDone } from "@/app/(app)/tasks/actions";
import { formatDue } from "@/components/ui/primitives";
import type { TaskWithRefs } from "@/lib/types";

const dueText = (d: string | null) => {
  const f = formatDue(d);
  return ["Today", "Tomorrow", "Yesterday", "No date"].includes(f) ? f.toLowerCase() : f;
};

export function TaskList({ tasks, overdueIds = [], compact = false }: { tasks: TaskWithRefs[]; overdueIds?: string[]; compact?: boolean }) {
  const [, start] = useTransition();
  const [done, setDone] = useOptimistic<Set<string>, string>(new Set(), (s, id) => {
    const n = new Set(s);
    if (n.has(id)) n.delete(id); else n.add(id);
    return n;
  });

  if (tasks.length === 0) return <p className="text-sm text-ink-2">Nothing here.</p>;

  return (
    <ul className="flex flex-col gap-3.5">
      {tasks.map((t) => {
        const checked = done.has(t.id);
        const overdue = overdueIds.includes(t.id);
        return (
          <li key={t.id}>
            <label className="flex cursor-pointer items-start gap-3 leading-snug">
              <input
                type="checkbox"
                checked={checked}
                onChange={() => start(async () => { setDone(t.id); await setTaskDone(t.id, !checked); })}
                className="mt-0.5 h-4 w-4 shrink-0 accent-brand"
              />
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className={checked ? "text-ink-2 line-through" : ""}>{t.title}</span>
                <span className={`text-xs ${overdue ? "text-danger" : "text-ink-2"}`}>
                  {t.identifier}
                  {t.project ? ` · ${t.project.name}` : ""}
                  {!compact || overdue ? ` · ${overdue ? "overdue since " : ""}${dueText(t.due_date)}` : ""}
                </span>
              </span>
            </label>
          </li>
        );
      })}
    </ul>
  );
}
