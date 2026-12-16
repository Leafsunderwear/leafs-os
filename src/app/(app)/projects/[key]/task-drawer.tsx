"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import {
  ArrowDownLeft, ArrowUpRight, Calendar, CheckCircle2, Clapperboard, FileText, Flag, FolderKanban, Link2,
  Loader2, Paperclip, Plus, Search, Tag, Target, Trash2, Upload, User, X, type LucideIcon,
} from "lucide-react";
import {
  addComment, addTaskFile, addTaskLink, addTaskUrl, archiveTask, removeTaskAttachment, removeTaskLink, searchLinkTargets,
  setAssignee, setColumnValue, setStatus, updateTask, type FormState, type LinkTarget,
} from "../actions";
import { COLUMN_TYPES, CustomCell } from "./custom-columns";
import { Markdown } from "@/components/markdown";
import { PRIORITY, personName } from "@/components/people";
import { Avatar, cn, inputClass, relativeTime } from "@/components/ui/primitives";
import { createClient } from "@/lib/supabase/client";
import type { TaskPanel, LinkType } from "@/lib/task-panel";
import type { BoardColumn, CellValue, Person, Status, TaskGroup } from "@/lib/types";

const MAX_BYTES = 50 * 1024 * 1024;
const TYPE_ICON: Record<LinkType, LucideIcon> = { task: CheckCircle2, creative: Clapperboard, goal: Target, wiki_page: FileText, project: FolderKanban };
const TYPE_LABEL: Record<LinkType, string> = { task: "Task", creative: "Creative", goal: "Goal", wiki_page: "Wiki", project: "Board" };
const size = (b: number | null) => (b == null ? "" : b > 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1e3))} KB`);

/**
 * The task panel on a board (feedback 16 Dec): opens next to the table when you click a task, with every
 * field, the board's own columns, files, web links, links to other work, and the discussion.
 * Separate from "My tasks" in the menu, which stays a personal overview.
 */
export function TaskDrawer({ panel, projectKey, closeHref, statuses, people, groups, columns, values, canEdit, me }: {
  panel: TaskPanel; projectKey: string; closeHref: string; statuses: Status[]; people: Person[]; groups: TaskGroup[];
  columns: BoardColumn[]; values: Record<string, CellValue>; canEdit: boolean; me: string;
}) {
  const router = useRouter();
  const t = panel.task;
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [title, setTitle] = useState(t.title);
  const [desc, setDesc] = useState(t.description ?? "");
  const [editingDesc, setEditingDesc] = useState(false);
  const [cells, setCells] = useState(values);
  useEffect(() => { setTitle(t.title); setDesc(t.description ?? ""); setCells(values); }, [t, values]);

  const close = () => router.push(closeHref, { scroll: false });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !(e.target as HTMLElement)?.closest("input,textarea,select")) close(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const run = (fn: () => Promise<{ ok: boolean; message?: string } | void>) => start(async () => {
    const r = await fn();
    setError(r && !r.ok ? r.message || "Not saved." : "");
    router.refresh();
  });
  const save = (fields: Parameters<typeof updateTask>[3]) => run(() => updateTask(t.id, t.identifier, projectKey, fields));
  const assigned = new Set(t.assignees.map((a) => a.id));
  const status = statuses.find((s) => s.id === t.status_id);

  const timeline = [
    ...panel.comments.map((c) => ({ kind: "comment" as const, at: c.created_at, c })),
    ...panel.activity.map((a) => ({ kind: "event" as const, at: a.at, a })),
  ].sort((x, y) => x.at.localeCompare(y.at));

  return (
    <div className="fixed inset-0 z-40 flex justify-end" role="dialog" aria-modal="true" aria-label={`${t.identifier} ${t.title}`}>
      <button type="button" aria-label="Close" onClick={close} className="absolute inset-0 cursor-default bg-black/25" />
      <aside className="relative flex h-full w-full max-w-[760px] flex-col overflow-hidden border-l border-line bg-bg shadow-2xl">
        <header className="flex items-center gap-3 border-b border-line px-6 py-3">
          <span className="rounded border border-line-strong px-1.5 py-0.5 font-mono text-[11px] text-ink-2">{t.identifier}</span>
          {status && <span className="rounded px-2 py-0.5 text-xs font-medium text-white" style={{ background: status.color }}>{status.name}</span>}
          {pending && <Loader2 size={14} className="animate-spin text-ink-2" aria-label="Saving" />}
          <span className="ml-auto flex items-center gap-1">
            <Link href={`/tasks/${t.identifier}`} className="rounded-md px-2 py-1 text-xs text-ink-2 hover:bg-bg-muted hover:text-ink">Full page</Link>
            <button type="button" onClick={close} aria-label="Close panel" className="rounded-md p-1.5 text-ink-2 hover:bg-bg-muted hover:text-ink"><X size={18} /></button>
          </span>
        </header>

        <div className="flex-1 overflow-y-auto">
          <div className="flex flex-col gap-6 px-6 py-5">
            {canEdit ? (
              <textarea aria-label="Title" rows={1} value={title} onChange={(e) => setTitle(e.target.value.replace(/\n/g, " "))}
                onBlur={() => title.trim() && title !== t.title && save({ title })}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); (e.target as HTMLTextAreaElement).blur(); } }}
                className="-mx-2 resize-none rounded-md border border-transparent px-2 py-1 text-[22px] font-semibold leading-tight tracking-[-0.02em] [field-sizing:content] hover:border-line focus:border-brand focus:outline-none" />
            ) : <h2 className="text-[22px] font-semibold tracking-[-0.02em]">{t.title}</h2>}
            {error && <p role="alert" className="-mt-3 text-sm text-danger">{error}</p>}

            {/* Fields */}
            <dl className="grid grid-cols-[130px_minmax(0,1fr)] items-center gap-x-4 gap-y-1.5 text-sm">
              <Field icon={CheckCircle2} label="Status">
                <select disabled={!canEdit} value={t.status_id} aria-label="Status" onChange={(e) => { const v = e.target.value; run(() => setStatus(t.id, v, projectKey, t.identifier)); }}
                  className="h-8 cursor-pointer rounded-md px-2.5 text-xs font-medium text-white disabled:cursor-default" style={{ background: status?.color ?? "#6b716e" }}>
                  {statuses.map((s) => <option key={s.id} value={s.id} className="bg-bg text-ink">{s.name}</option>)}
                </select>
              </Field>
              <Field icon={User} label="Owners">
                <OwnerPicker people={people} assigned={assigned} canEdit={canEdit} me={me}
                  onToggle={(p, on) => run(() => setAssignee(t.id, p.id, on, t.identifier, projectKey))} />
              </Field>
              <Field icon={Flag} label="Priority">
                <select disabled={!canEdit} value={t.priority} aria-label="Priority" onChange={(e) => save({ priority: Number(e.target.value) })}
                  className="h-8 rounded-md border border-transparent bg-transparent px-1.5 text-sm hover:border-line disabled:hover:border-transparent">
                  {PRIORITY.map((p, i) => <option key={p} value={i}>{i === 0 ? "No priority" : p}</option>)}
                </select>
              </Field>
              <Field icon={Calendar} label="Dates">
                <span className="flex flex-wrap items-center gap-2">
                  <DateInput label="Start date" value={t.start_date ?? null} canEdit={canEdit} onChange={(v) => save({ start_date: v })} />
                  <span className="text-ink-2">→</span>
                  <DateInput label="Due date" value={t.due_date} canEdit={canEdit} onChange={(v) => save({ due_date: v })} />
                </span>
              </Field>
              {groups.length > 0 && (
                <Field icon={Tag} label="Group">
                  <select disabled={!canEdit} value={t.group_id ?? ""} aria-label="Group" onChange={(e) => save({ group_id: e.target.value })}
                    className="h-8 rounded-md border border-transparent bg-transparent px-1.5 text-sm hover:border-line disabled:hover:border-transparent">
                    <option value="">No group</option>
                    {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
                  </select>
                </Field>
              )}
              {columns.map((c) => (
                <Field key={c.id} icon={COLUMN_TYPES.find((x) => x.id === c.type)?.icon ?? Tag} label={c.name}>
                  <div className="max-w-[320px]">
                    <CustomCell col={c} value={cells[c.id]} people={people} canEdit={canEdit} label={c.name} align="start"
                      onSave={(v) => { setCells((x) => ({ ...x, [c.id]: v })); run(() => setColumnValue(t.id, c.id, projectKey, v)); }} />
                  </div>
                </Field>
              ))}
            </dl>

            {/* Description */}
            <section className="flex flex-col gap-2">
              <h3 className="text-[13px] font-semibold">Description</h3>
              {editingDesc ? (
                <div className="flex flex-col gap-2">
                  <textarea aria-label="Description" autoFocus rows={8} value={desc} onChange={(e) => setDesc(e.target.value)} className={cn(inputClass, "h-auto py-2 leading-relaxed")} />
                  <div className="flex gap-2">
                    <button type="button" onClick={() => { save({ description: desc }); setEditingDesc(false); }} className="h-8 rounded-md bg-brand px-3 text-sm font-medium text-on-brand">Save</button>
                    <button type="button" onClick={() => { setDesc(t.description ?? ""); setEditingDesc(false); }} className="h-8 px-2 text-sm text-ink-2">Cancel</button>
                  </div>
                  <span className="text-xs text-ink-2">Markdown works: **bold**, lists with -, [links](https://…), checklists with - [ ].</span>
                </div>
              ) : (
                <button type="button" disabled={!canEdit} onClick={() => setEditingDesc(true)} className="-mx-2 rounded-lg px-2 py-1.5 text-left enabled:hover:bg-bg-subtle">
                  {desc ? <Markdown className="text-sm">{desc}</Markdown> : <span className="text-sm text-ink-2">{canEdit ? "Add a description, a brief or a checklist…" : "No description."}</span>}
                </button>
              )}
            </section>

            <Files panel={panel} projectKey={projectKey} canEdit={canEdit} run={run} />
            <Links panel={panel} projectKey={projectKey} canEdit={canEdit} run={run} />

            {/* Discussion */}
            <section className="flex flex-col gap-3 border-t border-line pt-5">
              <h3 className="text-[13px] font-semibold">Comments & activity</h3>
              <ol className="flex flex-col gap-3">
                {timeline.length === 0 && <li className="text-sm text-ink-2">Nothing yet.</li>}
                {timeline.map((item) => item.kind === "comment" ? (
                  <li key={`c-${item.c.id}`} className="flex gap-3">
                    <Avatar name={item.c.author ? personName(item.c.author) : "?"} src={item.c.author?.avatar_url} size={26} />
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5 rounded-lg bg-bg-subtle px-3 py-2">
                      <span className="text-xs"><span className="font-semibold text-ink">{item.c.author ? personName(item.c.author) : "Someone"}</span> <span className="text-ink-2">{relativeTime(item.c.created_at)}</span></span>
                      <p className="whitespace-pre-wrap text-sm leading-relaxed text-ink-body">{item.c.body}</p>
                    </div>
                  </li>
                ) : (
                  <li key={`a-${item.a.id}`} className="flex items-center gap-3 pl-2 text-xs text-ink-2">
                    <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-line-strong" />
                    <span><span className="font-medium text-ink-body">{item.a.actor}</span> {item.a.text} · {relativeTime(item.a.at)}</span>
                  </li>
                ))}
              </ol>
              <CommentBox taskId={t.id} identifier={t.identifier} projectKey={projectKey} />
            </section>

            {canEdit && (
              <button type="button" className="self-start text-sm text-ink-2 hover:text-danger"
                onClick={() => { if (window.confirm(`Archive ${t.identifier}? It disappears from the board but stays in the history.`)) start(async () => { await archiveTask(t.id, t.identifier, projectKey); }); }}>
                Archive task
              </button>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}

function Field({ icon: Icon, label, children }: { icon: LucideIcon; label: string; children: React.ReactNode }) {
  return (
    <>
      <dt className="flex items-center gap-2 text-ink-2"><Icon size={14} aria-hidden="true" /><span className="truncate">{label}</span></dt>
      <dd className="min-w-0">{children}</dd>
    </>
  );
}

function DateInput({ label, value, canEdit, onChange }: { label: string; value: string | null; canEdit: boolean; onChange: (v: string) => void }) {
  const text = value ? new Date(`${value}T12:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" }) : label === "Start date" ? "Set start" : "Set due date";
  if (!canEdit) return <span className={value ? "" : "text-ink-2"}>{value ? text : "—"}</span>;
  return (
    <span className="relative inline-flex items-center gap-1">
      <label className={cn("relative inline-flex h-8 cursor-pointer items-center rounded-md border border-line px-2.5 text-sm hover:border-line-strong", !value && "border-dashed text-ink-2")}>
        <span aria-hidden="true">{text}</span>
        <input type="date" aria-label={label} value={value ?? ""} onChange={(e) => onChange(e.target.value)}
          onClick={(e) => { try { e.currentTarget.showPicker(); } catch {} }} className="absolute inset-0 cursor-pointer opacity-0" />
      </label>
      {value && <button type="button" aria-label={`Clear ${label.toLowerCase()}`} onClick={() => onChange("")} className="rounded p-0.5 text-ink-2 hover:text-ink"><X size={12} /></button>}
    </span>
  );
}

function OwnerPicker({ people, assigned, canEdit, me, onToggle }: { people: Person[]; assigned: Set<string>; canEdit: boolean; me: string; onToggle: (p: Person, on: boolean) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const c = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", c);
    return () => document.removeEventListener("mousedown", c);
  }, [open]);
  const list = people.filter((p) => assigned.has(p.id));
  return (
    <div ref={ref} className="relative">
      <button type="button" disabled={!canEdit} onClick={() => setOpen((o) => !o)} className="flex min-h-8 flex-wrap items-center gap-1.5 rounded-md px-1.5 py-1 text-left enabled:hover:bg-bg-subtle">
        {list.length === 0 ? <span className="text-ink-2">{canEdit ? "Assign someone" : "Nobody"}</span> : list.map((p) => (
          <span key={p.id} className="flex items-center gap-1.5 rounded-full bg-bg-muted py-0.5 pl-0.5 pr-2 text-xs"><Avatar name={personName(p)} src={p.avatar_url} size={20} />{personName(p)}</span>
        ))}
      </button>
      {open && (
        <div className="absolute left-0 top-9 z-20 flex max-h-72 w-60 flex-col overflow-y-auto rounded-lg border border-line bg-bg p-1.5 shadow-lg">
          {[...people].sort((a, b) => (a.id === me ? -1 : b.id === me ? 1 : 0)).map((p) => (
            <label key={p.id} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-bg-muted">
              <input type="checkbox" checked={assigned.has(p.id)} onChange={(e) => onToggle(p, e.target.checked)} className="h-3.5 w-3.5 accent-brand" />
              <Avatar name={personName(p)} src={p.avatar_url} size={20} /><span className="truncate">{personName(p)}{p.id === me ? " (you)" : ""}</span>
            </label>
          ))}
        </div>
      )}
    </div>
  );
}

function Files({ panel, projectKey, canEdit, run }: { panel: TaskPanel; projectKey: string; canEdit: boolean; run: (fn: () => Promise<{ ok: boolean; message?: string } | void>) => void }) {
  const t = panel.task;
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const [addingUrl, setAddingUrl] = useState(false);
  const [url, setUrl] = useState("");
  const [name, setName] = useState("");
  const [drag, setDrag] = useState(false);

  const upload = async (files: FileList | File[]) => {
    setMsg("");
    for (const f of Array.from(files)) {
      if (f.size > MAX_BYTES) { setMsg(`${f.name} is larger than 50 MB. Add it as a link (Drive, Dropbox, Frame.io) instead.`); continue; }
      setBusy(`Uploading ${f.name}…`);
      const safe = f.name.normalize("NFKD").replace(/[^\w.\-]+/g, "_").slice(-120);
      const path = `${t.id}/${crypto.randomUUID()}-${safe}`;
      const { error } = await createClient().storage.from("task-files").upload(path, f, { contentType: f.type || undefined, upsert: false });
      if (error) { setMsg(`Upload failed: ${error.message}`); continue; }
      run(() => addTaskFile(t.id, projectKey, t.identifier, { path, name: f.name, mime: f.type || null, size: f.size }));
    }
    setBusy("");
  };

  return (
    <section className="flex flex-col gap-2.5"
      onDragOver={(e) => { if (canEdit && e.dataTransfer.types.includes("Files")) { e.preventDefault(); setDrag(true); } }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => { if (!canEdit) return; e.preventDefault(); setDrag(false); if (e.dataTransfer.files.length) upload(e.dataTransfer.files); }}>
      <div className="flex items-center justify-between">
        <h3 className="flex items-center gap-1.5 text-[13px] font-semibold"><Paperclip size={14} />Files & links <span className="font-normal text-ink-2">{panel.attachments.length}</span></h3>
        {canEdit && (
          <span className="flex items-center gap-1">
            <button type="button" onClick={() => input.current?.click()} className="flex items-center gap-1 rounded-md px-2 py-1 text-xs text-brand hover:bg-brand-tint"><Upload size={13} />Upload</button>
            <button type="button" onClick={() => setAddingUrl(true)} className="flex items-center gap-1 rounded-md px-2 py-1 text-xs text-brand hover:bg-brand-tint"><Link2 size={13} />Add link</button>
            <input ref={input} type="file" multiple hidden onChange={(e) => { if (e.target.files) upload(e.target.files); e.target.value = ""; }} />
          </span>
        )}
      </div>
      {addingUrl && (
        <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); const u = url.trim(); if (!u) return; run(() => addTaskUrl(t.id, projectKey, t.identifier, { url: u, name })); setUrl(""); setName(""); setAddingUrl(false); }}>
          <input autoFocus value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" aria-label="Link" className={cn(inputClass, "min-w-0 flex-[2]")} />
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name (optional)" aria-label="Link name" className={cn(inputClass, "min-w-0 flex-1")} />
          <button type="submit" className="h-9 rounded-md bg-brand px-3 text-sm font-medium text-on-brand">Add</button>
          <button type="button" onClick={() => setAddingUrl(false)} className="h-9 px-2 text-sm text-ink-2">Cancel</button>
        </form>
      )}
      {panel.attachments.length === 0 && !addingUrl ? (
        <div className={cn("rounded-xl border border-dashed px-4 py-5 text-center text-sm text-ink-2", drag ? "border-brand bg-brand-tint" : "border-line-strong")}>
          {canEdit ? "Drop files here, or upload briefs, scripts, images and videos (max 50 MB each)." : "No files yet."}
        </div>
      ) : (
        <ul className={cn("grid grid-cols-1 gap-2 sm:grid-cols-2", drag && "rounded-xl ring-2 ring-brand")}>
          {panel.attachments.map((a) => {
            const img = a.kind === "file" && a.mime_type?.startsWith("image/") && a.url;
            return (
              <li key={a.id} className="group flex items-center gap-3 rounded-xl border border-line p-2 pr-3">
                {img ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={a.url!} alt="" className="h-11 w-11 shrink-0 rounded-lg object-cover" />
                ) : (
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-bg-muted text-ink-2">{a.kind === "link" ? <Link2 size={17} /> : <FileText size={17} />}</span>
                )}
                <span className="flex min-w-0 flex-1 flex-col">
                  {a.url ? <a href={a.url} target="_blank" rel="noreferrer noopener" className="truncate text-sm font-medium hover:text-brand">{a.name}</a> : <span className="truncate text-sm font-medium">{a.name}</span>}
                  <span className="truncate text-xs text-ink-2">{a.kind === "link" ? a.url?.replace(/^https?:\/\/(www\.)?/, "") : size(a.size_bytes)}{a.author ? ` · ${a.author}` : ""}</span>
                </span>
                {canEdit && <button type="button" aria-label={`Remove ${a.name}`} onClick={() => { if (window.confirm(`Remove ${a.name}?`)) run(() => removeTaskAttachment(a.id, projectKey, t.identifier)); }} className="rounded p-1 text-ink-2 opacity-0 hover:text-danger group-hover:opacity-100 focus:opacity-100"><Trash2 size={14} /></button>}
              </li>
            );
          })}
        </ul>
      )}
      {busy && <p className="flex items-center gap-2 text-xs text-ink-2"><Loader2 size={12} className="animate-spin" />{busy}</p>}
      {msg && <p role="alert" className="text-xs text-danger">{msg}</p>}
    </section>
  );
}

function Links({ panel, projectKey, canEdit, run }: { panel: TaskPanel; projectKey: string; canEdit: boolean; run: (fn: () => Promise<{ ok: boolean; message?: string } | void>) => void }) {
  const t = panel.task;
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [results, setResults] = useState<LinkTarget[]>([]);
  const [searching, setSearching] = useState(false);
  useEffect(() => {
    if (!open || q.trim().length < 2) { setResults([]); return; }
    const h = setTimeout(async () => { setSearching(true); setResults(await searchLinkTargets(q)); setSearching(false); }, 250);
    return () => clearTimeout(h);
  }, [q, open]);
  const linked = new Set(panel.links.map((l) => `${l.type}:${l.targetId}`));

  return (
    <section className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between">
        <h3 className="flex items-center gap-1.5 text-[13px] font-semibold"><Link2 size={14} />Linked to <span className="font-normal text-ink-2">{panel.links.length}</span></h3>
        {canEdit && !open && <button type="button" onClick={() => setOpen(true)} className="flex items-center gap-1 rounded-md px-2 py-1 text-xs text-brand hover:bg-brand-tint"><Plus size={13} />Link</button>}
      </div>
      {open && (
        <div className="flex flex-col gap-1.5 rounded-xl border border-line-strong p-2">
          <div className="flex items-center gap-2 px-1">
            <Search size={14} className="text-ink-2" />
            <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search tasks, creatives, goals, wiki pages, boards…" aria-label="Search what to link"
              className="h-8 min-w-0 flex-1 bg-transparent text-sm focus:outline-none" />
            {searching && <Loader2 size={13} className="animate-spin text-ink-2" />}
            <button type="button" onClick={() => { setOpen(false); setQ(""); }} aria-label="Close search" className="rounded p-1 text-ink-2 hover:text-ink"><X size={14} /></button>
          </div>
          {q.trim().length >= 2 && !searching && results.length === 0 && <p className="px-2 py-1 text-xs text-ink-2">Nothing found.</p>}
          <ul className="flex max-h-64 flex-col overflow-y-auto">
            {results.filter((r) => !(r.type === "task" && r.id === t.id)).map((r) => {
              const Icon = TYPE_ICON[r.type];
              const done = linked.has(`${r.type}:${r.id}`);
              return (
                <li key={`${r.type}:${r.id}`}>
                  <button type="button" disabled={done} onClick={() => run(() => addTaskLink(t.id, projectKey, t.identifier, { type: r.type, id: r.id }))}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-bg-muted disabled:opacity-50">
                    <Icon size={15} className="shrink-0 text-ink-2" />
                    <span className="min-w-0 flex-1 truncate">{r.title}</span>
                    <span className="shrink-0 text-xs text-ink-2">{done ? "Linked" : r.sub}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {panel.links.length === 0 && !open ? (
        <p className="text-sm text-ink-2">{canEdit ? "Link this task to a creative, a goal, a wiki page, another task or another board." : "Not linked to anything."}</p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {panel.links.map((l) => {
            const Icon = TYPE_ICON[l.type];
            return (
              <li key={l.id} className="group flex items-center gap-3 rounded-lg border border-line px-3 py-2">
                <Icon size={15} className="shrink-0 text-ink-2" />
                <Link href={l.href} className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-medium hover:text-brand">{l.title}</span>
                  <span className="truncate text-xs text-ink-2">{TYPE_LABEL[l.type]}{l.sub ? ` · ${l.sub}` : ""}</span>
                </Link>
                <span title={l.direction === "out" ? "Linked from this task" : "Links to this task"} className="text-ink-2">{l.direction === "out" ? <ArrowUpRight size={14} /> : <ArrowDownLeft size={14} />}</span>
                {canEdit && <button type="button" aria-label={`Unlink ${l.title}`} onClick={() => run(() => removeTaskLink(l.id, projectKey, t.identifier))} className="rounded p-1 text-ink-2 opacity-0 hover:text-danger group-hover:opacity-100 focus:opacity-100"><X size={14} /></button>}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function CommentBox({ taskId, identifier, projectKey }: { taskId: string; identifier: string; projectKey: string }) {
  const router = useRouter();
  const [body, setBody] = useState("");
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();
  const post = () => start(async () => {
    const fd = new FormData();
    fd.set("task_id", taskId); fd.set("identifier", identifier); fd.set("project_key", projectKey); fd.set("body", body);
    const r: FormState = await addComment({ ok: false, message: "" }, fd);
    if (r.ok) { setBody(""); setMsg(""); router.refresh(); } else setMsg(r.message);
  });
  return (
    <div className="flex flex-col gap-2">
      <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={3} aria-label="Comment"
        placeholder="Write a comment… Type @name to notify someone."
        onKeyDown={(e) => { if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && body.trim()) post(); }}
        className={cn(inputClass, "h-auto py-2 leading-relaxed")} />
      <div className="flex items-center gap-3">
        <button type="button" disabled={pending || !body.trim()} onClick={post} className="h-8 rounded-md bg-brand px-3 text-sm font-medium text-on-brand disabled:opacity-50">{pending ? "Posting…" : "Comment"}</button>
        <span className="text-xs text-ink-2">⌘ Enter to post</span>
        {msg && <span role="alert" className="text-sm text-danger">{msg}</span>}
      </div>
    </div>
  );
}
