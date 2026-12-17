"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Search, X } from "lucide-react";
import { cn, inputClass } from "@/components/ui/primitives";

export interface FilterOption { value: string; label: string }

/** One compact row of filters (search + dropdowns) that stays usable with hundreds of creatives. */
export function FilterBar({ filters }: { filters: { name: string; label: string; options: FilterOption[] }[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [q, setQ] = useState(params.get("q") ?? "");

  const push = (patch: Record<string, string>) => {
    const p = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (!v || v === "all") p.delete(k);
      else p.set(k, v);
    }
    router.replace(`${pathname}?${p.toString()}`, { scroll: false });
  };

  // Search as you type (short pause so the list does not reload on every key).
  useEffect(() => {
    if ((params.get("q") ?? "") === q) return;
    const t = setTimeout(() => push({ q }), 250);
    return () => clearTimeout(t);
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps

  const active = ["q", "focus", ...filters.map((f) => f.name)].filter((k) => params.get(k) && params.get(k) !== "all");

  return (
    <div className="flex flex-wrap items-center gap-2">
      <label className="relative flex min-w-[220px] flex-1 items-center sm:max-w-xs">
        <Search size={14} className="pointer-events-none absolute left-2.5 text-ink-2" aria-hidden="true" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search code or name…" aria-label="Search creatives"
          className={cn(inputClass, "h-9 w-full pl-8 text-[13px]")} />
      </label>
      {filters.map((f) => {
        const value = params.get(f.name) ?? "all";
        return (
          <select key={f.name} aria-label={f.label} value={value} onChange={(e) => push({ [f.name]: e.target.value })}
            className={cn(inputClass, "h-9 w-auto text-[13px]", value !== "all" && "border-brand bg-brand-tint text-brand")}>
            <option value="all">{f.label}: all</option>
            {f.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        );
      })}
      {active.length > 0 && (
        <button type="button" onClick={() => { setQ(""); push(Object.fromEntries(active.map((k) => [k, ""]))); }}
          className="flex h-9 items-center gap-1 rounded-md px-2 text-[13px] text-ink-2 hover:bg-bg-muted hover:text-ink">
          <X size={14} />Clear filters
        </button>
      )}
    </div>
  );
}
