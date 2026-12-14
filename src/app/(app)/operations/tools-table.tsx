"use client";

import { Fragment, useState, useTransition } from "react";
import { ExternalLink, Pencil, Plus, Trash2 } from "lucide-react";
import { deleteTool, saveTool, setToolAccess } from "./actions";
import { Dialog } from "./onboarding-forms";
import { AvatarStack } from "@/components/people";
import { buttonClass, cn, inputClass } from "@/components/ui/primitives";
import type { Tool } from "@/lib/operations";
import type { Person } from "@/lib/types";

const eur = new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR" });

export function ToolsTable({ tools, people, canWrite, monthly }: { tools: Tool[]; people: Person[]; canWrite: boolean; monthly: number }) {
  const [editing, setEditing] = useState<Tool | "new" | null>(null);
  const [access, setAccess] = useState<Tool | null>(null);
  const categories = [...new Set(tools.map((t) => t.category))];
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-2">{tools.length} tools · <span className="font-medium text-ink">{eur.format(monthly)}</span> per month (excl. VAT, where filled in)</p>
        {canWrite && <button type="button" onClick={() => setEditing("new")} className={buttonClass.primary}><Plus size={15} />Add tool</button>}
      </div>
      <div className="overflow-x-auto rounded-lg border border-line">
        <table className="w-full min-w-[900px] text-sm">
          <thead className="bg-bg-subtle text-left text-xs text-ink-2">
            <tr>{["Tool", "Used for", "Owner", "Per month", "Where the login lives", "Access", ""].map((h, i) => <th key={i} className={cn("px-4 py-2 font-medium", h === "Per month" && "text-right")}>{h}</th>)}</tr>
          </thead>
          <tbody>
            {categories.map((cat) => (
              <Fragment key={cat}>
                <tr><td colSpan={7} className="border-t border-line bg-bg-subtle/60 px-4 py-1.5 text-xs font-semibold text-ink-2">{cat}</td></tr>
                {tools.filter((t) => t.category === cat).map((t) => (
                  <tr key={t.id} className="border-t border-line align-top">
                    <td className="px-4 py-2.5 font-medium">
                      {t.url ? <a href={t.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-brand">{t.name}<ExternalLink size={12} className="text-ink-2" /></a> : t.name}
                    </td>
                    <td className="max-w-xs px-4 py-2.5 text-ink-body">{t.used_for ?? "—"}</td>
                    <td className="px-4 py-2.5 text-ink-body">{t.owner ? t.owner.full_name ?? t.owner.email : "—"}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{t.cost_monthly === null ? "—" : eur.format(t.cost_monthly)}</td>
                    <td className="max-w-[220px] px-4 py-2.5 text-ink-body">{t.credentials_location ?? "—"}</td>
                    <td className="px-4 py-2.5">
                      <button type="button" disabled={!canWrite} onClick={() => setAccess(t)} className="inline-flex min-h-7 items-center gap-1.5 rounded px-1 text-xs text-ink-2 enabled:hover:bg-bg-muted" aria-label={`Who has access to ${t.name}`}>
                        {t.access.length ? <AvatarStack people={t.access.map((a) => a.person)} size={22} /> : canWrite ? "Add people" : "—"}
                      </button>
                    </td>
                    <td className="px-2 py-2 text-right">{canWrite && <button type="button" onClick={() => setEditing(t)} className={buttonClass.ghost} aria-label={`Edit ${t.name}`}><Pencil size={14} /></button>}</td>
                  </tr>
                ))}
              </Fragment>
            ))}
            {tools.length === 0 && <tr><td colSpan={7} className="px-4 py-8 text-center text-ink-2">No tools yet.</td></tr>}
          </tbody>
        </table>
      </div>
      {editing && <ToolDialog tool={editing === "new" ? null : editing} people={people} categories={categories} onClose={() => setEditing(null)} />}
      {access && <AccessDialog tool={access} people={people} onClose={() => setAccess(null)} />}
    </div>
  );
}

function ToolDialog({ tool, people, categories, onClose }: { tool: Tool | null; people: Person[]; categories: string[]; onClose: () => void }) {
  const [f, setF] = useState({
    name: tool?.name ?? "", category: tool?.category ?? "", used_for: tool?.used_for ?? "", url: tool?.url ?? "", owner_id: tool?.owner?.id ?? "",
    cost_monthly: tool?.cost_monthly === null || tool?.cost_monthly === undefined ? "" : String(tool.cost_monthly), credentials_location: tool?.credentials_location ?? "", notes: tool?.notes ?? "",
  });
  const [error, setError] = useState("");
  const [pending, go] = useTransition();
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const save = () => go(async () => { const r = await saveTool(tool?.id ?? null, f); if (r.ok) onClose(); else setError(r.message ?? "Not saved."); });
  const remove = () => go(async () => { if (tool && window.confirm(`Remove ${tool.name}?`)) { const r = await deleteTool(tool.id); if (r.ok) onClose(); else setError(r.message ?? ""); } });
  return (
    <Dialog title={tool ? `Edit ${tool.name}` : "Add a tool"} onClose={onClose}>
      <label className="flex flex-col gap-1.5 text-sm"><span className="font-medium">Name</span><input value={f.name} onChange={set("name")} maxLength={80} className={inputClass} /></label>
      <label className="flex flex-col gap-1.5 text-sm"><span className="font-medium">Category</span>
        <input value={f.category} onChange={set("category")} list="tool-cats" maxLength={60} className={inputClass} placeholder="e.g. Marketing" />
        <datalist id="tool-cats">{categories.map((c) => <option key={c} value={c} />)}</datalist></label>
      <label className="flex flex-col gap-1.5 text-sm"><span className="font-medium">Used for</span><input value={f.used_for} onChange={set("used_for")} maxLength={500} className={inputClass} /></label>
      <label className="flex flex-col gap-1.5 text-sm"><span className="font-medium">Web address</span><input value={f.url} onChange={set("url")} maxLength={500} className={inputClass} placeholder="https://" /></label>
      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1.5 text-sm"><span className="font-medium">Owner</span>
          <select value={f.owner_id} onChange={set("owner_id")} className={inputClass}><option value="">Nobody</option>{people.map((p) => <option key={p.id} value={p.id}>{p.full_name ?? p.email}</option>)}</select></label>
        <label className="flex flex-col gap-1.5 text-sm"><span className="font-medium">Cost per month (€)</span><input inputMode="decimal" value={f.cost_monthly} onChange={set("cost_monthly")} className={inputClass} /></label>
      </div>
      <label className="flex flex-col gap-1.5 text-sm"><span className="font-medium">Where the login lives</span>
        <input value={f.credentials_location} onChange={set("credentials_location")} maxLength={200} className={inputClass} placeholder="e.g. 1Password › Marketing vault" />
        <span className="text-xs text-ink-2">Never the password itself.</span></label>
      <label className="flex flex-col gap-1.5 text-sm"><span className="font-medium">Notes</span><textarea value={f.notes} onChange={set("notes")} rows={2} maxLength={2000} className={cn(inputClass, "h-auto py-2")} /></label>
      {error && <p className="text-sm text-danger">{error}</p>}
      <div className="flex items-center gap-2">
        {tool && <button type="button" onClick={remove} disabled={pending} className={buttonClass.danger}><Trash2 size={14} />Remove</button>}
        <div className="flex-1" />
        <button type="button" onClick={onClose} className={buttonClass.ghost}>Cancel</button>
        <button type="button" onClick={save} disabled={pending} className={buttonClass.primary}>Save</button>
      </div>
    </Dialog>
  );
}

function AccessDialog({ tool, people, onClose }: { tool: Tool; people: Person[]; onClose: () => void }) {
  const [levels, setLevels] = useState(new Map(tool.access.map((a) => [a.person.id, a.level as string])));
  const [, go] = useTransition();
  const change = (id: string, level: string) => {
    const next = new Map(levels);
    if (level) next.set(id, level); else next.delete(id);
    setLevels(next);
    go(async () => { await setToolAccess(tool.id, id, (level || null) as "admin" | "user" | "viewer" | null); });
  };
  return (
    <Dialog title={`Who has access to ${tool.name}`} onClose={onClose}>
      <p className="text-xs text-ink-2">A record of who can log in, so access can be removed when someone leaves. It does not change anything in {tool.name} itself.</p>
      <ul className="flex flex-col divide-y divide-line">
        {people.map((p) => (
          <li key={p.id} className="flex items-center justify-between gap-3 py-2 text-sm">
            <span>{p.full_name ?? p.email}</span>
            <select value={levels.get(p.id) ?? ""} onChange={(e) => change(p.id, e.target.value)} className="h-8 rounded-md border border-line-strong bg-bg px-2 text-xs" aria-label={`Access for ${p.full_name ?? p.email}`}>
              <option value="">No access</option><option value="admin">Admin</option><option value="user">User</option><option value="viewer">Viewer</option>
            </select>
          </li>
        ))}
      </ul>
      <div className="flex justify-end"><button type="button" onClick={onClose} className={buttonClass.primary}>Done</button></div>
    </Dialog>
  );
}
