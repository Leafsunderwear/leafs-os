"use client";

import { useState, useTransition } from "react";
import { Settings2, X } from "lucide-react";
import { updateBoard } from "../actions";
import { GROUP_COLORS } from "./table-view";
import { buttonClass, cn, inputClass } from "@/components/ui/primitives";
import type { Project } from "@/lib/types";

/** Name, description, folder and color of a board. */
export function BoardSettings({ project }: { project: Project }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(project.name);
  const [description, setDescription] = useState(project.description ?? "");
  const [folder, setFolder] = useState(project.folder ?? "");
  const [color, setColor] = useState(project.color ?? "#005c28");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  if (!open) return <button type="button" onClick={() => setOpen(true)} className={buttonClass.secondary}><Settings2 size={15} />Settings</button>;
  const save = () => start(async () => {
    const r = await updateBoard(project.id, project.key, { name, description: description || null, folder: folder || null, color });
    if (r.ok) setOpen(false); else setError(r.message ?? "Not saved.");
  });
  return (
    <div role="dialog" aria-modal="true" aria-label="Board settings" className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setOpen(false)}>
      <div className="flex w-full max-w-md flex-col gap-4 rounded-lg border border-line bg-bg p-5 shadow-lg" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h2 className="text-[15px] font-semibold">Board settings</h2>
          <button type="button" onClick={() => setOpen(false)} className={buttonClass.ghost} aria-label="Close"><X size={16} /></button>
        </div>
        <label className="flex flex-col gap-1.5 text-sm"><span className="font-medium">Name</span>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} className={inputClass} /></label>
        <label className="flex flex-col gap-1.5 text-sm"><span className="font-medium">Description</span>
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} maxLength={2000} className={cn(inputClass, "h-auto py-2")} /></label>
        <label className="flex flex-col gap-1.5 text-sm"><span className="font-medium">Folder</span>
          <input value={folder} onChange={(e) => setFolder(e.target.value)} maxLength={60} placeholder="e.g. Launch Q1 — leave empty to file it under its department" className={inputClass} /></label>
        <div className="flex flex-col gap-1.5 text-sm"><span className="font-medium">Color</span>
          <div className="flex flex-wrap gap-2">
            {GROUP_COLORS.map((c) => (
              <button key={c} type="button" aria-label={`Color ${c}`} aria-pressed={c === color} onClick={() => setColor(c)}
                className={cn("h-7 w-7 rounded-full border-2", c === color ? "border-ink" : "border-transparent")} style={{ background: c }} />
            ))}
          </div>
        </div>
        {error && <p className="text-sm text-danger">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => setOpen(false)} className={buttonClass.ghost}>Cancel</button>
          <button type="button" disabled={pending} onClick={save} className={buttonClass.primary}>Save</button>
        </div>
      </div>
    </div>
  );
}
