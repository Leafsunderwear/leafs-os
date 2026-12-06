"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { createWikiPage } from "./actions";
import { buttonClass, cn } from "@/components/ui/primitives";

/** Creates a page in one click when there is one space to write in; otherwise asks which space first. */
export function NewPageButton({ spaces, compact, parentId, label = "New page" }: {
  spaces: { id: string | null; name: string }[]; compact?: boolean; parentId?: string; label?: string;
}) {
  const [choosing, setChoosing] = useState(false);
  const button = compact
    ? "inline-flex h-7 w-7 items-center justify-center rounded-md text-ink-2 hover:bg-bg-muted hover:text-ink"
    : buttonClass.secondary;

  if (parentId || spaces.length === 1) {
    return (
      <form action={createWikiPage}>
        {parentId && <input type="hidden" name="parent_id" value={parentId} />}
        {!parentId && <input type="hidden" name="department_id" value={spaces[0].id ?? ""} />}
        <button type="submit" className={button} aria-label={compact ? label : undefined} title={compact ? label : undefined}>
          <Plus size={compact ? 15 : 14} />{!compact && label}
        </button>
      </form>
    );
  }
  return (
    <div className="relative">
      <button type="button" onClick={() => setChoosing((c) => !c)} aria-expanded={choosing} className={button}
        aria-label={compact ? label : undefined} title={compact ? label : undefined}>
        <Plus size={compact ? 15 : 14} />{!compact && label}
      </button>
      {choosing && (
        <div className={cn("absolute z-20 mt-1 flex w-52 flex-col rounded-lg border border-line bg-bg p-1 shadow-lg", compact ? "right-0" : "left-0")}>
          <span className="px-2.5 py-1.5 text-xs text-ink-2">Create in</span>
          {spaces.map((s) => (
            <form key={s.id ?? "company"} action={createWikiPage}>
              <input type="hidden" name="department_id" value={s.id ?? ""} />
              <button type="submit" className="w-full rounded-md px-2.5 py-1.5 text-left text-sm hover:bg-bg-muted">{s.name}</button>
            </form>
          ))}
        </div>
      )}
    </div>
  );
}
