"use client";

import Link from "next/link";
import { useOptimistic, useState, useTransition } from "react";
import { setStatus } from "../actions";
import { AvatarStack, PriorityMark, StatusDot } from "@/components/people";
import { cn, formatDue } from "@/components/ui/primitives";
import type { ProjectTask, Status } from "@/lib/types";

/**
 * Kanban board: one column per status. Cards are dragged between columns with the mouse;
 * each card also has a "Move to" menu so keyboard and touch users can do the same.
 */
export function Board({ tasks, statuses, projectKey, canEdit }: { tasks: ProjectTask[]; statuses: Status[]; projectKey: string; canEdit: boolean }) {
  const [, start] = useTransition();
  const [over, setOver] = useState<string | null>(null);
  const [items, move] = useOptimistic(tasks, (list, { id, statusId }: { id: string; statusId: string }) => {
    const s = statuses.find((x) => x.id === statusId);
    return list.map((t) => (t.id === id && s ? { ...t, status_id: statusId, status: { name: s.name, category: s.category, color: s.color } } : t));
  });
  const today = new Date().toISOString().slice(0, 10);
  const columns = statuses.filter((s) => s.category !== "canceled");

  const moveTo = (id: string, statusId: string) =>
    start(async () => { move({ id, statusId }); await setStatus(id, statusId, projectKey); });

  return (
    <div className="overflow-x-auto pb-2">
      <div className="grid auto-cols-[minmax(196px,1fr)] grid-flow-col gap-3">
        {columns.map((col) => {
          const cards = items.filter((t) => t.status_id === col.id);
          return (
            <section
              key={col.id}
              aria-label={col.name}
              onDragOver={(e) => { if (canEdit) { e.preventDefault(); setOver(col.id); } }}
              onDragLeave={() => setOver((o) => (o === col.id ? null : o))}
              onDrop={(e) => {
                e.preventDefault();
                setOver(null);
                const id = e.dataTransfer.getData("text/task-id");
                const t = items.find((x) => x.id === id);
                if (t && t.status_id !== col.id) moveTo(id, col.id);
              }}
              className={cn(
                "flex min-w-0 flex-col gap-2 rounded-lg border bg-bg-subtle p-2 transition-colors",
                over === col.id ? "border-brand bg-brand-tint" : "border-line",
              )}
            >
              <h2 className="flex items-center gap-2 px-1.5 py-1 text-[13px] font-semibold">
                <StatusDot color={col.color} category={col.category} />
                {col.name}
                <span className="font-normal text-ink-2">{cards.length}</span>
              </h2>
              <ul className="flex min-h-16 flex-col gap-2">
                {cards.map((t) => {
                  const overdue = t.due_date && t.due_date < today && !t.completed_at;
                  return (
                    <li
                      key={t.id}
                      draggable={canEdit}
                      onDragStart={(e) => { e.dataTransfer.setData("text/task-id", t.id); e.dataTransfer.effectAllowed = "move"; }}
                      className={cn("flex flex-col gap-2 rounded-md border border-line bg-bg p-3 shadow-[0_1px_0_rgba(0,0,0,0.03)]", canEdit && "cursor-grab active:cursor-grabbing")}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] text-ink-2">{t.identifier}</span>
                        <PriorityMark value={t.priority} />
                      </div>
                      <Link href={`/projects/${projectKey}?view=board&task=${t.identifier}`} scroll={false} className="text-[13px] font-medium leading-snug hover:text-brand">{t.title}</Link>
                      <div className="flex items-center justify-between gap-2">
                        <AvatarStack people={t.assignees} size={20} />
                        {t.due_date && <span className={cn("text-xs", overdue ? "font-medium text-danger" : "text-ink-2")}>{formatDue(t.due_date)}</span>}
                      </div>
                      {canEdit && (
                        <select
                          aria-label={`Move ${t.identifier} to`}
                          value={t.status_id}
                          onChange={(e) => moveTo(t.id, e.target.value)}
                          className="sr-only focus:not-sr-only focus:h-7 focus:rounded-md focus:border focus:border-line-strong focus:px-2 focus:text-xs"
                        >
                          {statuses.map((s) => <option key={s.id} value={s.id}>Move to {s.name}</option>)}
                        </select>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
