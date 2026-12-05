"use client";

import Link from "next/link";
import { useOptimistic, useTransition } from "react";
import { setStatus } from "../actions";
import { AvatarStack, PriorityMark, StatusDot } from "@/components/people";
import { formatDue } from "@/components/ui/primitives";
import type { ProjectTask, Status } from "@/lib/types";

/** Tasks grouped by status, closed groups last. Status changes inline. */
export function ListView({ tasks, statuses, projectKey, canEdit }: { tasks: ProjectTask[]; statuses: Status[]; projectKey: string; canEdit: boolean }) {
  const [, start] = useTransition();
  const [items, move] = useOptimistic(tasks, (list, { id, statusId }: { id: string; statusId: string }) => {
    const s = statuses.find((x) => x.id === statusId);
    return list.map((t) => (t.id === id && s ? { ...t, status_id: statusId, status: { name: s.name, category: s.category, color: s.color } } : t));
  });
  const today = new Date().toISOString().slice(0, 10);

  if (items.length === 0) return <p className="py-8 text-center text-ink-2">No tasks yet.</p>;

  return (
    <div className="flex flex-col gap-6">
      {statuses.map((s) => {
        const group = items.filter((t) => t.status_id === s.id);
        if (group.length === 0) return null;
        return (
          <section key={s.id} aria-labelledby={`grp-${s.id}`} className="overflow-hidden rounded-lg border border-line">
            <h2 id={`grp-${s.id}`} className="flex items-center gap-2 border-b border-line bg-bg-subtle px-4 py-2 text-[13px] font-semibold">
              <StatusDot color={s.color} category={s.category} />
              {s.name}
              <span className="font-normal text-ink-2">{group.length}</span>
            </h2>
            <ul>
              {group.map((t) => {
                const overdue = t.due_date && t.due_date < today && !t.completed_at;
                return (
                  <li key={t.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-line px-4 py-2.5 last:border-b-0 hover:bg-bg-subtle">
                    <span className="w-16 shrink-0 font-mono text-xs text-ink-2">{t.identifier}</span>
                    <Link href={`/tasks/${t.identifier}`} className="min-w-[200px] flex-1 truncate font-medium hover:text-brand">{t.title}</Link>
                    <PriorityMark value={t.priority} />
                    <span className={`w-20 text-xs ${overdue ? "font-medium text-danger" : "text-ink-2"}`}>{t.due_date ? formatDue(t.due_date) : ""}</span>
                    <span className="w-20"><AvatarStack people={t.assignees} size={22} /></span>
                    {canEdit ? (
                      <select
                        aria-label={`Status of ${t.identifier}`}
                        value={t.status_id}
                        onChange={(e) => {
                          const statusId = e.target.value;
                          start(async () => { move({ id: t.id, statusId }); await setStatus(t.id, statusId, projectKey); });
                        }}
                        className="h-7 w-32 rounded-md border border-line-strong bg-bg px-2 text-xs"
                      >
                        {statuses.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                      </select>
                    ) : (
                      <span className="w-32 text-xs text-ink-2">{t.status?.name}</span>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
