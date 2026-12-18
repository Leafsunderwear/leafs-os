import Link from "next/link";
import { cn } from "@/components/ui/primitives";
import type { Access } from "@/lib/permissions";

export type OpsSection = "hubs" | "wiki" | "assets" | "onboardings" | "tools";

/**
 * Operations is the company hub (feedback 16 Dec): department hubs, the Wiki, the Asset Library,
 * onboardings and tools share this one bar, so it is always clear where you are.
 */
export function OpsNav({ active, access, title, intro }: { active: OpsSection; access: Access; title?: string; intro?: string }) {
  const ops = access.canAny(["ops.read", "ops.write"]);
  const items: { id: OpsSection; label: string; href: string; show: boolean }[] = [
    { id: "hubs", label: "Departments", href: "/operations", show: true },
    // Company Wiki and Asset Library: for company-wide rights. Department roles (video editor, CS) only see their own hub.
    { id: "wiki", label: "Wiki", href: "/wiki", show: ops || access.can("wiki.read") },
    { id: "assets", label: "Assets", href: "/assets", show: ops || access.can("assets.read") || access.canAnywhere("assets.read_media") },
    { id: "onboardings", label: "Onboardings", href: "/operations?tab=onboardings", show: ops },
    { id: "tools", label: "Tools & access", href: "/operations?tab=tools", show: ops },
  ];
  return (
    <div className="flex flex-col gap-4">
      {title && (
        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-semibold uppercase tracking-[0.08em] text-ink-2">Operations</span>
          <h1 className="text-[26px] font-semibold tracking-[-0.02em]">{title}</h1>
          {intro && <p className="max-w-3xl text-ink-2">{intro}</p>}
        </div>
      )}
      <nav aria-label="Operations" className="flex flex-wrap gap-1 border-b border-line">
        {items.filter((i) => i.show).map((i) => (
          <Link key={i.id} href={i.href} aria-current={active === i.id ? "page" : undefined}
            className={cn("-mb-px border-b-2 px-3 py-2 text-sm", active === i.id ? "border-brand font-medium text-ink" : "border-transparent text-ink-2 hover:text-ink")}>
            {i.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
