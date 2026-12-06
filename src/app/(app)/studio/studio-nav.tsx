"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Sparkles } from "lucide-react";
import { cn } from "@/components/ui/primitives";

const TABS = [
  { href: "/studio", label: "Create", match: (p: string) => p === "/studio" || p.startsWith("/studio/new") || p.startsWith("/studio/create") || p.startsWith("/studio/category") || p.startsWith("/studio/projects") },
  { href: "/studio/history", label: "My creatives" },
  { href: "/studio/library", label: "Assets" },
  { href: "/studio/products", label: "Products" },
  { href: "/studio/brandbook", label: "Brand rules" },
  { href: "/studio/settings", label: "Connections" },
];

export function StudioNav() {
  const path = usePathname();
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line">
      <div className="flex items-center gap-2 pb-2.5">
        <Sparkles size={16} className="text-brand" aria-hidden="true" />
        <span className="text-[13px] font-semibold">AI Studio</span>
      </div>
      <nav aria-label="AI Studio" className="flex flex-wrap gap-1">
        {TABS.map((t) => {
          const active = t.match ? t.match(path) : path.startsWith(t.href);
          return (
            <Link key={t.href} href={t.href} aria-current={active ? "page" : undefined}
              className={cn("-mb-px border-b-2 px-3 py-2 text-sm", active ? "border-brand font-medium text-ink" : "border-transparent text-ink-2 hover:text-ink")}>
              {t.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
