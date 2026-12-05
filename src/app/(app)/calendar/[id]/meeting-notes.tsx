"use client";

import { useState, useTransition } from "react";
import { saveNotes } from "../actions";
import { buttonClass, cn, inputClass } from "@/components/ui/primitives";

export function MeetingNotes({ eventId, agenda, notes, canEdit }: { eventId: string; agenda: string; notes: string; canEdit: boolean }) {
  const [a, setA] = useState(agenda);
  const [n, setN] = useState(notes);
  const [pending, start] = useTransition();
  const [saved, setSaved] = useState("");
  const dirty = a !== agenda || n !== notes;

  return (
    <section className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <label className="flex flex-col gap-1.5">
          <span className="text-[13px] font-semibold">Agenda</span>
          <textarea value={a} onChange={(e) => setA(e.target.value)} readOnly={!canEdit} rows={8} placeholder="What do we need to cover?"
            className={cn(inputClass, "h-auto py-2 leading-relaxed")} />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-[13px] font-semibold">Notes</span>
          <textarea value={n} onChange={(e) => setN(e.target.value)} readOnly={!canEdit} rows={8} placeholder="Decisions and what was said"
            className={cn(inputClass, "h-auto py-2 leading-relaxed")} />
        </label>
      </div>
      {canEdit && (
        <div className="flex items-center gap-3">
          <button type="button" disabled={!dirty || pending} className={buttonClass.primary}
            onClick={() => start(async () => { const r = await saveNotes(eventId, a, n); setSaved(r.ok ? "Saved." : "Not saved."); })}>
            {pending ? "Saving…" : "Save notes"}
          </button>
          {saved && !dirty && <span role="status" className="text-sm text-ink-2">{saved}</span>}
          <span className="text-xs text-ink-2">Visible to everyone who can see this meeting.</span>
        </div>
      )}
    </section>
  );
}
