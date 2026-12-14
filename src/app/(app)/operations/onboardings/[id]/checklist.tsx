"use client";

import { useEffect, useState, useTransition } from "react";
import { Check, ExternalLink } from "lucide-react";
import { completeOnboarding, tickStep } from "../../actions";
import { buttonClass, cn } from "@/components/ui/primitives";

type Step = { id: string; title: string; detail: string | null; link: string | null; done: boolean };

export function Checklist({ onboardingId, sections, canTick, canComplete, completed }: {
  onboardingId: string; sections: { name: string; steps: Step[] }[]; canTick: boolean; canComplete: boolean; completed: boolean;
}) {
  const [state, setState] = useState(sections);
  useEffect(() => setState(sections), [sections]);
  const [error, setError] = useState("");
  const [, go] = useTransition();
  const all = state.flatMap((s) => s.steps);
  const done = all.filter((s) => s.done).length;
  const pct = all.length ? Math.round((done / all.length) * 100) : 0;

  const toggle = (id: string, value: boolean) => {
    setState((s) => s.map((sec) => ({ ...sec, steps: sec.steps.map((x) => (x.id === id ? { ...x, done: value } : x)) })));
    go(async () => { const r = await tickStep(onboardingId, id, value); setError(r.ok ? "" : r.message ?? "Not saved."); });
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-3">
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-bg-muted" role="img" aria-label={`${pct}% done`}><div className="h-full bg-brand transition-all" style={{ width: `${pct}%` }} /></div>
        <span className="text-sm tabular-nums text-ink-2">{done} of {all.length} done</span>
      </div>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      {state.map((sec) => (
        <section key={sec.name} className="flex flex-col gap-2">
          <h2 className="text-[15px] font-semibold">{sec.name}</h2>
          <ul className="flex flex-col divide-y divide-line rounded-lg border border-line">
            {sec.steps.map((s) => (
              <li key={s.id} className="flex items-start gap-3 px-4 py-3">
                <button type="button" disabled={!canTick} onClick={() => toggle(s.id, !s.done)} aria-pressed={s.done} aria-label={`${s.done ? "Mark not done" : "Mark done"}: ${s.title}`}
                  className={cn("mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border", s.done ? "border-brand bg-brand text-on-brand" : "border-line-strong bg-bg enabled:hover:border-brand")}>
                  {s.done && <Check size={13} strokeWidth={3} />}
                </button>
                <div className="flex flex-col gap-0.5">
                  <span className={cn("text-sm", s.done && "text-ink-2 line-through")}>{s.title}</span>
                  {s.detail && <span className="text-xs text-ink-2">{s.detail}</span>}
                  {s.link && <a href={s.link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-medium text-brand">Open <ExternalLink size={11} /></a>}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {canComplete && (
        <div>
          <button type="button" className={completed ? buttonClass.secondary : buttonClass.primary}
            onClick={() => go(async () => { await completeOnboarding(onboardingId, !completed); })}>
            {completed ? "Reopen onboarding" : "Mark onboarding complete"}
          </button>
        </div>
      )}
    </div>
  );
}
