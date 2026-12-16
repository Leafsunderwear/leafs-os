"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { Calendar, ChevronDown, ChevronRight, MoreHorizontal, Plus, UserPlus } from "lucide-react";
import { createGroup, deleteGroup, quickAddTask, setAssignee, setColumnValue, setTaskCell, updateGroup, type BoardResult } from "../actions";
import { AddColumnButton, ColumnHeader, CustomCell, columnTotal } from "./custom-columns";
import { AvatarStack, PRIORITY } from "@/components/people";
import { cn } from "@/components/ui/primitives";
import type { BoardColumn, CellValue, Person, ProjectTask, Status, TaskGroup } from "@/lib/types";

/** Group colors: LEAFS green first, then distinct, calm hues that read on light and dark. */
export const GROUP_COLORS = ["#005c28", "#2f6fbf", "#c2410c", "#7c3aed", "#b45309", "#0f766e", "#be185d", "#6b716e"];

const PRIORITY_STYLE = ["text-ink-2", "text-ink-body", "text-ink-body", "font-medium text-warn-ink", "font-semibold text-danger"];

type Patch = Partial<Pick<ProjectTask, "status_id" | "priority" | "start_date" | "due_date" | "group_id" | "assignees" | "status">>;

/**
 * Monday-style table: tasks in colored groups, every cell editable in place,
 * a status bar per group and "+ Add task" at the bottom of each group.
 */
export function TableView({ tasks, groups, statuses, people, projectId, projectKey, canEdit, columns, values: initialValues }: {
  tasks: ProjectTask[]; groups: TaskGroup[]; statuses: Status[]; people: Person[];
  projectId: string; projectKey: string; canEdit: boolean;
  columns: BoardColumn[]; values: Record<string, Record<string, CellValue>>;
}) {
  const [values, setValues] = useState(initialValues);
  useEffect(() => setValues(initialValues), [initialValues]);
  // Local copy so edits show instantly; the server refresh replaces it with the saved state.
  const [rows, setRows] = useState(tasks);
  useEffect(() => setRows(tasks), [tasks]);
  const [error, setError] = useState("");
  const [, start] = useTransition();
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());

  const run = (fn: () => Promise<BoardResult | void>) => start(async () => {
    const r = await fn();
    setError(r && !r.ok ? r.message ?? "Not saved." : "");
  });
  const patch = (id: string, p: Patch) => setRows((list) => list.map((t) => (t.id === id ? { ...t, ...p } : t)));
  const setCell = (taskId: string, colId: string, v: CellValue) => {
    setValues((all) => ({ ...all, [taskId]: { ...all[taskId], [colId]: v } }));
    run(() => setColumnValue(taskId, colId, projectKey, v));
  };
  const showMove = canEdit && groups.length > 1;
  const colSpan = 6 + columns.length + (showMove ? 1 : 0) + (canEdit ? 1 : 0);

  const sections = useMemo(() => {
    const list = groups.map((g) => ({ group: g as TaskGroup | null, items: rows.filter((t) => t.group_id === g.id) }));
    const loose = rows.filter((t) => !t.group_id || !groups.some((g) => g.id === t.group_id));
    if (loose.length || groups.length === 0) list.push({ group: null, items: loose });
    return list;
  }, [groups, rows]);

  const toggle = (id: string) => setCollapsed((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  return (
    <div className="flex flex-col gap-6">
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      {sections.map(({ group, items }) => {
        const gid = group?.id ?? "none";
        const color = group?.color ?? "#6b716e";
        const open = !collapsed.has(gid);
        return (
          <section key={gid} className="flex flex-col gap-1.5" aria-label={group?.name ?? "No group"}>
            <GroupHeader group={group} color={color} count={items.length} open={open} onToggle={() => toggle(gid)}
              canEdit={canEdit} projectKey={projectKey} run={run} />
            {open && (
              <div className="overflow-hidden rounded-xl border border-line" style={{ borderLeft: `4px solid ${color}` }}>
              <div className="overflow-x-auto overscroll-x-contain [scrollbar-width:thin]">
                <table className="w-full border-separate border-spacing-0 text-sm" style={{ minWidth: 300 + 7 * 130 + columns.length * 160 }}>
                  <thead>
                    <tr className="text-left text-xs text-ink-2">
                      <th className="sticky left-0 z-[2] min-w-[300px] border-b border-r border-line bg-bg px-3 py-2 font-medium">Task</th>
                      <th className="w-28 min-w-[110px] border-b border-l border-line px-3 py-2 text-center font-medium">Owner</th>
                      <th className="w-40 min-w-[150px] border-b border-l border-line px-2 py-2 text-center font-medium">Status</th>
                      <th className="w-28 min-w-[110px] border-b border-l border-line px-2 py-2 text-center font-medium">Priority</th>
                      <th className="w-36 min-w-[130px] border-b border-l border-line px-2 py-2 text-center font-medium">Start</th>
                      <th className="w-36 min-w-[130px] border-b border-l border-line px-2 py-2 text-center font-medium">Due</th>
                      {columns.map((c) => (
                        <th key={c.id} className="w-40 min-w-[160px] border-b border-l border-line px-2 py-2 text-center font-medium">
                          <ColumnHeader col={c} canEdit={canEdit} projectKey={projectKey} run={run} />
                        </th>
                      ))}
                      {showMove && <th className="w-10 border-b border-l border-line"><span className="sr-only">Move</span></th>}
                      {canEdit && <th className="w-10 border-b border-l border-line px-1"><AddColumnButton projectId={projectId} projectKey={projectKey} run={run} /></th>}
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((t) => (
                      <Row key={t.id} t={t} statuses={statuses} people={people} groups={groups} projectKey={projectKey}
                        canEdit={canEdit} patch={patch} run={run} columns={columns} values={values[t.id] ?? {}} setCell={setCell} />
                    ))}
                    {canEdit && (
                      <tr>
                        <td colSpan={colSpan} className="px-3 py-1.5">
                          <div className="sticky left-3 w-[min(420px,70vw)]"><AddTask onAdd={(title) => run(() => quickAddTask(projectId, projectKey, group?.id ?? null, title))} /></div>
                        </td>
                      </tr>
                    )}
                  </tbody>
                  {columns.some((c) => columnTotal(c, items.map((t) => values[t.id]?.[c.id]))) && (
                    <tfoot>
                      <tr className="text-xs text-ink-2">
                        <td colSpan={6} className="sticky left-0 bg-bg px-3 py-1.5 text-left font-medium">Total</td>
                        {columns.map((c) => <td key={c.id} className="border-l border-line px-2 py-1.5 text-right font-medium tabular-nums text-ink">{columnTotal(c, items.map((t) => values[t.id]?.[c.id])) ?? ""}</td>)}
                        {showMove && <td />}
                        {canEdit && <td />}
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
                {items.length > 0 && <StatusBar items={items} statuses={statuses} />}
              </div>
            )}
          </section>
        );
      })}
      {canEdit && <AddGroup onAdd={(name, c) => run(() => createGroup(projectId, projectKey, name, c))} used={groups.map((g) => g.color)} />}
    </div>
  );
}

function GroupHeader({ group, color, count, open, onToggle, canEdit, projectKey, run }: {
  group: TaskGroup | null; color: string; count: number; open: boolean; onToggle: () => void;
  canEdit: boolean; projectKey: string; run: (fn: () => Promise<BoardResult | void>) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [menu, setMenu] = useState(false);
  const [name, setName] = useState(group?.name ?? "");
  // Group colors are dark; mixing with the text color keeps the name readable in light and dark mode.
  const ink = `color-mix(in srgb, ${color} 70%, var(--text))`;
  const save = () => {
    setEditing(false);
    if (group && name.trim() && name.trim() !== group.name) run(() => updateGroup(group.id, projectKey, { name: name.trim() }));
  };
  return (
    <div className="relative flex items-center gap-2">
      <button type="button" onClick={onToggle} aria-expanded={open} className="rounded p-0.5 hover:bg-bg-muted" style={{ color: ink }}
        aria-label={open ? "Collapse group" : "Expand group"}>
        {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
      </button>
      {editing && group ? (
        <input autoFocus value={name} onChange={(e) => setName(e.target.value)} onBlur={save}
          onKeyDown={(e) => { if (e.key === "Enter") save(); if (e.key === "Escape") { setName(group.name); setEditing(false); } }}
          className="h-7 rounded border border-line-strong bg-bg px-2 text-[15px] font-semibold" style={{ color: ink }} maxLength={80} />
      ) : (
        <h2 className="text-[15px] font-semibold" style={{ color: ink }}
          onDoubleClick={() => canEdit && group && setEditing(true)}>{group?.name ?? "No group"}</h2>
      )}
      <span className="text-xs text-ink-2">{count} {count === 1 ? "task" : "tasks"}</span>
      {canEdit && group && (
        <>
          <button type="button" onClick={() => setMenu((m) => !m)} className="rounded p-1 text-ink-2 hover:bg-bg-muted" aria-label="Group options" aria-expanded={menu}>
            <MoreHorizontal size={16} />
          </button>
          {menu && (
            <div className="absolute left-8 top-8 z-20 flex w-56 flex-col gap-2 rounded-lg border border-line bg-bg p-3 shadow-lg" onMouseLeave={() => setMenu(false)}>
              <button type="button" className="text-left text-sm hover:text-brand" onClick={() => { setMenu(false); setEditing(true); }}>Rename</button>
              <div className="flex flex-col gap-1.5">
                <span className="text-xs text-ink-2">Color</span>
                <div className="flex flex-wrap gap-1.5">
                  {GROUP_COLORS.map((c) => (
                    <button key={c} type="button" aria-label={`Color ${c}`} aria-pressed={c === group.color}
                      onClick={() => { setMenu(false); run(() => updateGroup(group.id, projectKey, { color: c })); }}
                      className={cn("h-6 w-6 rounded-full border-2", c === group.color ? "border-ink" : "border-transparent")} style={{ background: c }} />
                  ))}
                </div>
              </div>
              <button type="button" className="text-left text-sm text-danger"
                onClick={() => { setMenu(false); if (window.confirm(`Remove the group "${group.name}"? Its tasks stay on the board.`)) run(() => deleteGroup(group.id, projectKey)); }}>
                Remove group
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function Row({ t, statuses, people, groups, projectKey, canEdit, patch, run, columns, values, setCell }: {
  t: ProjectTask; statuses: Status[]; people: Person[]; groups: TaskGroup[]; projectKey: string; canEdit: boolean;
  patch: (id: string, p: Patch) => void; run: (fn: () => Promise<BoardResult | void>) => void;
  columns: BoardColumn[]; values: Record<string, CellValue>; setCell: (taskId: string, colId: string, v: CellValue) => void;
}) {
  const today = new Date().toISOString().slice(0, 10);
  const done = t.status?.category === "done" || t.status?.category === "canceled";
  const overdue = !!t.due_date && t.due_date < today && !done;
  const cell = "border-b border-l border-line";

  const setDate = (field: "start_date" | "due_date", value: string) => {
    patch(t.id, { [field]: value || null });
    run(() => setTaskCell(t.id, projectKey, { field, value }));
  };

  return (
    <tr className="group hover:bg-bg-subtle">
      <td className="sticky left-0 z-[1] min-w-[300px] max-w-[420px] border-b border-r border-line bg-bg px-3 py-2 group-hover:bg-bg-subtle">
        <Link href={`/projects/${projectKey}?view=table&task=${t.identifier}`} scroll={false} className="flex items-center gap-2">
          <span className={cn("truncate font-medium group-hover:text-brand", done && "text-ink-2 line-through")}>{t.title}</span>
          <span className="shrink-0 font-mono text-[11px] text-ink-2">{t.identifier}</span>
        </Link>
      </td>
      <td className={cn(cell, "px-2 text-center")}>
        <OwnerCell t={t} people={people} canEdit={canEdit} onToggle={(p, on) => {
          patch(t.id, { assignees: on ? [...t.assignees, p] : t.assignees.filter((a) => a.id !== p.id) });
          run(() => setAssignee(t.id, p.id, on, t.identifier, projectKey));
        }} />
      </td>
      <td className={cn(cell, "p-1")}>
        {canEdit ? (
          <select aria-label={`Status of ${t.identifier}`} value={t.status_id}
            onChange={(e) => {
              const s = statuses.find((x) => x.id === e.target.value)!;
              patch(t.id, { status_id: s.id, status: { name: s.name, category: s.category, color: s.color } });
              run(() => setTaskCell(t.id, projectKey, { field: "status_id", value: s.id }));
            }}
            className="h-8 w-full cursor-pointer appearance-none rounded text-center text-xs font-medium text-white"
            style={{ background: t.status?.color ?? "#6b716e" }}>
            {statuses.map((o) => <option key={o.id} value={o.id} className="bg-bg text-ink">{o.name}</option>)}
          </select>
        ) : (
          <span className="flex h-8 items-center justify-center rounded text-xs font-medium text-white" style={{ background: t.status?.color ?? "#6b716e" }}>{t.status?.name}</span>
        )}
      </td>
      <td className={cn(cell, "p-1")}>
        {canEdit ? (
          <select aria-label={`Priority of ${t.identifier}`} value={t.priority}
            onChange={(e) => { const v = Number(e.target.value); patch(t.id, { priority: v }); run(() => setTaskCell(t.id, projectKey, { field: "priority", value: v })); }}
            className={cn("h-8 w-full cursor-pointer appearance-none rounded bg-transparent text-center text-xs hover:bg-bg-muted", PRIORITY_STYLE[t.priority])}>
            {PRIORITY.map((p, i) => <option key={p} value={i}>{i === 0 ? "—" : p}</option>)}
          </select>
        ) : <span className={cn("block text-center text-xs", PRIORITY_STYLE[t.priority])}>{t.priority ? PRIORITY[t.priority] : "—"}</span>}
      </td>
      <td className={cn(cell, "p-1")}>
        <DateCell value={t.start_date ?? null} label={`Start of ${t.identifier}`} canEdit={canEdit} onChange={(v) => setDate("start_date", v)} />
      </td>
      <td className={cn(cell, "p-1")}>
        <DateCell value={t.due_date} label={`Due date of ${t.identifier}`} canEdit={canEdit} danger={overdue} onChange={(v) => setDate("due_date", v)} />
      </td>
      {columns.map((c) => (
        <td key={c.id} className={cn(cell, "p-1")}>
          <CustomCell col={c} value={values[c.id]} people={people} canEdit={canEdit} label={`${c.name} of ${t.identifier}`} onSave={(v) => setCell(t.id, c.id, v)} />
        </td>
      ))}
      {canEdit && groups.length > 1 && (
        <td className={cn(cell, "p-1 text-center")}>
          <select aria-label={`Move ${t.identifier} to group`} value={t.group_id ?? ""} title="Move to group"
            onChange={(e) => { patch(t.id, { group_id: e.target.value || null }); run(() => setTaskCell(t.id, projectKey, { field: "group_id", value: e.target.value })); }}
            className="h-8 w-8 cursor-pointer appearance-none rounded bg-transparent text-center text-ink-2 opacity-0 hover:bg-bg-muted group-hover:opacity-100 focus:opacity-100">
            <option value="" disabled>Move to…</option>
            {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
        </td>
      )}
      {canEdit && <td className={cell} />}
    </tr>
  );
}

function DateCell({ value, label, canEdit, danger, onChange }: { value: string | null; label: string; canEdit: boolean; danger?: boolean; onChange: (v: string) => void }) {
  const text = value ? new Date(`${value}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : "";
  if (!canEdit) return <span className={cn("block text-center text-xs", danger ? "font-medium text-danger" : "text-ink-body")}>{text || "—"}</span>;
  return (
    <label className={cn("relative flex h-8 cursor-pointer items-center justify-center rounded text-xs hover:bg-bg-muted", danger ? "font-medium text-danger" : value ? "text-ink-body" : "text-ink-2")}>
      <span aria-hidden="true" className="flex items-center gap-1">{text || <><Calendar size={13} className="opacity-0 transition group-hover:opacity-60" />—</>}</span>
      <input type="date" aria-label={label} value={value ?? ""} onChange={(e) => onChange(e.target.value)}
        onClick={(e) => { try { e.currentTarget.showPicker(); } catch {} }}
        className="absolute inset-0 cursor-pointer opacity-0" />
    </label>
  );
}

function OwnerCell({ t, people, canEdit, onToggle }: { t: ProjectTask; people: Person[]; canEdit: boolean; onToggle: (p: Person, on: boolean) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);
  const body = t.assignees.length ? <AvatarStack people={t.assignees} size={24} /> : <UserPlus size={16} className="text-ink-2" />;
  if (!canEdit) return <span className="inline-flex justify-center">{t.assignees.length ? body : "—"}</span>;
  return (
    <div ref={ref} className="relative inline-flex">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label={`Owners of ${t.identifier}`}
        className="inline-flex h-8 min-w-8 items-center justify-center rounded px-1 hover:bg-bg-muted">{body}</button>
      {open && (
        <div className="absolute left-1/2 top-9 z-20 flex max-h-64 w-56 -translate-x-1/2 flex-col overflow-y-auto rounded-lg border border-line bg-bg p-1.5 text-left shadow-lg">
          {people.map((p) => {
            const on = t.assignees.some((a) => a.id === p.id);
            return (
              <label key={p.id} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-bg-muted">
                <input type="checkbox" checked={on} onChange={(e) => onToggle(p, e.target.checked)} />
                <span className="truncate">{p.full_name ?? p.email}</span>
              </label>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** Share of tasks per status in this group (Monday's "battery"); labelled on hover and for screen readers. */
function StatusBar({ items, statuses }: { items: ProjectTask[]; statuses: Status[] }) {
  const parts = statuses.map((s) => ({ s, n: items.filter((t) => t.status_id === s.id).length })).filter((p) => p.n > 0);
  const label = parts.map((p) => `${p.s.name}: ${p.n}`).join(", ");
  return (
    <div className="flex items-center gap-3 px-3 py-2">
      <span className="text-xs text-ink-2">Status</span>
      <div className="flex h-2.5 flex-1 gap-0.5 overflow-hidden rounded-full" role="img" aria-label={label} title={label}>
        {parts.map((p) => <div key={p.s.id} style={{ width: `${(p.n / items.length) * 100}%`, background: p.s.color }} />)}
      </div>
      <span className="text-xs tabular-nums text-ink-2">{items.filter((t) => t.status?.category === "done").length}/{items.length} done</span>
    </div>
  );
}

function AddTask({ onAdd }: { onAdd: (title: string) => void }) {
  const [v, setV] = useState("");
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (v.trim()) { onAdd(v.trim()); setV(""); } }} className="flex items-center gap-2">
      <Plus size={14} className="text-ink-2" />
      <input value={v} onChange={(e) => setV(e.target.value)} placeholder="+ Add task" aria-label="New task name" maxLength={500}
        className="h-8 flex-1 rounded border border-transparent bg-transparent px-1 text-sm placeholder:text-ink-2 hover:border-line focus:border-line-strong focus:outline-none" />
    </form>
  );
}

function AddGroup({ onAdd, used }: { onAdd: (name: string, color: string) => void; used: string[] }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const color = GROUP_COLORS.find((c) => !used.includes(c)) ?? GROUP_COLORS[used.length % GROUP_COLORS.length];
  if (!open) {
    return <div><button type="button" onClick={() => setOpen(true)} className="inline-flex h-9 items-center gap-2 rounded-md border border-dashed border-line-strong px-3 text-sm text-ink-2 hover:border-brand hover:text-brand"><Plus size={15} />Add group</button></div>;
  }
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (name.trim()) { onAdd(name.trim(), color); setName(""); setOpen(false); } }} className="flex items-center gap-2">
      <span className="h-4 w-4 rounded-full" style={{ background: color }} aria-hidden="true" />
      <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Group name, e.g. Statics" maxLength={80}
        className="h-9 w-64 rounded-md border border-line-strong bg-bg px-3 text-sm" />
      <button type="submit" className="h-9 rounded-md bg-brand px-3 text-sm font-medium text-on-brand">Add</button>
      <button type="button" onClick={() => setOpen(false)} className="h-9 px-2 text-sm text-ink-2">Cancel</button>
    </form>
  );
}
