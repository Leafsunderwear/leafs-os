"use client";

import { useActionState, useMemo, useState } from "react";
import {
  Building2, Check, ChevronLeft, ChevronRight, CircleDollarSign, Gauge, HeartHandshake, Megaphone, Percent, Plus, Repeat,
  ShoppingBag, Sparkles, Target, TrendingUp, User, Users, Wallet, Wrench, X, type LucideIcon,
} from "lucide-react";
import { createGoal, type FormState } from "./actions";
import { personName } from "@/components/people";
import { buttonClass, cn, inputClass } from "@/components/ui/primitives";
import type { Department, Goal, Person } from "@/lib/types";

// Mirrors GOAL_METRICS (server) — this file runs in the browser.
const METRICS: { id: string; label: string; unit: string; hint: string; icon: LucideIcon; category: string; kind: "total" | "rate" }[] = [
  { id: "revenue", label: "Revenue", unit: "€", hint: "Shopify total sales", icon: CircleDollarSign, category: "revenue", kind: "total" },
  { id: "net_sales", label: "Net sales", unit: "€", hint: "After discounts and returns, excl. VAT", icon: Wallet, category: "revenue", kind: "total" },
  { id: "orders", label: "Orders", unit: "#", hint: "Shopify orders", icon: ShoppingBag, category: "revenue", kind: "total" },
  { id: "new_customers", label: "New customers", unit: "#", hint: "First-time buyers", icon: Users, category: "growth", kind: "total" },
  { id: "aov", label: "Average order value", unit: "€", hint: "Revenue ÷ orders", icon: TrendingUp, category: "revenue", kind: "rate" },
  { id: "conversion", label: "Conversion rate", unit: "%", hint: "Orders ÷ sessions", icon: Percent, category: "growth", kind: "rate" },
  { id: "sessions", label: "Sessions", unit: "#", hint: "Store visits", icon: Gauge, category: "growth", kind: "total" },
  { id: "email_revenue", label: "Email revenue", unit: "€", hint: "Klaviyo attributed", icon: Repeat, category: "growth", kind: "total" },
  { id: "roas", label: "ROAS (Meta)", unit: "×", hint: "Meta revenue ÷ spend", icon: Megaphone, category: "growth", kind: "rate" },
  { id: "mer", label: "MER", unit: "×", hint: "Store revenue ÷ Meta spend", icon: Megaphone, category: "growth", kind: "rate" },
  { id: "meta_spend", label: "Meta ad spend", unit: "€", hint: "Total spend", icon: Megaphone, category: "growth", kind: "total" },
];
const CATEGORIES: { id: string; label: string; icon: LucideIcon }[] = [
  { id: "revenue", label: "Revenue", icon: CircleDollarSign }, { id: "growth", label: "Growth", icon: TrendingUp },
  { id: "customer", label: "Customer", icon: HeartHandshake }, { id: "brand", label: "Brand", icon: Sparkles },
  { id: "operations", label: "Operations", icon: Wrench }, { id: "team", label: "Team", icon: Users },
];
const UNITS = [{ id: "€", label: "Euro (€)" }, { id: "#", label: "Count (#)" }, { id: "%", label: "Percent (%)" }, { id: "×", label: "Multiple (×)" }];

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
function periods() {
  const now = new Date();
  const y = now.getFullYear(), q = Math.floor(now.getMonth() / 3);
  const qEnd = (yy: number, qq: number) => new Date(yy, qq * 3 + 3, 0);
  const qStart = (yy: number, qq: number) => new Date(yy, qq * 3, 1);
  const nq = q === 3 ? { y: y + 1, q: 0 } : { y, q: q + 1 };
  return [
    { id: "this-month", label: now.toLocaleDateString("en-GB", { month: "long" }), period: `${y}-${pad(now.getMonth() + 1)}`, start: iso(new Date(y, now.getMonth(), 1)), due: iso(new Date(y, now.getMonth() + 1, 0)) },
    { id: "this-q", label: `Q${q + 1} ${y}`, period: `${y}-Q${q + 1}`, start: iso(qStart(y, q)), due: iso(qEnd(y, q)) },
    { id: "next-q", label: `Q${nq.q + 1} ${nq.y}`, period: `${nq.y}-Q${nq.q + 1}`, start: iso(qStart(nq.y, nq.q)), due: iso(qEnd(nq.y, nq.q)) },
    { id: "this-y", label: `${y}`, period: `${y}`, start: iso(new Date(y, 0, 1)), due: iso(new Date(y, 11, 31)) },
    { id: "next-y", label: `${y + 1}`, period: `${y + 1}`, start: iso(new Date(y + 1, 0, 1)), due: iso(new Date(y + 1, 11, 31)) },
  ];
}
const fmt = (v: string, unit: string) => {
  if (v === "") return "—";
  const n = Number(v).toLocaleString("en-GB", { maximumFractionDigits: 2 });
  return unit === "€" ? `€${n}` : unit === "%" ? `${n}%` : unit === "×" ? `${n}×` : n;
};

const STEPS = ["Level", "Measure", "Target", "Details"] as const;

/**
 * Create a goal in four short steps: where it lives (company, department, personal, or a key result),
 * what it measures (a live figure or your own number), the target and period, and who owns it.
 */
export function NewGoalForm({ open: initiallyOpen, departments, people, parents, me, canCompany, deptWritable, parentId }: {
  open: boolean; departments: Department[]; people: Person[]; parents: Goal[]; me: string;
  canCompany: boolean; deptWritable: string[]; parentId?: string;
}) {
  const [open, setOpen] = useState(initiallyOpen);
  const [step, setStep] = useState(0);
  const depts = canCompany ? departments : departments.filter((d) => deptWritable.includes(d.id));
  const [level, setLevel] = useState<"company" | "department" | "personal">(canCompany ? "company" : depts.length ? "department" : "personal");
  const [deptId, setDeptId] = useState(depts[0]?.id ?? "");
  const [parent, setParent] = useState(parentId ?? "");
  const [metric, setMetric] = useState("");
  const [manual, setManual] = useState(false);
  const [unit, setUnit] = useState("€");
  const [category, setCategory] = useState("revenue");
  const opts = useMemo(periods, []);
  const [periodId, setPeriodId] = useState("this-q");
  const [customDue, setCustomDue] = useState("");
  const [start, setStart] = useState("0");
  const [target, setTarget] = useState("");
  const [title, setTitle] = useState("");
  const [owner, setOwner] = useState(me);
  const [description, setDescription] = useState("");
  const [state, action, pending] = useActionState<FormState, FormData>(createGoal, { ok: false, message: "" });

  const m = METRICS.find((x) => x.id === metric);
  const per = opts.find((p) => p.id === periodId);
  const due = periodId === "custom" ? customDue : per?.due ?? "";
  const period = periodId === "custom" ? "" : per?.period ?? "";
  const metricStart = periodId === "custom" ? iso(new Date()) : per?.start ?? iso(new Date());
  const suggested = m && target ? `${m.kind === "rate" ? "Reach" : "Hit"} ${fmt(target, unit)} ${m.label.toLowerCase()}${period ? ` in ${per?.label}` : ""}` : "";
  const reset = () => { setOpen(false); setStep(0); };

  const canNext = [
    level !== "department" || !!deptId,
    !!metric || manual,
    target !== "" && !Number.isNaN(Number(target)) && (periodId !== "custom" || !!customDue),
    (title || suggested).trim().length > 0,
  ][step];

  if (!open) {
    return <div><button type="button" onClick={() => setOpen(true)} className={cn(parentId ? buttonClass.secondary : buttonClass.primary, "gap-1.5")}><Plus size={15} />{parentId ? "Add key result" : "New goal"}</button></div>;
  }

  const choice = (active: boolean) => cn("flex items-start gap-3 rounded-xl border p-3 text-left transition", active ? "border-brand bg-brand-tint ring-1 ring-brand" : "border-line hover:border-line-strong hover:bg-bg-subtle");

  return (
    <div role="dialog" aria-modal="true" aria-label={parentId ? "New key result" : "New goal"} className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={reset}>
      <form action={action} onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => { if (e.key === "Enter" && (e.target as HTMLElement).tagName !== "TEXTAREA" && step < STEPS.length - 1) { e.preventDefault(); if (canNext) setStep(step + 1); } }} className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-line bg-bg shadow-2xl">
        {/* Everything the server needs, whatever step is showing. */}
        <input type="hidden" name="level" value={level} />
        <input type="hidden" name="department_id" value={level === "department" ? deptId : ""} />
        <input type="hidden" name="parent_id" value={parent} />
        <input type="hidden" name="metric" value={manual ? "" : metric} />
        <input type="hidden" name="metric_start" value={manual ? "" : metricStart} />
        <input type="hidden" name="unit" value={unit} />
        <input type="hidden" name="category" value={category} />
        <input type="hidden" name="start_value" value={start || "0"} />
        <input type="hidden" name="target_value" value={target} />
        <input type="hidden" name="period" value={period} />
        <input type="hidden" name="due_date" value={due} />
        <input type="hidden" name="title" value={title || suggested} />
        <input type="hidden" name="owner_id" value={owner} />
        <input type="hidden" name="description" value={description} />

        <div className="flex items-center justify-between border-b border-line px-6 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-tint text-brand"><Target size={17} /></span>
            <h2 className="text-[16px] font-semibold">{parentId ? "New key result" : "New goal"}</h2>
          </div>
          <button type="button" onClick={reset} className={buttonClass.ghost} aria-label="Close"><X size={16} /></button>
        </div>

        <ol className="flex items-center gap-2 border-b border-line px-6 py-3">
          {STEPS.map((s, i) => (
            <li key={s} className="flex flex-1 items-center gap-2">
              <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold", i < step ? "bg-brand text-on-brand" : i === step ? "border-2 border-brand text-brand" : "border border-line-strong text-ink-2")}>
                {i < step ? <Check size={13} /> : i + 1}
              </span>
              <span className={cn("text-xs", i === step ? "font-semibold text-ink" : "text-ink-2")}>{s}</span>
              {i < STEPS.length - 1 && <span className="h-px flex-1 bg-line" aria-hidden="true" />}
            </li>
          ))}
        </ol>

        <div className="flex min-h-[320px] flex-col gap-4 overflow-y-auto px-6 py-5">
          {step === 0 && (
            <>
              <p className="text-sm text-ink-2">{parentId ? "A key result is a measurable step towards its goal. Where does it belong?" : "Where does this goal live?"}</p>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                {canCompany && <button type="button" onClick={() => setLevel("company")} className={choice(level === "company")}><Building2 size={18} className="mt-0.5 text-ink-2" /><span className="flex flex-col"><span className="text-sm font-medium">Company</span><span className="text-xs text-ink-2">The big goals everyone works towards</span></span></button>}
                {depts.length > 0 && <button type="button" onClick={() => setLevel("department")} className={choice(level === "department")}><Users size={18} className="mt-0.5 text-ink-2" /><span className="flex flex-col"><span className="text-sm font-medium">Department</span><span className="text-xs text-ink-2">Owned by one team</span></span></button>}
                <button type="button" onClick={() => setLevel("personal")} className={choice(level === "personal")}><User size={18} className="mt-0.5 text-ink-2" /><span className="flex flex-col"><span className="text-sm font-medium">Personal</span><span className="text-xs text-ink-2">Your own target</span></span></button>
              </div>
              {level === "department" && (
                <div className="flex flex-wrap gap-2">
                  {depts.map((d) => (
                    <button key={d.id} type="button" onClick={() => setDeptId(d.id)} aria-pressed={deptId === d.id}
                      className={cn("flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm", deptId === d.id ? "border-brand bg-brand-tint font-medium text-brand" : "border-line text-ink-body hover:bg-bg-subtle")}>
                      <span className="h-2.5 w-2.5 rounded-full" style={{ background: d.color ?? "#005c28" }} />{d.name}
                    </button>
                  ))}
                </div>
              )}
              {!parentId && parents.length > 0 && (
                <label className="flex flex-col gap-1.5 text-xs font-medium text-ink-2">Part of a bigger goal? <span className="font-normal">(optional — makes this a key result)</span>
                  <select value={parent} onChange={(e) => setParent(e.target.value)} className={inputClass}>
                    <option value="">No, it&apos;s a goal of its own</option>
                    {parents.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
                  </select>
                </label>
              )}
            </>
          )}

          {step === 1 && (
            <>
              <p className="text-sm text-ink-2">Pick a live figure and progress updates itself every day, or set your own measure and update it by hand.</p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {METRICS.map((x) => (
                  <button key={x.id} type="button" onClick={() => { setMetric(x.id); setManual(false); setUnit(x.unit); setCategory(x.category); }} className={choice(!manual && metric === x.id)}>
                    <x.icon size={17} className="mt-0.5 shrink-0 text-ink-2" />
                    <span className="flex min-w-0 flex-1 flex-col"><span className="flex items-center gap-1.5 text-sm font-medium">{x.label}<span className="rounded bg-brand-tint px-1 py-px text-[9px] font-semibold uppercase text-brand">Live</span></span><span className="text-xs text-ink-2">{x.hint}</span></span>
                  </button>
                ))}
                <button type="button" onClick={() => { setManual(true); setMetric(""); }} className={choice(manual)}>
                  <Plus size={17} className="mt-0.5 shrink-0 text-ink-2" />
                  <span className="flex flex-col"><span className="text-sm font-medium">My own measure</span><span className="text-xs text-ink-2">e.g. reviews, hires, creatives shipped</span></span>
                </button>
              </div>
              {manual && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="flex flex-col gap-1.5 text-xs font-medium text-ink-2">Unit
                    <select value={unit} onChange={(e) => setUnit(e.target.value)} className={inputClass}>{UNITS.map((u) => <option key={u.id} value={u.id}>{u.label}</option>)}</select>
                  </label>
                  <div className="flex flex-col gap-1.5 text-xs font-medium text-ink-2">Category
                    <div className="flex flex-wrap gap-1.5">
                      {CATEGORIES.map((c) => (
                        <button key={c.id} type="button" onClick={() => setCategory(c.id)} aria-pressed={category === c.id}
                          className={cn("flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-normal", category === c.id ? "border-brand bg-brand-tint text-brand" : "border-line text-ink-body")}><c.icon size={12} />{c.label}</button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </>
          )}

          {step === 2 && (
            <>
              <div className="flex flex-col gap-2">
                <span className="text-xs font-medium text-ink-2">Period</span>
                <div className="flex flex-wrap gap-2">
                  {[...opts, { id: "custom", label: "Custom date" }].map((p) => (
                    <button key={p.id} type="button" onClick={() => setPeriodId(p.id)} aria-pressed={periodId === p.id}
                      className={cn("rounded-full border px-3 py-1.5 text-sm", periodId === p.id ? "border-brand bg-brand-tint font-medium text-brand" : "border-line text-ink-body hover:bg-bg-subtle")}>{p.label}</button>
                  ))}
                </div>
                {periodId === "custom" && <input type="date" value={customDue} onChange={(e) => setCustomDue(e.target.value)} aria-label="Due date" className={cn(inputClass, "w-48")} />}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1.5 text-xs font-medium text-ink-2">{m ? "Starting point" : "Start value"}
                  <input type="number" step="any" value={start} onChange={(e) => setStart(e.target.value)} className={inputClass} />
                </label>
                <label className="flex flex-col gap-1.5 text-xs font-medium text-ink-2">Target
                  <input type="number" step="any" autoFocus value={target} onChange={(e) => setTarget(e.target.value)} placeholder={unit === "€" ? "150000" : unit === "×" ? "3" : "100"} className={cn(inputClass, "text-base font-semibold")} />
                </label>
              </div>
              <div className="flex items-center gap-4 rounded-xl border border-line bg-bg-subtle px-4 py-4">
                <span className="text-2xl font-semibold tabular-nums text-ink-2">{fmt(start || "0", unit)}</span>
                <ChevronRight size={18} className="text-ink-2" />
                <span className="text-2xl font-semibold tabular-nums text-brand">{fmt(target, unit)}</span>
                <span className="ml-auto text-right text-xs text-ink-2">{due ? <>by {new Date(`${due}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}</> : "pick a date"}{m && <><br />Live: counted from {new Date(`${metricStart}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</>}</span>
              </div>
              {m?.kind === "rate" && <p className="text-xs text-ink-2">{m.label} is a rate: it is measured over the whole period, not added up.</p>}
            </>
          )}

          {step === 3 && (
            <>
              <label className="flex flex-col gap-1.5 text-xs font-medium text-ink-2">Goal
                <input value={title || suggested} onChange={(e) => setTitle(e.target.value)} maxLength={300} autoFocus placeholder="e.g. Reach €150k revenue in Q1" className={cn(inputClass, "text-base")} />
              </label>
              <label className="flex flex-col gap-1.5 text-xs font-medium text-ink-2">Owner
                <select value={owner} onChange={(e) => setOwner(e.target.value)} className={inputClass}>
                  {people.map((p) => <option key={p.id} value={p.id}>{personName(p)}{p.id === me ? " (you)" : ""}</option>)}
                </select>
              </label>
              <label className="flex flex-col gap-1.5 text-xs font-medium text-ink-2">Why it matters / how it&apos;s measured <span className="font-normal">(optional)</span>
                <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} maxLength={5000} className={cn(inputClass, "h-auto py-2")} />
              </label>
              <div className="rounded-xl border border-line px-4 py-3 text-sm text-ink-body">
                <span className="text-xs font-medium uppercase tracking-[0.08em] text-ink-2">Summary</span>
                <p className="mt-1">
                  {level === "company" ? "Company" : level === "department" ? departments.find((d) => d.id === deptId)?.name : "Personal"} {parent ? "key result" : "goal"} ·{" "}
                  {m ? `${m.label} (live)` : `own measure in ${unit}`} · {fmt(start || "0", unit)} → {fmt(target, unit)}{due ? ` by ${due}` : ""}
                </p>
              </div>
            </>
          )}
          {state.message && <p role="alert" className="text-sm text-danger">{state.message}</p>}
        </div>

        <div className="flex items-center justify-between border-t border-line px-6 py-3">
          <button type="button" onClick={() => (step === 0 ? reset() : setStep(step - 1))} className={cn(buttonClass.ghost, "gap-1")}>{step === 0 ? "Cancel" : <><ChevronLeft size={15} />Back</>}</button>
          {step < STEPS.length - 1 ? (
            <button type="button" disabled={!canNext} onClick={() => setStep(step + 1)} className={cn(buttonClass.primary, "gap-1")}>Next<ChevronRight size={15} /></button>
          ) : (
            <button type="submit" disabled={!canNext || pending} className={buttonClass.primary}>{pending ? "Saving…" : parent ? "Create key result" : "Create goal"}</button>
          )}
        </div>
      </form>
    </div>
  );
}
