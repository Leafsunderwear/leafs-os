"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Plus, X } from "lucide-react";
import { saveTemplate, startOnboarding } from "./actions";
import { buttonClass, cn, inputClass } from "@/components/ui/primitives";
import type { OnboardingTemplate } from "@/lib/operations";
import type { Person } from "@/lib/types";

function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="flex max-h-[90vh] w-full max-w-md flex-col gap-4 overflow-y-auto rounded-lg border border-line bg-bg p-5 shadow-lg" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h2 className="text-[15px] font-semibold">{title}</h2>
          <button type="button" onClick={onClose} className={buttonClass.ghost} aria-label="Close"><X size={16} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}
export { Dialog };

export function StartOnboarding({ templates, people }: { templates: OnboardingTemplate[]; people: Person[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [tpl, setTpl] = useState(templates[0]?.id ?? "");
  const [person, setPerson] = useState("");
  const [name, setName] = useState("");
  const [buddy, setBuddy] = useState("");
  const [start, setStart] = useState(new Date().toISOString().slice(0, 10));
  const [error, setError] = useState("");
  const [pending, go] = useTransition();
  if (!open) return <button type="button" onClick={() => setOpen(true)} className={buttonClass.primary}><Plus size={15} />Start onboarding</button>;
  const submit = () => go(async () => {
    const r = await startOnboarding({ template_id: tpl, person_id: person || null, person_name: person ? "" : name, buddy_id: buddy || null, start_date: start });
    if (!r.ok) { setError(r.message ?? "Not saved."); return; }
    router.push(`/operations/onboardings/${r.id}`);
  });
  return (
    <Dialog title="Start an onboarding" onClose={() => setOpen(false)}>
      <label className="flex flex-col gap-1.5 text-sm"><span className="font-medium">Onboarding</span>
        <select value={tpl} onChange={(e) => setTpl(e.target.value)} className={inputClass}>{templates.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}</select></label>
      <label className="flex flex-col gap-1.5 text-sm"><span className="font-medium">Who</span>
        <select value={person} onChange={(e) => setPerson(e.target.value)} className={inputClass}>
          <option value="">Someone without an account yet…</option>
          {people.map((p) => <option key={p.id} value={p.id}>{p.full_name ?? p.email}</option>)}
        </select></label>
      {!person && <label className="flex flex-col gap-1.5 text-sm"><span className="font-medium">Name</span>
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} className={inputClass} placeholder="e.g. Jordy" />
        <span className="text-xs text-ink-2">Once they have an account, they can tick off their own steps.</span></label>}
      <label className="flex flex-col gap-1.5 text-sm"><span className="font-medium">Buddy</span>
        <select value={buddy} onChange={(e) => setBuddy(e.target.value)} className={inputClass}>
          <option value="">No buddy</option>
          {people.map((p) => <option key={p.id} value={p.id}>{p.full_name ?? p.email}</option>)}
        </select></label>
      <label className="flex flex-col gap-1.5 text-sm"><span className="font-medium">Start date</span>
        <input type="date" value={start} onChange={(e) => setStart(e.target.value)} className={inputClass} /></label>
      {error && <p className="text-sm text-danger">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={() => setOpen(false)} className={buttonClass.ghost}>Cancel</button>
        <button type="button" disabled={pending} onClick={submit} className={buttonClass.primary}>Start</button>
      </div>
    </Dialog>
  );
}

export function NewTemplateButton() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [role, setRole] = useState("");
  const [error, setError] = useState("");
  const [pending, go] = useTransition();
  if (!open) return <button type="button" onClick={() => setOpen(true)} className={buttonClass.secondary}><Plus size={15} />New template</button>;
  const submit = () => go(async () => {
    const r = await saveTemplate(null, { title, role_label: role, description: "" });
    if (!r.ok) { setError(r.message ?? "Not saved."); return; }
    router.push(`/operations/templates/${r.id}`);
  });
  return (
    <Dialog title="New onboarding template" onClose={() => setOpen(false)}>
      <label className="flex flex-col gap-1.5 text-sm"><span className="font-medium">Name</span>
        <input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} className={inputClass} placeholder="e.g. Media buyer onboarding" /></label>
      <label className="flex flex-col gap-1.5 text-sm"><span className="font-medium">For role</span>
        <input value={role} onChange={(e) => setRole(e.target.value)} maxLength={80} className={inputClass} placeholder="e.g. Media Buyer" /></label>
      {error && <p className="text-sm text-danger">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={() => setOpen(false)} className={buttonClass.ghost}>Cancel</button>
        <button type="button" disabled={pending} onClick={submit} className={cn(buttonClass.primary)}>Create and add steps</button>
      </div>
    </Dialog>
  );
}
