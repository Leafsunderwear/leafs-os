"use client";

import { useState, useTransition } from "react";
import { archiveTask, setAssignee, setStatus, updateTask } from "../../projects/actions";
import { PRIORITY, personName } from "@/components/people";
import { Avatar, buttonClass, cn, inputClass } from "@/components/ui/primitives";
import type { Person, ProjectTask, Status } from "@/lib/types";

const label = "text-xs font-medium text-ink-2";

/** Main column (title, description) and side panel (status, people, dates) of a task, edited in place. */
export function TaskEditor({ task, statuses, people, canEdit, part }: {
  task: ProjectTask; statuses: Status[]; people: Person[]; canEdit: boolean; part: "main" | "side";
}) {
  const [pending, start] = useTransition();
  const [title, setTitle] = useState(task.title);
  const [description, setDescription] = useState(task.description ?? "");
  const [editingDesc, setEditingDesc] = useState(false);
  const key = task.project?.key ?? null;
  const save = (fields: Parameters<typeof updateTask>[3]) => start(async () => { await updateTask(task.id, task.identifier, key, fields); });

  if (part === "main") {
    return (
      <div className="flex flex-col gap-4">
        {canEdit ? (
          <textarea
            aria-label="Title"
            rows={1}
            value={title}
            onChange={(e) => setTitle(e.target.value.replace(/\n/g, " "))}
            onBlur={() => title.trim() && title !== task.title && save({ title })}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); (e.target as HTMLTextAreaElement).blur(); } }}
            className="-mx-2 resize-none rounded-md border border-transparent px-2 py-1 text-[24px] font-semibold leading-tight tracking-[-0.02em] [field-sizing:content] hover:border-line focus:border-brand focus:outline-none"
          />
        ) : (
          <h1 className="text-[24px] font-semibold tracking-[-0.02em]">{task.title}</h1>
        )}
        {editingDesc ? (
          <div className="flex flex-col gap-2">
            <textarea
              aria-label="Description"
              autoFocus
              rows={8}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className={cn(inputClass, "h-auto py-2 leading-relaxed")}
            />
            <div className="flex gap-2">
              <button type="button" className={buttonClass.primary} disabled={pending} onClick={() => { save({ description }); setEditingDesc(false); }}>Save</button>
              <button type="button" className={buttonClass.ghost} onClick={() => { setDescription(task.description ?? ""); setEditingDesc(false); }}>Cancel</button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            disabled={!canEdit}
            onClick={() => setEditingDesc(true)}
            className="-mx-2 rounded-md px-2 py-1.5 text-left leading-relaxed text-ink-body enabled:hover:bg-bg-subtle"
          >
            {description ? <span className="whitespace-pre-wrap">{description}</span> : <span className="text-ink-2">{canEdit ? "Add a description…" : "No description."}</span>}
          </button>
        )}
      </div>
    );
  }

  const assigned = new Set(task.assignees.map((a) => a.id));
  return (
    <div className="flex flex-col gap-5">
      <label className="flex flex-col gap-1.5">
        <span className={label}>Status</span>
        <select
          disabled={!canEdit}
          defaultValue={task.status_id}
          onChange={(e) => { const v = e.target.value; start(async () => { await setStatus(task.id, v, key ?? undefined, task.identifier); }); }}
          className={inputClass}
        >
          {statuses.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </label>

      <div className="flex flex-col gap-1.5">
        <span className={label}>Assignees</span>
        <ul className="flex flex-col gap-1">
          {people.map((p) => {
            const on = assigned.has(p.id);
            if (!canEdit && !on) return null;
            return (
              <li key={p.id}>
                <label className={cn("flex items-center gap-2 rounded-md px-1.5 py-1 text-sm", canEdit && "cursor-pointer hover:bg-bg-subtle")}>
                  {canEdit && (
                    <input
                      type="checkbox"
                      defaultChecked={on}
                      onChange={(e) => { const v = e.target.checked; start(async () => { await setAssignee(task.id, p.id, v, task.identifier, key); }); }}
                      className="h-3.5 w-3.5 accent-brand"
                    />
                  )}
                  <Avatar name={personName(p)} src={p.avatar_url} size={20} />
                  <span className="truncate">{personName(p)}</span>
                </label>
              </li>
            );
          })}
        </ul>
      </div>

      <label className="flex flex-col gap-1.5">
        <span className={label}>Due date</span>
        <input type="date" disabled={!canEdit} defaultValue={task.due_date ?? ""} onChange={(e) => save({ due_date: e.target.value })} className={inputClass} />
      </label>

      <label className="flex flex-col gap-1.5">
        <span className={label}>Priority</span>
        <select disabled={!canEdit} defaultValue={String(task.priority)} onChange={(e) => save({ priority: Number(e.target.value) })} className={inputClass}>
          {PRIORITY.map((p, i) => <option key={p} value={i}>{p}</option>)}
        </select>
      </label>

      <dl className="flex flex-col gap-1 border-t border-line pt-4 text-xs text-ink-2">
        <div className="flex justify-between"><dt>Created</dt><dd>{new Date(task.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</dd></div>
        {task.completed_at && <div className="flex justify-between"><dt>Completed</dt><dd>{new Date(task.completed_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</dd></div>}
      </dl>

      {canEdit && (
        <button
          type="button"
          className={cn(buttonClass.ghost, "self-start px-0 hover:bg-transparent hover:text-danger")}
          onClick={() => { if (confirm(`Archive ${task.identifier}? It disappears from lists but stays in the history.`)) start(async () => { await archiveTask(task.id, task.identifier, key); }); }}
        >
          Archive task
        </button>
      )}
      {pending && <span role="status" className="text-xs text-ink-2">Saving…</span>}
    </div>
  );
}
