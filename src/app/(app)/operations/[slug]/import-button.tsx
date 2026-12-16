"use client";

import { useState, useTransition } from "react";
import { Download } from "lucide-react";
import { importHubDocs } from "../actions";

export function ImportDocsButton({ slug }: { slug: string }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState("");
  return (
    <span className="flex items-center gap-3">
      {msg && <span role="status" className="text-sm text-ink-2">{msg}</span>}
      <button type="button" disabled={pending}
        onClick={() => start(async () => { const r = await importHubDocs(slug); setMsg(r.message ?? (r.ok ? "Imported." : "Not imported.")); })}
        className="flex items-center gap-1.5 rounded-md bg-brand px-3 py-1.5 text-sm font-medium text-on-brand hover:bg-brand-hover disabled:opacity-60">
        <Download size={14} />{pending ? "Importing…" : "Import into Wiki"}
      </button>
    </span>
  );
}
