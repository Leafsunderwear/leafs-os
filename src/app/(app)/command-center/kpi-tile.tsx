import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, Info, Minus } from "lucide-react";
import { Sparkline } from "@/components/charts";
import { cn } from "@/components/ui/primitives";
import { change, fmt } from "@/lib/format";
import type { Kpi } from "@/lib/command-center";

const SOURCE = { shopify: "Shopify", klaviyo: "Klaviyo", commslayer: "Commslayer", meta: "Meta Ads" };

/** A headline number with its change vs the previous period, a sparkline and its definition. */
export function KpiTile({ k, href, active, range }: { k: Kpi; href: string; active: boolean; range: number }) {
  const c = change(k.value, k.previous, k.format);
  const flat = c?.flat ?? false;
  const good = c && !flat && !k.neutral ? c.up === k.goodWhenUp : null;
  return (
    <Link href={href} scroll={false} aria-current={active ? "true" : undefined}
      className={cn("group relative flex flex-col gap-1.5 rounded-lg border p-4 transition-colors", active ? "border-brand bg-brand-tint/40" : "border-line hover:border-line-strong")}>
      <span className="flex items-center justify-between gap-2 text-xs text-ink-2">
        <span>{k.label}</span>
        <span className="peer flex shrink-0 items-center" tabIndex={0} aria-label={`About ${k.label} (${SOURCE[k.source]})`}><Info size={13} /></span>
        <span role="tooltip" className="pointer-events-none absolute right-2 top-8 z-20 hidden w-64 rounded-md border border-line bg-bg p-2.5 text-xs leading-relaxed text-ink-body shadow-lg peer-hover:block peer-focus:block">{k.definition}</span>
      </span>
      <span className="text-[22px] font-semibold tabular-nums tracking-[-0.01em]">{fmt(k.value, k.format)}</span>
      <span className="flex items-center justify-between gap-2">
        {c ? (
          <span className={cn("flex items-center gap-0.5 text-xs font-medium", flat || good === null ? "text-ink-2" : good ? "text-positive" : "text-danger")}>
            {flat ? <Minus size={13} /> : c.up ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}{c.text}
            <span className="font-normal text-ink-2">&nbsp;vs previous {range}d</span>
          </span>
        ) : <span className="text-xs text-ink-2">No earlier period yet</span>}
      </span>
      <Sparkline series={k.series} className="mt-1" />
    </Link>
  );
}
