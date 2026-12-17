"use client";

import { useRouter } from "next/navigation";
import { useOptimistic, useTransition } from "react";
import { Check } from "lucide-react";
import { setCreativeStage } from "../actions";
import { cn } from "@/components/ui/primitives";
import { STAGES } from "@/lib/creative-meta";
import type { Creative } from "@/lib/types";

/** The pipeline as a stepper: shows where the creative is and moves it with one click. */
export function StagePicker({ id, number, stage, canEdit }: { id: string; number: number; stage: Creative["stage"]; canEdit: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [current, set] = useOptimistic(stage);
  const idx = STAGES.findIndex((s) => s.id === current);

  return (
    <ol aria-label="Stage" className="flex flex-wrap items-center gap-1 rounded-lg border border-line p-1">
      {STAGES.map((s, i) => (
        <li key={s.id}>
          <button type="button" disabled={!canEdit || pending || s.id === current} aria-current={s.id === current ? "step" : undefined}
            onClick={() => start(async () => { set(s.id); await setCreativeStage(id, s.id, number); router.refresh(); })}
            className={cn("flex items-center gap-1 rounded-md px-2.5 py-1 text-xs",
              s.id === current ? "bg-brand font-medium text-on-brand" : i < idx ? "text-brand" : "text-ink-2",
              canEdit && s.id !== current && "hover:bg-bg-muted")}>
            {i < idx && <Check size={12} aria-hidden="true" />}{s.label}
          </button>
        </li>
      ))}
    </ol>
  );
}
