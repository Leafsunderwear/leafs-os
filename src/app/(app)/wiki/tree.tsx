"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { ChevronRight, FileText } from "lucide-react";
import { cn } from "@/components/ui/primitives";
import type { WikiPageSummary } from "@/lib/types";

/** Page tree grouped by space (company or department). Branches remember whether they are open. */
export function WikiTree({ pages, spaces }: { pages: WikiPageSummary[]; spaces: { id: string | null; name: string }[] }) {
  const pathname = usePathname();
  const activeId = pathname.split("/")[2] ?? null;
  const [open, setOpen] = useState<Record<string, boolean>>({});

  // Open the branch that leads to the current page.
  useEffect(() => {
    if (!activeId) return;
    const byId = new Map(pages.map((p) => [p.id, p]));
    const chain: Record<string, boolean> = { [activeId]: true };
    let cur = byId.get(activeId);
    while (cur?.parent_id) { chain[cur.parent_id] = true; cur = byId.get(cur.parent_id); }
    setOpen((o) => ({ ...o, ...chain }));
  }, [activeId, pages]);

  const children = (parent: string | null, space: string | null) =>
    pages.filter((p) => p.parent_id === parent && (parent !== null || p.department_id === space));

  const render = (p: WikiPageSummary, depth: number): React.ReactNode => {
    const kids = pages.filter((c) => c.parent_id === p.id);
    const isOpen = open[p.id];
    return (
      <li key={p.id}>
        <div className={cn("group flex items-center rounded-md", activeId === p.id ? "bg-brand-tint text-brand" : "hover:bg-bg-muted")} style={{ paddingLeft: depth * 14 }}>
          {kids.length ? (
            <button type="button" aria-label={isOpen ? `Collapse ${p.title}` : `Expand ${p.title}`} aria-expanded={!!isOpen}
              onClick={() => setOpen((o) => ({ ...o, [p.id]: !o[p.id] }))}
              className="flex h-7 w-6 shrink-0 items-center justify-center text-ink-2 hover:text-ink">
              <ChevronRight size={14} className={cn("transition-transform", isOpen && "rotate-90")} />
            </button>
          ) : (
            <span className="flex h-7 w-6 shrink-0 items-center justify-center text-ink-2/70"><FileText size={13} /></span>
          )}
          <Link href={`/wiki/${p.id}`} aria-current={activeId === p.id ? "page" : undefined} className="min-w-0 flex-1 truncate py-1 pr-2 text-[13px]">
            {p.title}
          </Link>
        </div>
        {kids.length > 0 && isOpen && <ul>{kids.map((k) => render(k, depth + 1))}</ul>}
      </li>
    );
  };

  return (
    <nav aria-label="Wiki pages" className="flex flex-col gap-4">
      {spaces.map((s) => {
        const roots = children(null, s.id);
        if (!roots.length) return null;
        return (
          <div key={s.id ?? "company"} className="flex flex-col gap-1">
            <span className="px-2 text-xs font-medium text-ink-2">{s.name}</span>
            <ul>{roots.map((p) => render(p, 0))}</ul>
          </div>
        );
      })}
    </nav>
  );
}
