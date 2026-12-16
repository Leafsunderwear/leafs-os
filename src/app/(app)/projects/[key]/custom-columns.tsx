"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlignLeft, Calendar, CheckSquare, CircleDot, Hash, Link2, MoreHorizontal, Plus, Trash2, User, Euro, X,
  type LucideIcon,
} from "lucide-react";
import { addColumn, deleteColumn, updateColumn, type BoardResult } from "../actions";
import { personName } from "@/components/people";
import { Avatar, cn } from "@/components/ui/primitives";
import type { BoardColumn, CellValue, ColumnType, Person, SelectOption } from "@/lib/types";

export const COLUMN_TYPES: { id: ColumnType; label: string; hint: string; icon: LucideIcon }[] = [
  { id: "text", label: "Text", hint: "Notes, links to copy, anything short", icon: AlignLeft },
  { id: "select", label: "Label", hint: "Pick from colored options, like a status", icon: CircleDot },
  { id: "number", label: "Number", hint: "Counts, scores, hours", icon: Hash },
  { id: "money", label: "Money", hint: "Budgets and costs in euro", icon: Euro },
  { id: "date", label: "Date", hint: "A deadline or launch date", icon: Calendar },
  { id: "person", label: "Person", hint: "Reviewer, approver, editor", icon: User },
  { id: "checkbox", label: "Checkbox", hint: "Done or not, yes or no", icon: CheckSquare },
  { id: "link", label: "Link", hint: "Frame.io, Drive, Figma…", icon: Link2 },
];
export const OPTION_COLORS = ["#00a35c", "#fdab3d", "#e2445c", "#579bfc", "#a25ddc", "#037f4c", "#ff7575", "#c4c4c4"];
const typeInfo = (t: ColumnType) => COLUMN_TYPES.find((x) => x.id === t)!;
const rid = () => Math.random().toString(36).slice(2, 9);

type Run = (fn: () => Promise<BoardResult | void>) => void;

/**
 * Popovers inside the table are positioned "fixed" from the button's screen position, so the table's
 * horizontal scroll area cannot clip them.
 */
function usePopover(fixed = true) {
  const [open, setOpenState] = useState(false);
  const [pos, setPos] = useState<React.CSSProperties>({});
  const ref = useRef<HTMLDivElement>(null);
  const setOpen = (v: boolean | ((o: boolean) => boolean)) => {
    setOpenState((o) => {
      const next = typeof v === "function" ? v(o) : v;
      if (next && fixed && ref.current) {
        const r = ref.current.getBoundingClientRect();
        const below = window.innerHeight - r.bottom > 360;
        setPos({ position: "fixed", zIndex: 60, ...(below ? { top: r.bottom + 6 } : { bottom: window.innerHeight - r.top + 6 }), ...(r.left > window.innerWidth / 2 ? { right: Math.max(8, window.innerWidth - r.right) } : { left: Math.max(8, r.left) }) });
      }
      return next;
    });
  };
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpenState(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);
  useEffect(() => {
    if (!open || !fixed) return;
    const close = (e: Event) => { if (!(e.target instanceof Node && ref.current?.contains(e.target))) setOpenState(false); };
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => { window.removeEventListener("scroll", close, true); window.removeEventListener("resize", close); };
  }, [open, fixed]);
  return { open, setOpen, ref, pos };
}

/** Editor for a Label column's options. */
function OptionsEditor({ options, onChange }: { options: SelectOption[]; onChange: (o: SelectOption[]) => void }) {
  return (
    <div className="flex flex-col gap-1.5">
      {options.map((o, i) => (
        <div key={o.id} className="flex items-center gap-1.5">
          <button type="button" aria-label="Change color" className="h-5 w-5 shrink-0 rounded" style={{ background: o.color }}
            onClick={() => onChange(options.map((x) => (x.id === o.id ? { ...x, color: OPTION_COLORS[(OPTION_COLORS.indexOf(x.color) + 1) % OPTION_COLORS.length] } : x)))} />
          <input value={o.label} maxLength={40} aria-label={`Option ${i + 1}`} onChange={(e) => onChange(options.map((x) => (x.id === o.id ? { ...x, label: e.target.value } : x)))}
            className="h-7 min-w-0 flex-1 rounded border border-line bg-bg px-2 text-sm" />
          <button type="button" aria-label="Remove option" onClick={() => onChange(options.filter((x) => x.id !== o.id))} className="rounded p-1 text-ink-2 hover:bg-bg-muted"><X size={13} /></button>
        </div>
      ))}
      <button type="button" onClick={() => onChange([...options, { id: rid(), label: "", color: OPTION_COLORS[options.length % OPTION_COLORS.length] }])}
        className="flex items-center gap-1 self-start text-xs text-brand hover:underline"><Plus size={12} />Add option</button>
    </div>
  );
}

/** The "+" at the end of the header row: name, type, and options for a Label column. */
export function AddColumnButton({ projectId, projectKey, run, inline = false }: { projectId: string; projectKey: string; run: Run; inline?: boolean }) {
  const { open, setOpen, ref, pos } = usePopover(!inline);
  const [name, setName] = useState("");
  const [type, setType] = useState<ColumnType>("text");
  const [options, setOptions] = useState<SelectOption[]>([]);
  const reset = () => { setName(""); setType("text"); setOptions([]); setOpen(false); };
  const pick = (t: ColumnType) => {
    setType(t);
    if (!name.trim()) setName(typeInfo(t).label);
    if (t === "select" && options.length === 0) setOptions([
      { id: rid(), label: "Done", color: OPTION_COLORS[0] }, { id: rid(), label: "Working on it", color: OPTION_COLORS[1] }, { id: rid(), label: "Stuck", color: OPTION_COLORS[2] },
    ]);
  };
  return (
    <div ref={ref} className={inline ? "w-full" : "relative"}>
      {inline ? (
        !open && <button type="button" onClick={() => setOpen(true)} className="flex items-center gap-1.5 rounded-md border border-dashed border-line-strong px-3 py-2 text-sm text-ink-2 hover:border-brand hover:text-brand"><Plus size={15} />Add a column</button>
      ) : (
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label="Add column" title="Add column"
          className="flex h-7 w-7 items-center justify-center rounded text-ink-2 hover:bg-bg-muted hover:text-ink"><Plus size={15} /></button>
      )}
      {open && (
        <div className={cn("flex flex-col gap-3 rounded-xl border border-line bg-bg p-3 text-left font-normal", inline ? "w-full" : "w-80 shadow-xl")} style={inline ? undefined : pos}>
          <span className="text-sm font-semibold text-ink">Add a column</span>
          <div className="grid grid-cols-2 gap-1.5">
            {COLUMN_TYPES.map((t) => (
              <button key={t.id} type="button" onClick={() => pick(t.id)} aria-pressed={type === t.id}
                className={cn("flex items-start gap-2 rounded-lg border px-2 py-1.5 text-left", type === t.id ? "border-brand bg-brand-tint" : "border-line hover:bg-bg-subtle")}>
                <t.icon size={15} className="mt-0.5 shrink-0 text-ink-2" />
                <span className="flex flex-col"><span className="text-[13px] font-medium text-ink">{t.label}</span><span className="text-[11px] leading-snug text-ink-2">{t.hint}</span></span>
              </button>
            ))}
          </div>
          <label className="flex flex-col gap-1 text-xs text-ink-2">Column name
            <input autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="e.g. Budget" className="h-8 rounded border border-line-strong bg-bg px-2 text-sm text-ink" />
          </label>
          {type === "select" && <OptionsEditor options={options} onChange={setOptions} />}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={reset} className="h-8 px-2 text-sm text-ink-2">Cancel</button>
            <button type="button" disabled={!name.trim()}
              onClick={() => { const n = name.trim(); const o = options.filter((x) => x.label.trim()); reset(); run(() => addColumn(projectId, projectKey, { name: n, type, options: o })); }}
              className="h-8 rounded-md bg-brand px-3 text-sm font-medium text-on-brand disabled:opacity-50">Add column</button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Header cell of a custom column, with rename, edit options and remove. */
export function ColumnHeader({ col, canEdit, projectKey, run }: { col: BoardColumn; canEdit: boolean; projectKey: string; run: Run }) {
  const { open, setOpen, ref, pos } = usePopover();
  const [name, setName] = useState(col.name);
  const [options, setOptions] = useState(col.options);
  useEffect(() => { setName(col.name); setOptions(col.options); }, [col]);
  const Icon = typeInfo(col.type).icon;
  return (
    <div ref={ref} className="relative flex items-center justify-center gap-1">
      <Icon size={12} className="shrink-0 text-ink-2" aria-hidden="true" />
      <span className="truncate">{col.name}</span>
      {canEdit && (
        <button type="button" onClick={() => setOpen((o) => !o)} aria-label={`Options for ${col.name}`} aria-expanded={open}
          className="rounded p-0.5 text-ink-2 opacity-60 hover:bg-bg-muted hover:opacity-100"><MoreHorizontal size={13} /></button>
      )}
      {open && (
        <div style={pos} className="flex w-64 flex-col gap-3 rounded-xl border border-line bg-bg p-3 text-left font-normal shadow-xl">
          <label className="flex flex-col gap-1 text-xs text-ink-2">Name
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} className="h-8 rounded border border-line-strong bg-bg px-2 text-sm text-ink" />
          </label>
          {col.type === "select" && <OptionsEditor options={options} onChange={setOptions} />}
          <div className="flex items-center justify-between gap-2">
            <button type="button" className="flex items-center gap-1 text-sm text-danger"
              onClick={() => { setOpen(false); if (window.confirm(`Remove the column "${col.name}" and everything filled in it?`)) run(() => deleteColumn(col.id, projectKey)); }}>
              <Trash2 size={13} />Remove
            </button>
            <button type="button" className="h-8 rounded-md bg-brand px-3 text-sm font-medium text-on-brand"
              onClick={() => { setOpen(false); run(() => updateColumn(col.id, projectKey, { name: name.trim() || col.name, ...(col.type === "select" ? { options: options.filter((o) => o.label.trim()) } : {}) })); }}>
              Save
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

const money = new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR", maximumFractionDigits: 2 });

/** One custom cell, edited in place. */
export function CustomCell({ col, value, people, canEdit, label, onSave, align = "center" }: {
  col: BoardColumn; value: CellValue | undefined; people: Person[]; canEdit: boolean; label: string; onSave: (v: CellValue) => void;
  /** "start" in the task panel, where fields line up on the left. */
  align?: "center" | "start";
}) {
  const { open, setOpen, ref, pos } = usePopover();
  const v = value ?? null;
  const base = cn("flex h-8 w-full items-center rounded px-1.5", align === "start" ? "justify-start text-sm" : "justify-center text-xs");

  if (col.type === "checkbox") {
    return (
      <span className={base}>
        <input type="checkbox" aria-label={label} checked={v === true} disabled={!canEdit} onChange={(e) => onSave(e.target.checked ? true : null)} className="h-4 w-4 cursor-pointer accent-brand" />
      </span>
    );
  }

  if (col.type === "select") {
    const opt = col.options.find((o) => o.id === v);
    const shown = <span className={cn(base, "font-medium", align === "start" && "w-auto min-w-24 justify-center px-3 text-xs", opt ? "text-white" : "text-ink-2")} style={opt ? { background: opt.color } : undefined}>{opt?.label ?? "—"}</span>;
    if (!canEdit) return shown;
    return (
      <div ref={ref} className="relative">
        <button type="button" onClick={() => setOpen((o) => !o)} aria-label={label} aria-expanded={open} className={align === "start" ? "" : "w-full"}>{shown}</button>
        {open && (
          <div style={pos} className="flex w-44 flex-col gap-1 rounded-lg border border-line bg-bg p-1.5 shadow-lg">
            {col.options.map((o) => (
              <button key={o.id} type="button" onClick={() => { setOpen(false); onSave(o.id); }} className="h-7 rounded text-xs font-medium text-white hover:opacity-90" style={{ background: o.color }}>{o.label}</button>
            ))}
            {v && <button type="button" onClick={() => { setOpen(false); onSave(null); }} className="h-7 rounded text-xs text-ink-2 hover:bg-bg-muted">Clear</button>}
            {col.options.length === 0 && <span className="px-1 py-1 text-xs text-ink-2">No options yet. Add them from the column header.</span>}
          </div>
        )}
      </div>
    );
  }

  if (col.type === "person") {
    const p = people.find((x) => x.id === v);
    const shown = <span className={base}>{p ? <Avatar name={personName(p)} src={p.avatar_url} size={22} /> : <span className="text-ink-2">—</span>}</span>;
    if (!canEdit) return shown;
    return (
      <div ref={ref} className="relative">
        <button type="button" onClick={() => setOpen((o) => !o)} aria-label={label} aria-expanded={open} title={p ? personName(p) : undefined} className="w-full rounded hover:bg-bg-muted">{shown}</button>
        {open && (
          <div style={pos} className="flex max-h-64 w-52 flex-col overflow-y-auto rounded-lg border border-line bg-bg p-1.5 shadow-lg">
            {people.map((x) => (
              <button key={x.id} type="button" onClick={() => { setOpen(false); onSave(x.id); }} className={cn("flex items-center gap-2 rounded px-2 py-1.5 text-left text-sm hover:bg-bg-muted", x.id === v && "bg-brand-tint")}>
                <Avatar name={personName(x)} src={x.avatar_url} size={20} /><span className="truncate">{personName(x)}</span>
              </button>
            ))}
            {v && <button type="button" onClick={() => { setOpen(false); onSave(null); }} className="rounded px-2 py-1.5 text-left text-sm text-ink-2 hover:bg-bg-muted">Clear</button>}
          </div>
        )}
      </div>
    );
  }

  if (col.type === "date") {
    const text = typeof v === "string" && v ? new Date(`${v}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : "";
    if (!canEdit) return <span className={base}>{text || "—"}</span>;
    return (
      <label className={cn(base, "relative cursor-pointer hover:bg-bg-muted", text ? "text-ink-body" : "text-ink-2")}>
        <span aria-hidden="true">{text || "—"}</span>
        <input type="date" aria-label={label} value={typeof v === "string" ? v : ""} onChange={(e) => onSave(e.target.value || null)} onClick={(e) => { try { e.currentTarget.showPicker(); } catch {} }}
        className="absolute inset-0 cursor-pointer opacity-0" />
      </label>
    );
  }

  // text, number, money, link: click to type, Enter or leaving the cell saves.
  return <TextLikeCell col={col} value={v} canEdit={canEdit} label={label} onSave={onSave} align={align} />;
}

function TextLikeCell({ col, value, canEdit, label, onSave, align }: { col: BoardColumn; value: CellValue; canEdit: boolean; label: string; onSave: (v: CellValue) => void; align: "center" | "start" }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const numeric = col.type === "number" || col.type === "money";
  const display = value === null || value === "" ? "" : col.type === "money" && typeof value === "number" ? money.format(value) : String(value);
  const commit = () => {
    setEditing(false);
    const t = draft.trim();
    if (!t) { if (value !== null) onSave(null); return; }
    if (numeric) {
      const n = Number(t.replace(/[€\s]/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", "."));
      if (Number.isFinite(n) && n !== value) onSave(n);
      return;
    }
    if (col.type === "link" && !/^https?:\/\//i.test(t)) { onSave(`https://${t}`); return; }
    if (t !== value) onSave(t);
  };
  if (editing) {
    return (
      <input autoFocus aria-label={label} value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={commit} inputMode={numeric ? "decimal" : undefined}
        onKeyDown={(e) => { if (e.key === "Enter") commit(); if (e.key === "Escape") setEditing(false); }}
        className="h-8 w-full rounded border border-brand bg-bg px-2 text-xs" maxLength={2000} />
    );
  }
  const content = col.type === "link" && display
    ? <a href={display} target="_blank" rel="noreferrer noopener" onClick={(e) => e.stopPropagation()} className="truncate text-brand underline underline-offset-2">{display.replace(/^https?:\/\/(www\.)?/, "")}</a>
    : <span className={cn("truncate", numeric && "tabular-nums", !display && "text-ink-2")}>{display || "—"}</span>;
  if (!canEdit) return <span className={cn("flex h-8 items-center px-1.5", align === "start" ? "justify-start text-sm" : "justify-center text-xs")}>{content}</span>;
  return (
    <div role="button" tabIndex={0} aria-label={label} onClick={() => { setDraft(value === null ? "" : String(value)); setEditing(true); }}
      onKeyDown={(e) => { if (e.key === "Enter") { setDraft(value === null ? "" : String(value)); setEditing(true); } }}
      className={cn("flex h-8 w-full cursor-text items-center rounded px-1.5 hover:bg-bg-muted", align === "start" ? "justify-start text-sm" : numeric ? "justify-end text-xs" : "justify-center text-xs")}>
      {content}
    </div>
  );
}

/** Column totals for number and money columns, shown under each group. */
export function columnTotal(col: BoardColumn, values: (CellValue | undefined)[]) {
  if (col.type !== "number" && col.type !== "money") return null;
  const nums = values.filter((v): v is number => typeof v === "number");
  if (!nums.length) return null;
  const sum = nums.reduce((a, b) => a + b, 0);
  return col.type === "money" ? money.format(sum) : sum.toLocaleString("en-GB");
}

