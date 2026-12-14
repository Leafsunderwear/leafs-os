"use client";

import { Fragment, useState, useTransition } from "react";
import { Pencil, Plus, Trash2, X } from "lucide-react";
import { deleteCash, deleteCost, saveAssumptions, saveCash, saveCost, type Result } from "./actions";
import { buttonClass, cn, inputClass } from "@/components/ui/primitives";
import type { Assumptions, Cost, CostCategory } from "@/lib/finance";

const eur = new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR" });
const CATEGORIES: { id: CostCategory; label: string }[] = [
  { id: "software", label: "Software" }, { id: "salaries", label: "Salaries" }, { id: "freelancers", label: "Freelancers" },
  { id: "marketing", label: "Marketing (other than Meta)" }, { id: "fulfilment", label: "Fulfilment (fixed)" }, { id: "office", label: "Office" },
  { id: "finance", label: "Finance & legal" }, { id: "other", label: "Other" },
];
const FREQ = { monthly: "per month", yearly: "per year", one_off: "one-off" } as const;

function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="flex max-h-[90vh] w-full max-w-md flex-col gap-4 overflow-y-auto rounded-lg border border-line bg-bg p-5 shadow-lg" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between"><h2 className="text-[15px] font-semibold">{title}</h2>
          <button type="button" onClick={onClose} className={buttonClass.ghost} aria-label="Close"><X size={16} /></button></div>
        {children}
      </div>
    </div>
  );
}

const num = (s: string) => Number(s.replace(",", "."));

export function AssumptionsForm({ assumptions, canWrite }: { assumptions: Assumptions; canWrite: boolean }) {
  const [a, setA] = useState({
    cogs_per_unit: String(assumptions.cogs_per_unit), fulfilment_per_order: String(assumptions.fulfilment_per_order),
    payment_fee_pct: String(Math.round(assumptions.payment_fee_pct * 10000) / 100), payment_fee_fixed: String(assumptions.payment_fee_fixed),
  });
  const [overrides, setOverrides] = useState(assumptions.cogs_overrides.map((o) => ({ product: o.product, cost: String(o.cost) })));
  const [links, setLinks] = useState(assumptions.links);
  const [msg, setMsg] = useState<Result | null>(null);
  const [pending, go] = useTransition();
  const field = (k: keyof typeof a, label: string, hint: string, suffix = "€") => (
    <label className="flex flex-col gap-1.5 text-sm"><span className="font-medium">{label}</span>
      <div className="flex items-center gap-2"><input disabled={!canWrite} inputMode="decimal" value={a[k]} onChange={(e) => setA({ ...a, [k]: e.target.value })} className={cn(inputClass, "w-32 tabular-nums")} /><span className="text-ink-2">{suffix}</span></div>
      <span className="text-xs text-ink-2">{hint}</span></label>
  );
  const save = () => go(async () => setMsg(await saveAssumptions({
    cogs_per_unit: num(a.cogs_per_unit), fulfilment_per_order: num(a.fulfilment_per_order), payment_fee_pct: num(a.payment_fee_pct) / 100, payment_fee_fixed: num(a.payment_fee_fixed),
    cogs_overrides: overrides.filter((o) => o.product.trim()).map((o) => ({ product: o.product, cost: num(o.cost) })), links: links.filter((l) => l.title.trim() && l.url.trim()),
  })));
  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <section className="flex flex-col gap-4 rounded-lg border border-line p-5">
        <div className="flex flex-col gap-0.5"><h2 className="text-[15px] font-semibold">Unit costs and fees</h2><span className="text-xs text-ink-2">All amounts excl. VAT. Used to turn every day&apos;s sales into a P&amp;L.</span></div>
        <div className="grid gap-4 sm:grid-cols-2">
          {field("cogs_per_unit", "Cost per item sold", "Landed cost of one boxer: product, inbound shipping and duties.")}
          {field("fulfilment_per_order", "Fulfilment per order", "Pick & pack, packaging and outbound shipping paid to DayOne.")}
          {field("payment_fee_pct", "Payment fee", "Percentage of the amount paid (e.g. Shopify Payments 1.9).", "%")}
          {field("payment_fee_fixed", "Payment fee per order", "Fixed part per transaction, e.g. 0.25.")}
        </div>
        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium">Different cost for a product <span className="font-normal text-ink-2">(optional, exact Shopify product name)</span></span>
          {overrides.map((o, i) => (
            <div key={i} className="flex items-center gap-2">
              <input disabled={!canWrite} value={o.product} onChange={(e) => setOverrides(overrides.map((x, j) => (j === i ? { ...x, product: e.target.value } : x)))} placeholder="e.g. Wash pouch" className={cn(inputClass, "flex-1")} />
              <input disabled={!canWrite} inputMode="decimal" value={o.cost} onChange={(e) => setOverrides(overrides.map((x, j) => (j === i ? { ...x, cost: e.target.value } : x)))} className={cn(inputClass, "w-24 tabular-nums")} aria-label="Cost per item" />
              {canWrite && <button type="button" onClick={() => setOverrides(overrides.filter((_, j) => j !== i))} className={buttonClass.ghost} aria-label="Remove"><X size={14} /></button>}
            </div>
          ))}
          {canWrite && <button type="button" onClick={() => setOverrides([...overrides, { product: "", cost: "" }])} className={cn(buttonClass.ghost, "self-start")}><Plus size={14} />Add product cost</button>}
        </div>
      </section>
      <section className="flex flex-col gap-3 rounded-lg border border-line p-5">
        <div className="flex flex-col gap-0.5"><h2 className="text-[15px] font-semibold">Finance sheets and files</h2><span className="text-xs text-ink-2">Links shown on the P&amp;L, e.g. your budget sheet or the accountant&apos;s folder.</span></div>
        {links.map((l, i) => (
          <div key={i} className="flex items-center gap-2">
            <input disabled={!canWrite} value={l.title} onChange={(e) => setLinks(links.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))} placeholder="Name" className={cn(inputClass, "w-48")} />
            <input disabled={!canWrite} value={l.url} onChange={(e) => setLinks(links.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)))} placeholder="https://docs.google.com/…" className={cn(inputClass, "flex-1")} />
            {canWrite && <button type="button" onClick={() => setLinks(links.filter((_, j) => j !== i))} className={buttonClass.ghost} aria-label="Remove link"><X size={14} /></button>}
          </div>
        ))}
        {canWrite && <button type="button" onClick={() => setLinks([...links, { title: "", url: "" }])} className={cn(buttonClass.ghost, "self-start")}><Plus size={14} />Add link</button>}
      </section>
      {msg && <p role="status" className={cn("text-sm", msg.ok ? "text-ink-2" : "text-danger")}>{msg.message}</p>}
      {canWrite && <div><button type="button" disabled={pending} onClick={save} className={buttonClass.primary}>Save</button></div>}
    </div>
  );
}

export function CostsTable({ costs, canWrite }: { costs: Cost[]; canWrite: boolean }) {
  const [editing, setEditing] = useState<Cost | "new" | null>(null);
  const today = new Date().toISOString().slice(0, 10);
  const active = costs.filter((c) => c.frequency !== "one_off" && c.start_date <= today && (!c.end_date || c.end_date >= today));
  const perMonth = (c: Cost) => (c.frequency === "monthly" ? c.amount : c.frequency === "yearly" ? c.amount / 12 : 0);
  const total = active.reduce((a, c) => a + perMonth(c), 0);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-2">Fixed costs running now: <span className="font-medium text-ink">{eur.format(total)}</span> per month (excl. VAT). Meta ad spend, goods and fulfilment per order are not entered here; they come from live figures and unit costs.</p>
        {canWrite && <button type="button" onClick={() => setEditing("new")} className={buttonClass.primary}><Plus size={15} />Add cost</button>}
      </div>
      <div className="overflow-x-auto rounded-lg border border-line">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="bg-bg-subtle text-left text-xs text-ink-2">
            <tr>{["Cost", "Amount", "Per month", "From", "Until", ""].map((h, i) => <th key={i} className={cn("px-4 py-2 font-medium", (i === 1 || i === 2) && "text-right")}>{h}</th>)}</tr>
          </thead>
          <tbody>
            {CATEGORIES.filter((cat) => costs.some((c) => c.category === cat.id)).map((cat) => (
              <Fragment key={cat.id}>
                <tr><td colSpan={6} className="border-t border-line bg-bg-subtle/60 px-4 py-1.5 text-xs font-semibold text-ink-2">{cat.label}</td></tr>
                {costs.filter((c) => c.category === cat.id).map((c) => (
                  <tr key={c.id} className={cn("border-t border-line", !active.includes(c) && c.frequency !== "one_off" && "text-ink-2")}>
                    <td className="px-4 py-2.5">{c.name}{c.note && <span className="ml-2 text-xs text-ink-2">{c.note}</span>}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{eur.format(c.amount)} <span className="text-xs text-ink-2">{FREQ[c.frequency]}</span></td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{c.frequency === "one_off" ? "—" : eur.format(perMonth(c))}</td>
                    <td className="px-4 py-2.5 tabular-nums text-ink-body">{c.start_date}</td>
                    <td className="px-4 py-2.5 tabular-nums text-ink-body">{c.end_date ?? "—"}</td>
                    <td className="px-2 py-2 text-right">{canWrite && <button type="button" onClick={() => setEditing(c)} className={buttonClass.ghost} aria-label={`Edit ${c.name}`}><Pencil size={14} /></button>}</td>
                  </tr>
                ))}
              </Fragment>
            ))}
            {costs.length === 0 && <tr><td colSpan={6} className="px-4 py-8 text-center text-ink-2">No costs yet. Add software, salaries, freelancers and other fixed costs.</td></tr>}
          </tbody>
        </table>
      </div>
      {editing && <CostDialog cost={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function CostDialog({ cost, onClose }: { cost: Cost | null; onClose: () => void }) {
  const [f, setF] = useState({
    name: cost?.name ?? "", category: cost?.category ?? "software", amount: cost ? String(cost.amount) : "", frequency: cost?.frequency ?? "monthly",
    start_date: cost?.start_date ?? new Date().toISOString().slice(0, 10), end_date: cost?.end_date ?? "", note: cost?.note ?? "",
  });
  const [error, setError] = useState("");
  const [pending, go] = useTransition();
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const save = () => go(async () => {
    const r = await saveCost(cost?.id ?? null, { ...f, amount: num(f.amount), category: f.category as CostCategory, frequency: f.frequency as Cost["frequency"] });
    if (r.ok) onClose(); else setError(r.message ?? "Not saved.");
  });
  return (
    <Dialog title={cost ? `Edit ${cost.name}` : "Add a cost"} onClose={onClose}>
      <label className="flex flex-col gap-1.5 text-sm"><span className="font-medium">Name</span><input value={f.name} onChange={set("name")} maxLength={120} className={inputClass} /></label>
      <label className="flex flex-col gap-1.5 text-sm"><span className="font-medium">Category</span>
        <select value={f.category} onChange={set("category")} className={inputClass}>{CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select></label>
      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1.5 text-sm"><span className="font-medium">Amount excl. VAT (€)</span><input inputMode="decimal" value={f.amount} onChange={set("amount")} className={inputClass} /></label>
        <label className="flex flex-col gap-1.5 text-sm"><span className="font-medium">How often</span>
          <select value={f.frequency} onChange={set("frequency")} className={inputClass}><option value="monthly">Per month</option><option value="yearly">Per year</option><option value="one_off">One-off</option></select></label>
        <label className="flex flex-col gap-1.5 text-sm"><span className="font-medium">{f.frequency === "one_off" ? "Date" : "From"}</span><input type="date" value={f.start_date} onChange={set("start_date")} className={inputClass} /></label>
        {f.frequency !== "one_off" && <label className="flex flex-col gap-1.5 text-sm"><span className="font-medium">Until (optional)</span><input type="date" value={f.end_date} onChange={set("end_date")} className={inputClass} /></label>}
      </div>
      <label className="flex flex-col gap-1.5 text-sm"><span className="font-medium">Note</span><input value={f.note} onChange={set("note")} maxLength={1000} className={inputClass} /></label>
      {error && <p className="text-sm text-danger">{error}</p>}
      <div className="flex items-center gap-2">
        {cost && <button type="button" disabled={pending} className={buttonClass.danger} onClick={() => go(async () => { if (window.confirm(`Remove ${cost.name}?`)) { const r = await deleteCost(cost.id); if (r.ok) onClose(); else setError(r.message ?? ""); } })}><Trash2 size={14} />Remove</button>}
        <div className="flex-1" />
        <button type="button" onClick={onClose} className={buttonClass.ghost}>Cancel</button>
        <button type="button" disabled={pending} onClick={save} className={buttonClass.primary}>Save</button>
      </div>
    </Dialog>
  );
}

export function CashForm() {
  const [open, setOpen] = useState<"balance" | "planned" | null>(null);
  const [f, setF] = useState({ date: new Date().toISOString().slice(0, 10), kind: "out", amount: "", account: "", description: "" });
  const [error, setError] = useState("");
  const [pending, go] = useTransition();
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const save = () => go(async () => {
    const r = await saveCash({ date: f.date, kind: open === "balance" ? "balance" : (f.kind as "in" | "out"), amount: num(f.amount), account: f.account, description: open === "balance" ? "Bank balance" : f.description });
    if (r.ok) { setOpen(null); setF({ ...f, amount: "", description: "" }); } else setError(r.message ?? "Not saved.");
  });
  return (
    <div className="flex flex-wrap gap-2">
      <button type="button" onClick={() => setOpen("balance")} className={buttonClass.primary}><Plus size={15} />Update bank balance</button>
      <button type="button" onClick={() => setOpen("planned")} className={buttonClass.secondary}><Plus size={15} />Planned payment</button>
      {open && (
        <Dialog title={open === "balance" ? "Bank balance" : "Planned payment"} onClose={() => setOpen(null)}>
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1.5 text-sm"><span className="font-medium">Date</span><input type="date" value={f.date} onChange={set("date")} className={inputClass} /></label>
            <label className="flex flex-col gap-1.5 text-sm"><span className="font-medium">Amount (€)</span><input inputMode="decimal" value={f.amount} onChange={set("amount")} className={inputClass} /></label>
            {open === "planned" && <label className="flex flex-col gap-1.5 text-sm"><span className="font-medium">Direction</span>
              <select value={f.kind} onChange={set("kind")} className={inputClass}><option value="out">Outgoing</option><option value="in">Incoming</option></select></label>}
            <label className="flex flex-col gap-1.5 text-sm"><span className="font-medium">Account</span><input value={f.account} onChange={set("account")} maxLength={80} placeholder="Main" className={inputClass} /></label>
          </div>
          {open === "planned" && <label className="flex flex-col gap-1.5 text-sm"><span className="font-medium">What</span><input value={f.description} onChange={set("description")} maxLength={300} placeholder="e.g. Supplier deposit restock" className={inputClass} /></label>}
          {open === "balance" && <p className="text-xs text-ink-2">The forecast starts from the latest balance per account.</p>}
          {error && <p className="text-sm text-danger">{error}</p>}
          <div className="flex justify-end gap-2"><button type="button" onClick={() => setOpen(null)} className={buttonClass.ghost}>Cancel</button>
            <button type="button" disabled={pending} onClick={save} className={buttonClass.primary}>Save</button></div>
        </Dialog>
      )}
    </div>
  );
}

export function DeleteCash({ id }: { id: string }) {
  const [pending, go] = useTransition();
  return <button type="button" disabled={pending} onClick={() => go(async () => { if (window.confirm("Remove this planned payment?")) await deleteCash(id); })} className={buttonClass.ghost} aria-label="Remove"><Trash2 size={14} /></button>;
}
