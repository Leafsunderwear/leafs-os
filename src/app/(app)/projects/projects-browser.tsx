"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Building2, Folder, FolderOpen, FolderPlus, LayoutGrid, MoreHorizontal } from "lucide-react";
import { createFolder, deleteFolder, moveBoard, renameFolder } from "./actions";
import { GROUP_COLORS } from "./[key]/table-view";
import { cn } from "@/components/ui/primitives";
import type { ProjectFolder } from "@/lib/types";

export interface BoardCard {
  id: string; key: string; name: string; description: string | null; color: string; folder: string | null;
  department: string | null; visibility: string; open: number; done: number;
}

const VISIBILITY: Record<string, string> = { company: "Whole company", department: "Department", members: "Members only" };
const ALL = "__all";

/**
 * Projects: a folder list on the left (all boards, your folders, then boards filed under their department)
 * and the boards on the right. Drag a board onto a folder to move it; create, rename and remove folders in place.
 */
export function ProjectsBrowser({ boards, folders, canCreate, initial }: { boards: BoardCard[]; folders: ProjectFolder[]; canCreate: boolean; initial: string | null }) {
  const router = useRouter();
  const [selected, setSelected] = useState(initial ?? ALL);
  const [moved, setMoved] = useState<Record<string, string | null>>({});
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState("");
  const [, start] = useTransition();
  useEffect(() => setMoved({}), [boards]);

  const list = boards.map((b) => (b.id in moved ? { ...b, folder: moved[b.id] } : b));
  const placeOf = (b: BoardCard) => b.folder ?? `dept:${b.department ?? "Company"}`;
  const deptPlaces = [...new Set(list.filter((b) => !b.folder).map((b) => b.department ?? "Company"))].sort();
  const folderNames = [...new Set([...folders.map((f) => f.name), ...list.map((b) => b.folder).filter((f): f is string => !!f)])];
  const shown = selected === ALL ? list : list.filter((b) => placeOf(b) === selected);
  const select = (id: string) => {
    setSelected(id);
    const q = id === ALL ? "" : `?folder=${encodeURIComponent(id)}`;
    router.replace(`/projects${q}`, { scroll: false });
  };
  const run = (fn: () => Promise<{ ok: boolean; message?: string }>) => start(async () => { const r = await fn(); setError(r.ok ? "" : r.message ?? "Not saved."); });

  const drop = (target: string | null) => ({
    onDragOver: (e: React.DragEvent) => { if (dragging) { e.preventDefault(); setOver(target ?? "__none"); } },
    onDragLeave: () => setOver(null),
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      const id = e.dataTransfer.getData("text/plain") || dragging;
      setOver(null); setDragging(null);
      const b = list.find((x) => x.id === id);
      if (!b || b.folder === target) return;
      setMoved((m) => ({ ...m, [b.id]: target }));
      run(async () => {
        const r = await moveBoard(b.id, target);
        if (!r.ok) setMoved((m) => ({ ...m, [b.id]: b.folder }));
        return r;
      });
    },
  });

  const item = (id: string, label: string, count: number, icon: React.ReactNode, extra?: React.ReactNode, dropTarget?: string | null) => (
    <li key={id} className="group relative">
      <button type="button" onClick={() => select(id)} aria-current={selected === id ? "page" : undefined}
        {...(dropTarget !== undefined ? drop(dropTarget) : {})}
        className={cn("flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-sm transition-colors",
          selected === id ? "bg-bg-muted font-medium text-ink" : "text-ink-body hover:bg-bg-subtle",
          dropTarget !== undefined && over === (dropTarget ?? "__none") && "bg-brand-tint ring-2 ring-inset ring-brand")}>
        {icon}<span className="min-w-0 flex-1 truncate">{label}</span><span className="text-xs tabular-nums text-ink-2">{count}</span>
      </button>
      {extra}
    </li>
  );

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[240px_minmax(0,1fr)]">
      <aside className="flex flex-col gap-4 lg:sticky lg:top-24 lg:self-start">
        <ul className="flex flex-col gap-0.5">
          {item(ALL, "All boards", list.length, <LayoutGrid size={15} className="text-ink-2" />)}
        </ul>
        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between px-2.5">
            <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-2">Folders</span>
            {canCreate && <button type="button" onClick={() => setAdding(true)} className="rounded p-1 text-ink-2 hover:bg-bg-muted hover:text-ink" aria-label="New folder" title="New folder"><FolderPlus size={15} /></button>}
          </div>
          <ul className="flex flex-col gap-0.5">
            {adding && <NewFolder onDone={(name, color) => { setAdding(false); if (name) run(() => createFolder(name, color)); }} used={folders.map((f) => f.color)} />}
            {folderNames.length === 0 && !adding && <li className="px-2.5 py-1 text-xs text-ink-2">No folders yet.{canCreate ? " Make one with the + above." : ""}</li>}
            {folderNames.map((name) => {
              const f = folders.find((x) => x.name === name);
              return item(name, name, list.filter((b) => b.folder === name).length,
                selected === name ? <FolderOpen size={15} style={{ color: f?.color ?? "#5b6470" }} /> : <Folder size={15} style={{ color: f?.color ?? "#5b6470" }} />,
                canCreate && f ? <FolderMenu folder={f} onRename={(n) => run(() => renameFolder(f.id, f.name, n))} onDelete={() => { if (window.confirm(`Remove the folder "${f.name}"? Its boards stay and go back under their department.`)) { if (selected === f.name) select(ALL); run(() => deleteFolder(f.id, f.name)); } }} /> : undefined,
                name);
            })}
          </ul>
        </div>
        {deptPlaces.length > 0 && (
          <div className="flex flex-col gap-1">
            <span className="px-2.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-2">By department</span>
            <ul className="flex flex-col gap-0.5">
              {deptPlaces.map((d) => item(`dept:${d}`, d, list.filter((b) => !b.folder && (b.department ?? "Company") === d).length, <Building2 size={15} className="text-ink-2" />, undefined, null))}
            </ul>
          </div>
        )}
        {canCreate && <p className="px-2.5 text-xs text-ink-2">Drag a board onto a folder to move it there, or onto a department to take it out of its folder.</p>}
      </aside>

      <div className="flex min-w-0 flex-col gap-3">
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <h2 className="text-[15px] font-semibold">
          {selected === ALL ? "All boards" : selected.startsWith("dept:") ? selected.slice(5) : selected} <span className="text-xs font-normal text-ink-2">{shown.length}</span>
        </h2>
        {shown.length === 0 ? (
          <p className="rounded-xl border border-dashed border-line-strong px-4 py-10 text-center text-sm text-ink-2">
            {selected === ALL ? "No boards yet." : "This folder is empty. Drag a board here, or create a new board in this folder."}
          </p>
        ) : (
          <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {shown.map((p) => {
              const total = p.open + p.done;
              const pct = total ? Math.round((p.done / total) * 100) : 0;
              return (
                <li key={p.id}>
                  <Link href={`/projects/${p.key}`} draggable={canCreate}
                    onDragStart={(e) => { e.dataTransfer.setData("text/plain", p.id); setDragging(p.id); }} onDragEnd={() => { setDragging(null); setOver(null); }}
                    className={cn("group relative flex h-full flex-col gap-3 overflow-hidden rounded-xl border border-line p-4 pl-5 transition hover:border-line-strong hover:shadow-[0_6px_18px_-10px_rgba(0,0,0,0.25)]", dragging === p.id && "opacity-40")}>
                    <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1" style={{ background: p.color }} />
                    <div className="flex items-start gap-3">
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="truncate font-medium group-hover:text-brand">{p.name}</span>
                        {p.description && <span className="line-clamp-2 text-xs text-ink-2">{p.description}</span>}
                      </span>
                      <span className="rounded border border-line-strong px-1.5 py-0.5 font-mono text-[11px] text-ink-2">{p.key}</span>
                    </div>
                    <div className="mt-auto flex items-center gap-3">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-bg-muted" role="img" aria-label={`${pct}% done`}>
                        <div className="h-full" style={{ width: `${pct}%`, background: p.color }} />
                      </div>
                      <span className="text-xs tabular-nums text-ink-2">{p.open} open · {p.done} done</span>
                    </div>
                    <span className="flex items-center gap-1.5 text-xs text-ink-2">{p.folder && <><Folder size={12} />{p.folder} · </>}{p.department ?? "No department"} · {VISIBILITY[p.visibility]}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

function NewFolder({ onDone, used }: { onDone: (name: string, color: string) => void; used: string[] }) {
  const [name, setName] = useState("");
  const [color, setColor] = useState(GROUP_COLORS.find((c) => !used.includes(c)) ?? GROUP_COLORS[1]);
  return (
    <li className="flex flex-col gap-2 rounded-lg border border-line-strong bg-bg p-2">
      <input autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="Folder name" aria-label="Folder name"
        onKeyDown={(e) => { if (e.key === "Enter") onDone(name.trim(), color); if (e.key === "Escape") onDone("", color); }}
        className="h-8 rounded border border-line bg-bg px-2 text-sm" />
      <div className="flex flex-wrap gap-1.5">
        {GROUP_COLORS.map((c) => <button key={c} type="button" aria-label={`Color ${c}`} aria-pressed={c === color} onClick={() => setColor(c)} className={cn("h-5 w-5 rounded-full border-2", c === color ? "border-ink" : "border-transparent")} style={{ background: c }} />)}
      </div>
      <div className="flex justify-end gap-1">
        <button type="button" onClick={() => onDone("", color)} className="h-7 px-2 text-xs text-ink-2">Cancel</button>
        <button type="button" disabled={!name.trim()} onClick={() => onDone(name.trim(), color)} className="h-7 rounded bg-brand px-2.5 text-xs font-medium text-on-brand disabled:opacity-50">Create</button>
      </div>
    </li>
  );
}

function FolderMenu({ folder, onRename, onDelete }: { folder: ProjectFolder; onRename: (n: string) => void; onDelete: () => void }) {
  const [open, setOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(folder.name);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) { setOpen(false); setRenaming(false); } };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);
  return (
    <div ref={ref} className="absolute right-8 top-1">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-label={`Options for ${folder.name}`} className="rounded p-0.5 text-ink-2 opacity-0 hover:bg-bg-muted group-hover:opacity-100 focus:opacity-100"><MoreHorizontal size={14} /></button>
      {open && (
        <div className="absolute left-0 top-6 z-30 flex w-52 flex-col gap-1 rounded-lg border border-line bg-bg p-2 shadow-lg">
          {renaming ? (
            <input autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={60} aria-label="New folder name"
              onKeyDown={(e) => { if (e.key === "Enter" && name.trim()) { setOpen(false); setRenaming(false); onRename(name.trim()); } }}
              className="h-8 rounded border border-line-strong bg-bg px-2 text-sm" />
          ) : (
            <button type="button" onClick={() => setRenaming(true)} className="rounded px-2 py-1.5 text-left text-sm hover:bg-bg-muted">Rename</button>
          )}
          <button type="button" onClick={() => { setOpen(false); onDelete(); }} className="rounded px-2 py-1.5 text-left text-sm text-danger hover:bg-bg-muted">Remove folder</button>
        </div>
      )}
    </div>
  );
}
