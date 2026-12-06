"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { MoreHorizontal } from "lucide-react";
import { archiveWikiPage, setWikiDepartment } from "../actions";

export function PageMenu({ id, departmentId, spaces, isTop }: {
  id: string; departmentId: string | null; spaces: { id: string | null; name: string }[]; isTop: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();

  return (
    <div className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label="More actions"
        className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-line-strong text-ink-2 hover:text-ink">
        <MoreHorizontal size={16} />
      </button>
      {open && (
        <div className="absolute right-0 z-20 mt-1 flex w-60 flex-col gap-1 rounded-lg border border-line bg-bg p-2 shadow-lg">
          {isTop && spaces.length > 1 && (
            <label className="flex flex-col gap-1 px-1 py-1 text-xs text-ink-2">
              Visible to
              <select
                defaultValue={departmentId ?? ""}
                disabled={pending}
                onChange={(e) => start(async () => {
                  const r = await setWikiDepartment(id, e.target.value || null);
                  setMessage(r.ok ? "Moved." : r.message);
                  if (r.ok) router.refresh();
                })}
                className="h-8 rounded-md border border-line-strong bg-bg px-2 text-sm text-ink"
              >
                {spaces.map((s) => <option key={s.id ?? "c"} value={s.id ?? ""}>{s.id ? `${s.name} only` : "Whole company"}</option>)}
              </select>
            </label>
          )}
          {message && <p className="px-1 text-xs text-ink-2">{message}</p>}
          <button type="button" disabled={pending}
            onClick={() => { if (confirm("Archive this page and the pages inside it? An admin can bring it back.")) start(async () => { await archiveWikiPage(id); }); }}
            className="rounded-md px-2 py-1.5 text-left text-sm text-danger hover:bg-bg-muted">
            Archive page
          </button>
        </div>
      )}
    </div>
  );
}
