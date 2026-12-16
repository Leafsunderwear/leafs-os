"use client";

import Link from "next/link";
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

  if (compact) {
    return (
      <ul className="flex flex-col gap-3.5">
        {tasks.map((t) => {
          const checked = done.has(t.id);
          const overdue = overdueIds.includes(t.id);
          return (
            <li key={t.id}>
              <div className="flex items-start gap-3 leading-snug">
                <input type="checkbox" checked={checked} aria-label={`Mark ${t.identifier} as done`}
                  onChange={() => start(async () => { setDone(t.id); await setTaskDone(t.id, !checked); })}
                  className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-brand" />
                <span className="flex min-w-0 flex-col gap-0.5">
                  <Link href={`/tasks/${t.identifier}`} className={checked ? "text-ink-2 line-through" : "hover:text-brand"}>{t.title}</Link>
                  <span className={`text-xs ${overdue ? "text-danger" : "text-ink-2"}`}>
                    {t.identifier}{t.project ? ` · ${t.project.name}` : ""}{overdue ? ` · overdue since ${dueText(t.due_date)}` : ""}
                  </span>
                </span>
              </div>
            </li>
          );
        })}
      </ul>
    );
  }

  // Full list (My tasks): one row per task with project, priority, status and due date.
  return (
    <ul className="flex flex-col divide-y divide-line">
      {tasks.map((t) => {
        const checked = done.has(t.id);
        const overdue = overdueIds.includes(t.id);
        return (
          <li key={t.id} className="group flex items-center gap-3 px-1 py-2.5 hover:bg-bg-subtle">
            <input type="checkbox" checked={checked} aria-label={`Mark ${t.identifier} as done`}
              onChange={() => start(async () => { setDone(t.id); await setTaskDone(t.id, !checked); })}
              className="h-4 w-4 shrink-0 cursor-pointer accent-brand" />
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <Link href={`/tasks/${t.identifier}`} className={checked ? "truncate text-ink-2 line-through" : "truncate text-[14px] font-medium hover:text-brand"}>{t.title}</Link>
              <span className="flex items-center gap-1.5 text-xs text-ink-2">
                <span className="font-mono">{t.identifier}</span>
                {t.project && <><span aria-hidden="true">·</span><span className="truncate">{t.project.name}</span></>}
                {t.status && <><span aria-hidden="true">·</span><span className="flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full" style={{ background: t.status.color }} />{t.status.name}</span></>}
              </span>
            </span>
            {t.priority >= 3 && <span className={`shrink-0 rounded px-1.5 py-0.5 text-[11px] font-medium ${t.priority === 4 ? "bg-danger/10 text-danger" : "bg-warn-bg text-warn-ink"}`}>{t.priority === 4 ? "Urgent" : "High"}</span>}
            <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] ${overdue ? "bg-danger/10 font-medium text-danger" : t.due_date ? "bg-bg-muted text-ink-body" : "text-ink-2"}`}>
              {t.due_date ? formatDue(t.due_date) : "No date"}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
