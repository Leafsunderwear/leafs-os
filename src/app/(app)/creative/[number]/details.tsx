"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { updateCreativeField } from "../actions";
import { Markdown } from "@/components/markdown";
import { personName } from "@/components/people";
import { buttonClass, cn, inputClass } from "@/components/ui/primitives";
import { CHANNEL_LABEL, FORMAT_LABEL, PRODUCT_OPTIONS } from "@/lib/creative-meta";
import type { Creative, Person } from "@/lib/types";

const field = "flex flex-col gap-1 text-xs font-medium text-ink-2";
const control = cn(inputClass, "h-8 text-[13px]");

/** Every field saves on change (selects, dates) or when you leave it (text). */
export function Details({ creative, people, canEdit, campaigns = [] }: { creative: Creative; people: Person[]; canEdit: boolean; campaigns?: { id: string; name: string }[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");

  const save = (name: string, value: string | null) => start(async () => {
    const r = await updateCreativeField(creative.id, creative.number, { field: name, value });
    setError(r.ok ? "" : r.message);
    if (r.ok) router.refresh();
  });

  const text = (name: "live_url", lbl: string, placeholder: string) => (
    <label className={field}>{lbl}
      <input defaultValue={creative[name] ?? ""} disabled={!canEdit} placeholder={placeholder}
        onBlur={(e) => { if ((e.target.value || null) !== creative[name]) save(name, e.target.value); }} className={control} />
    </label>
  );
  const personSelect = (name: "owner_id" | "assignee_id", lbl: string) => (
    <label className={field}>{lbl}
      <select defaultValue={creative[name] ?? ""} disabled={!canEdit} onChange={(e) => save(name, e.target.value)} className={control}>
        <option value="">Nobody</option>
        {people.map((p) => <option key={p.id} value={p.id}>{personName(p)}</option>)}
      </select>
    </label>
  );

  const products = [...new Set([...PRODUCT_OPTIONS, ...(creative.product ? [creative.product] : [])])];
  return (
    <div className="flex flex-col gap-3" aria-busy={pending}>
      <label className={field}>Name (code)
        <input defaultValue={creative.title} disabled={!canEdit} maxLength={300}
          onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== creative.title) save("title", v); }} className={cn(control, "font-mono")} />
      </label>
      <label className={field}>Product
        <select defaultValue={creative.product ?? ""} disabled={!canEdit} onChange={(e) => save("product", e.target.value)} className={control}>
          <option value="">—</option>
          {products.map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className={field}>Format
          <select defaultValue={creative.format} disabled={!canEdit} onChange={(e) => save("format", e.target.value)} className={control}>
            {Object.entries(FORMAT_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
        <label className={field}>Channel
          <select defaultValue={creative.channel} disabled={!canEdit} onChange={(e) => save("channel", e.target.value)} className={control}>
            {Object.entries(CHANNEL_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
        {personSelect("owner_id", "Owner")}
        {personSelect("assignee_id", "Maker")}
      </div>
      <label className={field}>Due
        <input type="date" defaultValue={creative.due_date ?? ""} disabled={!canEdit} onChange={(e) => save("due_date", e.target.value)} className={control} />
      </label>
      {campaigns.length > 0 && (
        <label className={field}>Campaign
          <select defaultValue={creative.campaign_id ?? ""} disabled={!canEdit} onChange={(e) => save("campaign_id", e.target.value)} className={control}>
            <option value="">No campaign</option>
            {campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
      )}
      {text("live_url", "Live ad link", "https://…")}
      {error && <p role="alert" className="text-xs text-danger">{error}</p>}
    </div>
  );
}

export function Brief({ creative, canEdit }: { creative: Creative; canEdit: boolean }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(creative.brief);
  // "Write the brief" in the next-step bar links to #brief: open the editor straight away.
  useEffect(() => {
    const open = () => { if (canEdit && window.location.hash === "#brief") setEditing(true); };
    open();
    window.addEventListener("hashchange", open);
    return () => window.removeEventListener("hashchange", open);
  }, [canEdit]);
  const [pending, start] = useTransition();
  const [error, setError] = useState("");

  const save = () => start(async () => {
    const r = await updateCreativeField(creative.id, creative.number, { field: "brief", value });
    setError(r.ok ? "" : r.message);
    if (r.ok) { setEditing(false); router.refresh(); }
  });

  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h2 className="text-[13px] font-semibold">Brief</h2>
        {canEdit && !editing && <button type="button" onClick={() => setEditing(true)} className="text-xs font-medium text-brand hover:underline">{creative.brief ? "Edit" : "Write brief"}</button>}
      </div>
      {editing ? (
        <div className="flex flex-col gap-2">
          <textarea value={value} onChange={(e) => setValue(e.target.value)} rows={12} autoFocus maxLength={100000} aria-label="Brief (Markdown)"
            placeholder={"**Goal:** …\n\n- 0–3s: hook\n- 3–12s: proof\n- CTA\n\nFormat, length, references…"}
            className="w-full rounded-lg border border-line-strong bg-bg p-3 font-mono text-[13px] leading-relaxed outline-none focus:border-brand" />
          {error && <p role="alert" className="text-xs text-danger">{error}</p>}
          <div className="flex gap-2">
            <button type="button" onClick={save} disabled={pending} className={buttonClass.primary}>{pending ? "Saving…" : "Save brief"}</button>
            <button type="button" onClick={() => { setValue(creative.brief); setEditing(false); }} className={buttonClass.ghost}>Cancel</button>
          </div>
        </div>
      ) : creative.brief.trim() ? (
        <Markdown className="text-sm">{creative.brief}</Markdown>
      ) : (
        <p className="text-sm text-ink-2">No brief yet.</p>
      )}
    </section>
  );
}
