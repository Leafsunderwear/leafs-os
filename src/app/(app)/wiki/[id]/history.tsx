"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { restoreWikiVersion } from "../actions";
import { Markdown } from "@/components/markdown";
import { personName } from "@/components/people";
import { cn, relativeTime } from "@/components/ui/primitives";
import type { WikiVersion } from "@/lib/types";

export function History({ pageId, versions, canRestore }: { pageId: string; versions: WikiVersion[]; canRestore: boolean }) {
  const [selected, setSelected] = useState<string | null>(versions[0]?.id ?? null);
  const [message, setMessage] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  const v = versions.find((x) => x.id === selected);

  if (!versions.length) {
    return <p className="rounded-lg border border-line bg-bg-subtle px-4 py-3 text-sm text-ink-2">No earlier versions yet. A version is kept each time someone else edits, or when you return after ten minutes.</p>;
  }
  return (
    <section aria-label="Page history" className="grid grid-cols-1 gap-4 rounded-lg border border-line bg-bg-subtle p-4 md:grid-cols-[220px_minmax(0,1fr)]">
      <ol className="flex flex-col gap-1">
        {versions.map((x) => (
          <li key={x.id}>
            <button type="button" onClick={() => setSelected(x.id)} aria-pressed={selected === x.id}
              className={cn("flex w-full flex-col rounded-md px-2.5 py-1.5 text-left text-sm", selected === x.id ? "bg-bg shadow-sm" : "hover:bg-bg")}>
              <span>{relativeTime(x.created_at)}</span>
              <span className="text-xs text-ink-2">{x.editor ? personName(x.editor) : "Someone"}</span>
            </button>
          </li>
        ))}
      </ol>
      {v && (
        <div className="flex min-w-0 flex-col gap-3 rounded-md border border-line bg-bg p-4">
          <div className="flex items-center justify-between gap-3">
            <span className="font-medium">{v.title}</span>
            {canRestore && (
              <button type="button" disabled={pending} className="text-sm font-medium text-brand hover:underline"
                onClick={() => start(async () => { const r = await restoreWikiVersion(pageId, v.id); setMessage(r.message); if (r.ok) router.refresh(); })}>
                Restore this version
              </button>
            )}
          </div>
          {message && <p role="status" className="text-xs text-ink-2">{message}</p>}
          <div className="max-h-[420px] overflow-y-auto"><Markdown className="text-sm">{v.body || "_Empty_"}</Markdown></div>
        </div>
      )}
    </section>
  );
}
