import Link from "next/link";
import { Info } from "lucide-react";
import { BarList } from "@/components/charts";
import { cn } from "@/components/ui/primitives";
import type { Financials, StatementLine } from "@/lib/financials";
import { fmt } from "@/lib/format";

const CATEGORY: Record<string, string> = { software: "Software", salaries: "Salaries", freelancers: "Freelancers", marketing: "Marketing (other)", fulfilment: "Fulfilment", office: "Office", finance: "Finance & legal", other: "Other" };
const day = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });

function Delta({ cur, prev, less }: { cur: number; prev: number | null; less?: boolean }) {
  if (prev === null) return <span className="text-ink-2">—</span>;
  const diff = cur - prev;
  if (Math.abs(diff) < 0.005) return <span className="text-ink-2">±0</span>;
  const good = less ? diff < 0 : diff > 0;
  const pct = prev !== 0 ? ` (${diff > 0 ? "+" : ""}${Math.round((diff / Math.abs(prev)) * 100)}%)` : "";
  return <span className={good ? "text-positive" : "text-danger"}>{diff > 0 ? "+" : "−"}{fmt(Math.abs(diff), "eur")}{pct}</span>;
}

/** Deductions show as "−€x"; totals and additions keep their own sign (a loss shows as negative). */
const show = (l: StatementLine, v: number) => (l.kind === "less" ? (v ? `−${fmt(Math.abs(v), "eur")}` : fmt(0, "eur")) : fmt(v, "eur"));

function Statement({ title, note, lines, base, baseLabel }: { title: string; note: string; lines: StatementLine[]; base: number; baseLabel: string }) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-col gap-0.5"><h2 className="text-[15px] font-semibold">{title}</h2><span className="text-xs text-ink-2">{note}</span></div>
      <div className="overflow-x-auto rounded-xl border border-line">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="bg-bg-subtle text-xs text-ink-2">
            <tr>
              <th className="px-4 py-2 text-left font-medium">Line</th>
              <th className="px-4 py-2 text-right font-medium">This period</th>
              <th className="px-4 py-2 text-right font-medium">% of {baseLabel}</th>
              <th className="px-4 py-2 text-right font-medium">Previous period</th>
              <th className="px-4 py-2 text-right font-medium">Change</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l) => (
              <tr key={l.key} className={cn("border-t border-line", l.kind === "total" && "bg-bg-subtle/60")}>
                <td className={cn("px-4 py-2.5", l.kind === "total" ? "font-semibold" : "pl-8 text-ink-body")}>
                  <span className="flex items-center gap-1.5" title={l.note}>
                    {l.kind === "less" && <span className="text-ink-2">−</span>}{l.kind === "add" && <span className="text-ink-2">+</span>}
                    {l.label}
                    {l.estimate && <span className="rounded bg-warn-bg px-1 py-px text-[10px] font-medium text-warn-ink">estimate</span>}
                    <Info size={12} className="text-ink-2/60" aria-label={l.note} />
                  </span>
                </td>
                <td className={cn("whitespace-nowrap px-4 py-2.5 text-right tabular-nums", l.kind === "total" && "font-semibold", l.kind === "total" && l.value < 0 && "text-danger")}>{show(l, l.value)}</td>
                <td className="px-4 py-2.5 text-right tabular-nums text-ink-2">{base ? `${((l.value / base) * 100).toFixed(1).replace(".", ",")}%` : "—"}</td>
                <td className="whitespace-nowrap px-4 py-2.5 text-right tabular-nums text-ink-2">{l.previous === null ? "—" : show(l, l.previous)}</td>
                <td className="whitespace-nowrap px-4 py-2.5 text-right tabular-nums text-xs"><Delta cur={l.value} prev={l.previous} less={l.kind === "less"} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/** Data → Revenue & profit: the exact revenue statement from Shopify, then costs and profit. */
export function FinancialsReport({ f, canCosts }: { f: Financials; canCosts: boolean }) {
  if (!f.hasRevenue) {
    return <p className="rounded-xl border border-dashed border-line-strong px-4 py-10 text-center text-ink-2">No sales figures yet. They arrive with the Shopify sync; nothing is estimated or made up.</p>;
  }
  const v = (k: string, lines: StatementLine[] | null) => lines?.find((l) => l.key === k)?.value ?? 0;
  const gross = v("gross", f.revenue);
  const netRevenue = v("revenue", f.profit);
  const tiles = [
    { label: "Total sales", value: fmt(v("total", f.revenue), "eur"), note: "What customers paid, incl. VAT" },
    { label: "Net sales", value: fmt(v("net", f.revenue), "eur"), note: "After discounts and returns, excl. VAT" },
    { label: "Orders", value: fmt(f.totals.orders, "int"), note: `${fmt(f.totals.newOrders, "int")} from new customers` },
    { label: "Net order value", value: fmt(f.totals.aovNet, "eur"), note: "Net sales + shipping per order" },
    ...(f.profit ? [
      { label: "Total costs", value: fmt(["cogs", "fees", "fulfilment", "ads", "fixed"].reduce((a, k) => a + v(k, f.profit), 0), "eur"), note: "Goods, fees, fulfilment, ads, fixed" },
      { label: "Net profit", value: fmt(v("net", f.profit), "eur"), note: f.totals.marginPct === null ? "—" : `${fmt(f.totals.marginPct, "pct")} of net revenue`, danger: v("net", f.profit) < 0 },
    ] : []),
  ];

  return (
    <div className="flex flex-col gap-8">
      <section aria-label="Totals" className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {tiles.map((t) => (
          <div key={t.label} className="flex flex-col gap-1 rounded-xl border border-line px-4 py-3">
            <span className="text-xs text-ink-2">{t.label}</span>
            <span className={cn("text-[22px] font-semibold tabular-nums tracking-[-0.01em]", "danger" in t && t.danger && "text-danger")}>{t.value}</span>
            <span className="text-[11px] text-ink-2">{t.note}</span>
          </div>
        ))}
      </section>

      <Statement title="Revenue" note={`Last ${f.range} days, per order date · Shopify sales report · amounts excl. VAT unless stated`} lines={f.revenue} base={gross} baseLabel="gross" />

      {canCosts && f.profit ? (
        <>
          {!f.profitConfigured && (
            <Link href="/finance?tab=settings" className="flex items-center gap-2 rounded-xl border border-warn-line bg-warn-bg px-4 py-3 text-sm text-warn-ink">
              Unit costs are not set yet, so cost of goods, fees and fulfilment show €0. Add them in Finance → Settings →
            </Link>
          )}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <Statement title="Costs & profit" note="Lines marked estimate use the unit costs in Finance; ad spend and fixed costs are exact." lines={f.profit} base={netRevenue} baseLabel="net revenue" />
            <section className="flex flex-col gap-3">
              <div className="flex flex-col gap-0.5"><h2 className="text-[15px] font-semibold">Fixed costs by category</h2><span className="text-xs text-ink-2">This period · from Finance</span></div>
              <div className="rounded-xl border border-line p-4">
                <BarList items={f.fixedByCategory.map((c) => ({ name: CATEGORY[c.category], value: c.amount }))} format="eur" empty="No fixed costs entered in Finance yet." />
              </div>
            </section>
          </div>
        </>
      ) : !canCosts ? <p className="text-sm text-ink-2">Costs and profit are visible to people with Finance access.</p> : null}

      <section className="flex flex-col gap-3">
        <div className="flex flex-col gap-0.5"><h2 className="text-[15px] font-semibold">Per day</h2><span className="text-xs text-ink-2">Newest first. Every number per day, so you can check it against Shopify and Meta.</span></div>
        <div className="max-h-[560px] overflow-auto rounded-xl border border-line">
          <table className="w-full min-w-[1100px] text-xs">
            <thead className="sticky top-0 z-10 bg-bg-subtle text-ink-2">
              <tr>
                {["Day", "Orders", "Gross", "Discounts", "Returns", "Net sales", "Shipping", "VAT", "Total sales", "Ad spend", ...(canCosts && f.profit ? ["Goods", "Fees", "Fulfilment", "Fixed", "Profit"] : [])].map((h, i) => (
                  <th key={h} className={cn("whitespace-nowrap px-3 py-2 font-medium", i === 0 ? "text-left" : "text-right")}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {f.days.map((d) => (
                <tr key={d.date} className="border-t border-line hover:bg-bg-subtle">
                  <td className="whitespace-nowrap px-3 py-1.5">{day(d.date)}</td>
                  {[d.orders].map((x, i) => <td key={i} className="px-3 py-1.5 text-right tabular-nums">{fmt(x, "int")}</td>)}
                  {[d.gross, -d.discounts, -d.returns, d.net, d.shipping, d.taxes].map((x, i) => <td key={i} className={cn("px-3 py-1.5 text-right tabular-nums", x === 0 ? "text-ink-2/60" : "text-ink-body")}>{fmt(x, "eur")}</td>)}
                  <td className="px-3 py-1.5 text-right font-medium tabular-nums">{fmt(d.total, "eur")}</td>
                  <td className={cn("px-3 py-1.5 text-right tabular-nums", d.ads === 0 ? "text-ink-2/60" : "text-ink-body")}>{fmt(d.ads, "eur")}</td>
                  {canCosts && f.profit && <>
                    {[d.cogs, d.fees, d.fulfilment, d.fixed].map((x, i) => <td key={i} className={cn("px-3 py-1.5 text-right tabular-nums", x === 0 ? "text-ink-2/60" : "text-ink-body")}>{fmt(x, "eur")}</td>)}
                    <td className={cn("px-3 py-1.5 text-right font-medium tabular-nums", d.profit < 0 ? "text-danger" : "text-positive")}>{fmt(d.profit, "eur")}</td>
                  </>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
