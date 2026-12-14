"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ArrowDown, ArrowUp, ExternalLink, Pencil, Plus, Trash2 } from "lucide-react";
import { archiveTemplate, deleteStep, moveStep, saveStep, saveTemplate, type Result } from "../../actions";
import { Dialog } from "../../onboarding-forms";
import { buttonClass, cn, inputClass } from "@/components/ui/primitives";
import type { OnboardingStep, OnboardingTemplate } from "@/lib/operations";

export function TemplateEditor({ template, sections, canWrite }: { template: OnboardingTemplate; sections: { name: string; steps: OnboardingStep[] }[]; canWrite: boolean }) {
  const router = useRouter();
  const [editInfo, setEditInfo] = useState(false);
  const [step, setStep] = useState<OnboardingStep | { section: string } | null>(null);
  const [error, setError] = useState("");
  const [pending, go] = useTransition();
  const run = (fn: () => Promise<Result>) => go(async () => { const r = await fn(); setError(r.ok ? "" : r.message ?? "Not saved."); router.refresh(); });
  const sectionNames = sections.map((s) => s.name);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex max-w-xl flex-col gap-1">
          <h1 className="text-[26px] font-semibold tracking-[-0.02em]">{template.title}</h1>
          <p className="text-sm text-ink-2">{template.role_label ?? "Any role"} · {template.step_count} steps</p>
          {template.description && <p className="text-ink-body">{template.description}</p>}
          {template.source_url && <a href={template.source_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-ink-2 hover:text-ink">Imported from Notion <ExternalLink size={11} /></a>}
        </div>
        {canWrite && <button type="button" onClick={() => setEditInfo(true)} className={buttonClass.secondary}><Pencil size={14} />Edit</button>}
      </div>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}

      {sections.map((sec) => (
        <section key={sec.name} className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <h2 className="text-[15px] font-semibold">{sec.name}</h2>
            {canWrite && <button type="button" onClick={() => setStep({ section: sec.name })} className={buttonClass.ghost}><Plus size={14} />Step</button>}
          </div>
          <ul className="flex flex-col divide-y divide-line rounded-lg border border-line">
            {sec.steps.map((s) => (
              <li key={s.id} className="group flex items-start gap-3 px-4 py-2.5">
                <div className="flex flex-1 flex-col gap-0.5">
                  <span className="text-sm">{s.title}</span>
                  {s.detail && <span className="text-xs text-ink-2">{s.detail}</span>}
                </div>
                {canWrite && (
                  <div className="flex shrink-0 gap-0.5 opacity-60 group-hover:opacity-100">
                    <button type="button" disabled={pending} onClick={() => run(() => moveStep(s.id, -1))} className={buttonClass.ghost} aria-label={`Move up: ${s.title}`}><ArrowUp size={14} /></button>
                    <button type="button" disabled={pending} onClick={() => run(() => moveStep(s.id, 1))} className={buttonClass.ghost} aria-label={`Move down: ${s.title}`}><ArrowDown size={14} /></button>
                    <button type="button" onClick={() => setStep(s)} className={buttonClass.ghost} aria-label={`Edit: ${s.title}`}><Pencil size={14} /></button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
      {canWrite && (
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setStep({ section: sections.length ? "New section" : "Week 1" })} className={buttonClass.secondary}><Plus size={15} />Add step</button>
          <div className="flex-1" />
          <button type="button" onClick={() => { if (window.confirm("Archive this template? Running onboardings keep working.")) run(async () => { const r = await archiveTemplate(template.id); if (r.ok) router.push("/operations"); return r; }); }} className={buttonClass.danger}>Archive template</button>
        </div>
      )}

      {editInfo && <InfoDialog template={template} onClose={() => { setEditInfo(false); router.refresh(); }} />}
      {step && <StepDialog templateId={template.id} step={step} sectionNames={sectionNames} onClose={() => { setStep(null); router.refresh(); }} />}
    </div>
  );
}

function InfoDialog({ template, onClose }: { template: OnboardingTemplate; onClose: () => void }) {
  const [title, setTitle] = useState(template.title);
  const [role, setRole] = useState(template.role_label ?? "");
  const [description, setDescription] = useState(template.description ?? "");
  const [error, setError] = useState("");
  const [pending, go] = useTransition();
  return (
    <Dialog title="Edit template" onClose={onClose}>
      <label className="flex flex-col gap-1.5 text-sm"><span className="font-medium">Name</span><input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} className={inputClass} /></label>
      <label className="flex flex-col gap-1.5 text-sm"><span className="font-medium">For role</span><input value={role} onChange={(e) => setRole(e.target.value)} maxLength={80} className={inputClass} /></label>
      <label className="flex flex-col gap-1.5 text-sm"><span className="font-medium">Introduction</span><textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={4} maxLength={4000} className={cn(inputClass, "h-auto py-2")} /></label>
      {error && <p className="text-sm text-danger">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onClose} className={buttonClass.ghost}>Cancel</button>
        <button type="button" disabled={pending} className={buttonClass.primary}
          onClick={() => go(async () => { const r = await saveTemplate(template.id, { title, role_label: role, description }); if (r.ok) onClose(); else setError(r.message ?? ""); })}>Save</button>
      </div>
    </Dialog>
  );
}

function StepDialog({ templateId, step, sectionNames, onClose }: { templateId: string; step: OnboardingStep | { section: string }; sectionNames: string[]; onClose: () => void }) {
  const existing = "id" in step ? step : null;
  const [section, setSection] = useState(step.section);
  const [title, setTitle] = useState(existing?.title ?? "");
  const [detail, setDetail] = useState(existing?.detail ?? "");
  const [link, setLink] = useState(existing?.link ?? "");
  const [error, setError] = useState("");
  const [pending, go] = useTransition();
  return (
    <Dialog title={existing ? "Edit step" : "Add step"} onClose={onClose}>
      <label className="flex flex-col gap-1.5 text-sm"><span className="font-medium">Section</span>
        <input value={section} onChange={(e) => setSection(e.target.value)} list="ob-sections" maxLength={80} className={inputClass} />
        <datalist id="ob-sections">{sectionNames.map((s) => <option key={s} value={s} />)}</datalist></label>
      <label className="flex flex-col gap-1.5 text-sm"><span className="font-medium">Step</span><input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} maxLength={300} className={inputClass} /></label>
      <label className="flex flex-col gap-1.5 text-sm"><span className="font-medium">Explanation (optional)</span><textarea value={detail} onChange={(e) => setDetail(e.target.value)} rows={3} maxLength={4000} className={cn(inputClass, "h-auto py-2")} /></label>
      <label className="flex flex-col gap-1.5 text-sm"><span className="font-medium">Link (optional)</span><input value={link} onChange={(e) => setLink(e.target.value)} maxLength={1000} className={inputClass} placeholder="https:// or /wiki/…" /></label>
      {error && <p className="text-sm text-danger">{error}</p>}
      <div className="flex items-center gap-2">
        {existing && <button type="button" disabled={pending} className={buttonClass.danger}
          onClick={() => go(async () => { if (window.confirm("Remove this step?")) { const r = await deleteStep(existing.id); if (r.ok) onClose(); else setError(r.message ?? ""); } })}><Trash2 size={14} />Remove</button>}
        <div className="flex-1" />
        <button type="button" onClick={onClose} className={buttonClass.ghost}>Cancel</button>
        <button type="button" disabled={pending} className={buttonClass.primary}
          onClick={() => go(async () => { const r = await saveStep(templateId, existing?.id ?? null, { section, title, detail, link }); if (r.ok) onClose(); else setError(r.message ?? ""); })}>Save</button>
      </div>
    </Dialog>
  );
}
