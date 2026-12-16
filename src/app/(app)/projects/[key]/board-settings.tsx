"use client";

import { useState, useTransition } from "react";
import { ArrowDown, ArrowUp, Settings2, Trash2, X } from "lucide-react";
import { deleteColumn, deleteGroup, updateBoard, updateColumn, updateGroup } from "../actions";
import { AddColumnButton, COLUMN_TYPES } from "./custom-columns";
import { GROUP_COLORS } from "./table-view";
import { buttonClass, cn, inputClass } from "@/components/ui/primitives";
import type { BoardColumn, Project, ProjectFolder, TaskGroup } from "@/lib/types";

type Tab = "general" | "columns" | "groups";

/**
 * Everything about a board in one place (feedback 16 Dec: settings must be easier):
 * General (name, folder, color), Columns (add, rename, reorder, remove) and Groups.
 */
export function BoardSettings({ project, folders, columns, groups }: { project: Project; folders: ProjectFolder[]; columns: BoardColumn[]; groups: TaskGroup[] }) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<Tab>("general");
  const [name, setName] = useState(project.name);
  const [description, setDescription] = useState(project.description ?? "");
  const [folder, setFolder] = useState(project.folder ?? "");
  const [color, setColor] = useState(project.color ?? "#005c28");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<{ ok: boolean; message?: string } | void>) => start(async () => {
    const r = await fn();
    setError(r && !r.ok ? r.message ?? "Not saved." : "");
  });

  if (!open) return <button type="button" onClick={() => setOpen(true)} className={buttonClass.secondary}><Settings2 size={15} />Settings</button>;
  const save = () => start(async () => {
    const r = await updateBoard(project.id, project.key, { name, description: description || null, folder: folder || null, color });
    if (r.ok) setOpen(false); else setError(r.message ?? "Not saved.");
  });
  const folderNames = [...new Set([...folders.map((f) => f.name), ...(project.folder ? [project.folder] : [])])];
  const swap = <T extends { id: string; position: number }>(list: T[], i: number, dir: -1 | 1, fn: (id: string, pos: number) => Promise<unknown>) => {
    const a = list[i], b = list[i + dir];
    if (!a || !b) return;
    run(async () => { await fn(a.id, b.position); await fn(b.id, a.position); });
  };

  return (
    <div role="dialog" aria-modal="true" aria-label="Board settings" className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setOpen(false)}>
      <div className="flex max-h-[90dvh] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-line bg-bg shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-line px-5 py-3">
          <h2 className="flex items-center gap-2 text-[15px] font-semibold"><span className="h-3 w-3 rounded" style={{ background: color }} />{project.name} · settings</h2>
          <button type="button" onClick={() => setOpen(false)} className={buttonClass.ghost} aria-label="Close"><X size={16} /></button>
        </div>
        <nav className="flex gap-1 border-b border-line px-4" aria-label="Settings sections">
          {([["general", "General"], ["columns", `Columns · ${columns.length}`], ["groups", `Groups · ${groups.length}`]] as [Tab, string][]).map(([id, label]) => (
            <button key={id} type="button" onClick={() => setTab(id)} aria-current={tab === id ? "page" : undefined}
              className={cn("-mb-px border-b-2 px-3 py-2 text-sm", tab === id ? "border-brand font-medium text-ink" : "border-transparent text-ink-2 hover:text-ink")}>{label}</button>
          ))}
        </nav>

        <div className="flex flex-col gap-4 overflow-y-auto px-5 py-4">
          {tab === "general" && (
            <>
              <label className="flex flex-col gap-1.5 text-sm"><span className="font-medium">Name</span>
                <input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} className={inputClass} /></label>
              <label className="flex flex-col gap-1.5 text-sm"><span className="font-medium">Description</span>
                <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} maxLength={2000} className={cn(inputClass, "h-auto py-2")} /></label>
              <label className="flex flex-col gap-1.5 text-sm"><span className="font-medium">Folder</span>
                <select value={folder} onChange={(e) => setFolder(e.target.value)} className={inputClass}>
                  <option value="">No folder (filed under its department)</option>
                  {folderNames.map((f) => <option key={f} value={f}>{f}</option>)}
                </select>
                <span className="text-xs text-ink-2">New folders are made on the Projects page with &ldquo;+ New folder&rdquo;.</span>
              </label>
              <div className="flex flex-col gap-1.5 text-sm"><span className="font-medium">Color</span>
                <div className="flex flex-wrap gap-2">
                  {GROUP_COLORS.map((c) => (
                    <button key={c} type="button" aria-label={`Color ${c}`} aria-pressed={c === color} onClick={() => setColor(c)}
                      className={cn("h-7 w-7 rounded-full border-2", c === color ? "border-ink" : "border-transparent")} style={{ background: c }} />
                  ))}
                </div>
              </div>
            </>
          )}

          {tab === "columns" && (
            <>
              <p className="text-sm text-ink-2">Owner, Status, Priority, Start and Due are always there. Add your own columns for anything else: a budget, a label, a reviewer, a link.</p>
              <ul className="flex flex-col divide-y divide-line rounded-lg border border-line">
                {columns.length === 0 && <li className="px-3 py-4 text-center text-sm text-ink-2">No custom columns yet.</li>}
                {columns.map((c, i) => {
                  const t = COLUMN_TYPES.find((x) => x.id === c.type)!;
                  return (
                    <li key={c.id} className="flex items-center gap-2 px-3 py-2">
                      <t.icon size={15} className="shrink-0 text-ink-2" />
                      <input defaultValue={c.name} maxLength={60} aria-label={`Name of column ${c.name}`}
                        onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== c.name) run(() => updateColumn(c.id, project.key, { name: v })); }}
                        className="h-8 min-w-0 flex-1 rounded border border-transparent bg-transparent px-2 text-sm hover:border-line focus:border-line-strong" />
                      <span className="text-xs text-ink-2">{t.label}</span>
                      <button type="button" aria-label="Move up" disabled={i === 0} onClick={() => swap(columns, i, -1, (id, pos) => updateColumn(id, project.key, { position: pos }))} className="rounded p-1 text-ink-2 hover:bg-bg-muted disabled:opacity-30"><ArrowUp size={14} /></button>
                      <button type="button" aria-label="Move down" disabled={i === columns.length - 1} onClick={() => swap(columns, i, 1, (id, pos) => updateColumn(id, project.key, { position: pos }))} className="rounded p-1 text-ink-2 hover:bg-bg-muted disabled:opacity-30"><ArrowDown size={14} /></button>
                      <button type="button" aria-label={`Remove ${c.name}`} onClick={() => { if (window.confirm(`Remove the column "${c.name}" and everything filled in it?`)) run(() => deleteColumn(c.id, project.key)); }} className="rounded p-1 text-danger hover:bg-bg-muted"><Trash2 size={14} /></button>
                    </li>
                  );
                })}
              </ul>
              <AddColumnButton projectId={project.id} projectKey={project.key} run={run} inline />
            </>
          )}

          {tab === "groups" && (
            <>
              <p className="text-sm text-ink-2">Groups are the colored sections of the table, e.g. &ldquo;This week&rdquo; and &ldquo;Next up&rdquo;. Add new groups at the bottom of the table.</p>
              <ul className="flex flex-col divide-y divide-line rounded-lg border border-line">
                {groups.length === 0 && <li className="px-3 py-4 text-center text-sm text-ink-2">No groups yet.</li>}
                {groups.map((g, i) => (
                  <li key={g.id} className="flex items-center gap-2 px-3 py-2">
                    <span className="h-3.5 w-3.5 shrink-0 rounded" style={{ background: g.color }} />
                    <input defaultValue={g.name} maxLength={80} aria-label={`Name of group ${g.name}`}
                      onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== g.name) run(() => updateGroup(g.id, project.key, { name: v })); }}
                      className="h-8 min-w-0 flex-1 rounded border border-transparent bg-transparent px-2 text-sm hover:border-line focus:border-line-strong" />
                    <button type="button" aria-label="Move up" disabled={i === 0} onClick={() => swap(groups, i, -1, (id, pos) => updateGroup(id, project.key, { position: pos }))} className="rounded p-1 text-ink-2 hover:bg-bg-muted disabled:opacity-30"><ArrowUp size={14} /></button>
                    <button type="button" aria-label="Move down" disabled={i === groups.length - 1} onClick={() => swap(groups, i, 1, (id, pos) => updateGroup(id, project.key, { position: pos }))} className="rounded p-1 text-ink-2 hover:bg-bg-muted disabled:opacity-30"><ArrowDown size={14} /></button>
                    <button type="button" aria-label={`Remove ${g.name}`} onClick={() => { if (window.confirm(`Remove the group "${g.name}"? Its tasks stay on the board.`)) run(() => deleteGroup(g.id, project.key)); }} className="rounded p-1 text-danger hover:bg-bg-muted"><Trash2 size={14} /></button>
                  </li>
                ))}
              </ul>
            </>
          )}
          {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        </div>

        {tab === "general" && (
          <div className="flex justify-end gap-2 border-t border-line px-5 py-3">
            <button type="button" onClick={() => setOpen(false)} className={buttonClass.ghost}>Cancel</button>
            <button type="button" disabled={pending} onClick={save} className={buttonClass.primary}>Save</button>
          </div>
        )}
      </div>
    </div>
  );
}
