import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AlertTriangle, ExternalLink } from "lucide-react";
import { AssumptionsForm, CashForm, CostsTable, DeleteCash } from "./forms";
import { BalanceLine, DivergingBars } from "@/components/finance-charts";
import { cn } from "@/components/ui/primitives";
import { isPreview } from "@/lib/env";
import { cashForecast, getFinance, getPnl, sumPnl } from "@/lib/finance";
import { fmt } from "@/lib/format";
import { getSession } from "@/lib/session";

export const metadata: Metadata = { title: "Finance" };

const TABS = [{ id: "pnl", label: "P&L" }, { id: "cash", label: "Cashflow" }, { id: "costs", label: "Costs" }, { id: "settings", label: "Unit costs & links" }] as const;
type Tab = (typeof TABS)[number]["id"];
const RANGES = [7, 30, 90];

export default async function FinancePage({ searchParams }: { searchParams: Promise<{ tab?: string; range?: string }> }) {
  const session = await getSession();
  if (!session.access.canAny(["finance.read", "finance.write"])) redirect("/home");
  const canWrite = session.access.canAnywhere("finance.write") && !isPreview;
  const sp = await searchParams;
  const tab: Tab = TABS.some((t) => t.id === sp.tab) ? (sp.tab as Tab) : "pnl";
  const range = RANGES.includes(Number(sp.range)) ? Number(sp.range) : 30;
  const { assumptions, configured, costs, cash } = await getFinance();

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1.5">
        <h1 className="text-[26px] font-semibold tracking-[-0.02em]">Finance</h1>
        <p className="text-ink-2">Daily profit and loss from live Shopify and Meta figures, your costs, and a cash forecast. Visible to founders only.</p>
      </div>
      <nav aria-label="Sections" className="flex flex-wrap gap-1 border-b border-line">
        {TABS.map((t) => (
          <Link key={t.id} href={`/finance?tab=${t.id}`} aria-current={tab === t.id ? "page" : undefined}
            className={cn("-mb-px border-b-2 px-3 py-2 text-sm", tab === t.id ? "border-brand font-medium text-ink" : "border-transparent text-ink-2 hover:text-ink")}>{t.label}</Link>
        ))}
      </nav>
      {tab === "pnl" && <Pnl range={range} assumptions={assumptions} configured={configured} costs={costs} />}
      {tab === "cash" && <Cash cash={cash} costs={costs} canWrite={canWrite} />}
      {tab === "costs" && <CostsTable costs={costs} canWrite={canWrite} />}
      {tab === "settings" && <AssumptionsForm assumptions={assumptions} canWrite={canWrite} />}
    </div>
  );
}

async function Pnl({ range, assumptions, configured, costs }: { range: number; assumptions: Awaited<ReturnType<typeof getFinance>>["assumptions"]; configured: boolean; costs: Awaited<ReturnType<typeof getFinance>>["costs"] }) {
  const days = await getPnl(range, assumptions, costs);
  const t = sumPnl(days);
  const pct = (v: number) => (t.revenue ? fmt(v / t.revenue, "pct") : "—");
  const lines: { label: string; value: number; strong?: boolean; note?: string }[] = [
    { label: "Revenue", value: t.revenue, strong: true, note: "Net sales after discounts and returns, excl. VAT, plus shipping charged (Shopify)" },
    { label: "Cost of goods", value: -t.cogs, note: `${fmt(t.units, "int")} items × unit cost` },
    { label: "Payment fees", value: -t.fees, note: `${fmt(assumptions.payment_fee_pct, "pct")} + ${fmt(assumptions.payment_fee_fixed, "eur")} per order` },
    { label: "Fulfilment", value: -t.fulfilment, note: `${fmt(t.orders, "int")} orders × ${fmt(assumptions.fulfilment_per_order, "eur")}` },
    { label: "Meta ad spend", value: -t.ads, note: "Meta Marketing API" },
    { label: "Contribution margin", value: t.contribution, strong: true },
    { label: "Fixed costs", value: -t.fixed, note: "From the Costs tab, spread per day" },
    { label: "Net result", value: t.net, strong: true },
  ];
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Period" className="flex rounded-md border border-line p-0.5">
          {RANGES.map((r) => (
            <Link key={r} href={`/finance?tab=pnl&range=${r}`} aria-current={range === r ? "page" : undefined}
              className={cn("rounded px-3 py-1.5 text-sm", range === r ? "bg-bg-muted font-medium" : "text-ink-2 hover:text-ink")}>{r} days</Link>
          ))}
        </nav>
        {assumptions.links.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {assumptions.links.map((l) => <a key={l.url} href={l.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-full border border-line px-3 py-1 text-xs hover:border-brand hover:text-brand">{l.title}<ExternalLink size={11} /></a>)}
          </div>
        )}
      </div>
      {(!configured || (!assumptions.cogs_per_unit && !assumptions.cogs_overrides.length)) && (
        <Link href="/finance?tab=settings" className="flex items-center gap-2 rounded-lg border border-warn-line bg-warn-bg px-4 py-3 text-sm text-warn-ink">
          <AlertTriangle size={16} className="shrink-0" />
          Unit costs are not filled in yet, so cost of goods, payment fees and fulfilment count as €0 and the margin is too high. Fill them in under Unit costs & links →
        </Link>
      )}
      <section aria-label="Totals" className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          { l: "Revenue", v: fmt(t.revenue, "eur") },
          { l: "Contribution margin", v: fmt(t.contribution, "eur"), s: `${pct(t.contribution)} of revenue` },
          { l: "Net result", v: fmt(t.net, "eur"), s: t.net < 0 ? "Loss" : "Profit", bad: t.net < 0 },
          { l: "Ad spend share", v: pct(t.ads), s: `${fmt(t.ads, "eur")} on Meta` },
        ].map((k) => (
          <div key={k.l} className="flex flex-col gap-1 rounded-lg border border-line p-4">
            <span className="text-xs text-ink-2">{k.l}</span>
            <span className={cn("text-[22px] font-semibold tabular-nums", k.bad && "text-danger")}>{k.v}</span>
            {k.s && <span className="text-xs text-ink-2">{k.s}</span>}
          </div>
        ))}
      </section>
      <section className="flex flex-col gap-3 rounded-lg border border-line p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-[15px] font-semibold">Net result per day</h2>
          <span className="text-xs text-ink-2">Green = profit, red = loss · hover a bar for the amount</span>
        </div>
        <DivergingBars data={days.map((d) => ({ date: d.date, value: d.net }))} name="Net result" />
      </section>
      <section className="flex flex-col gap-3">
        <h2 className="text-[15px] font-semibold">Profit and loss, last {range} days</h2>
        <div className="overflow-x-auto rounded-lg border border-line">
          <table className="w-full min-w-[560px] text-sm">
            <tbody>
              {lines.map((l) => (
                <tr key={l.label} className={cn("border-t border-line first:border-t-0", l.strong && "bg-bg-subtle font-semibold")}>
                  <td className="px-4 py-2.5">{l.label}{l.note && <span className="ml-2 text-xs font-normal text-ink-2">{l.note}</span>}</td>
                  <td className={cn("px-4 py-2.5 text-right tabular-nums", l.value < 0 && l.strong && "text-danger")}>{fmt(l.value, "eur")}</td>
                  <td className="w-24 px-4 py-2.5 text-right text-xs tabular-nums text-ink-2">{pct(l.strong ? l.value : Math.abs(l.value))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <details className="rounded-lg border border-line">
          <summary className="cursor-pointer px-4 py-2.5 text-sm font-medium">Per day</summary>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-sm">
              <thead className="bg-bg-subtle text-xs text-ink-2">
                <tr>{["Day", "Orders", "Revenue", "Goods", "Fees", "Fulfilment", "Ads", "Contribution", "Fixed", "Net"].map((h, i) => <th key={h} className={cn("px-3 py-2 font-medium", i ? "text-right" : "text-left")}>{h}</th>)}</tr>
              </thead>
              <tbody>
                {[...days].reverse().map((d) => (
                  <tr key={d.date} className="border-t border-line tabular-nums">
                    <td className="px-3 py-2">{new Date(`${d.date}T12:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}</td>
                    <td className="px-3 py-2 text-right">{fmt(d.orders, "int")}</td>
                    {[d.revenue, -d.cogs, -d.fees, -d.fulfilment, -d.ads, d.contribution, -d.fixed].map((v, i) => <td key={i} className="px-3 py-2 text-right text-ink-body">{fmt(v, "eur")}</td>)}
                    <td className={cn("px-3 py-2 text-right font-medium", d.net < 0 && "text-danger")}>{fmt(d.net, "eur")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </section>
    </>
  );
}

function Cash({ cash, costs, canWrite }: { cash: Awaited<ReturnType<typeof getFinance>>["cash"]; costs: Awaited<ReturnType<typeof getFinance>>["costs"]; canWrite: boolean }) {
  const f = cashForecast(cash, costs);
  const low = f?.weeks.find((w) => w.end < 0);
  return (
    <>
      {canWrite && <CashForm />}
      {!f ? (
        <p className="rounded-lg border border-dashed border-line-strong px-4 py-10 text-center text-ink-2">Add your current bank balance to see the cash forecast.</p>
      ) : (
        <>
          <section className="grid grid-cols-2 gap-3 md:grid-cols-3">
            <div className="flex flex-col gap-1 rounded-lg border border-line p-4"><span className="text-xs text-ink-2">Bank balance</span><span className="text-[22px] font-semibold tabular-nums">{fmt(f.opening, "eur")}</span><span className="text-xs text-ink-2">as of {f.asOf}</span></div>
            <div className="flex flex-col gap-1 rounded-lg border border-line p-4"><span className="text-xs text-ink-2">In 13 weeks</span><span className={cn("text-[22px] font-semibold tabular-nums", f.weeks.at(-1)!.end < 0 && "text-danger")}>{fmt(f.weeks.at(-1)!.end, "eur")}</span><span className="text-xs text-ink-2">committed payments and fixed costs only</span></div>
            <div className="flex flex-col gap-1 rounded-lg border border-line p-4"><span className="text-xs text-ink-2">Lowest point</span><span className="text-[22px] font-semibold tabular-nums">{fmt(Math.min(...f.weeks.map((w) => w.end)), "eur")}</span><span className="text-xs text-ink-2">{low ? `Below zero from the week of ${low.week}` : "Stays above zero"}</span></div>
          </section>
          <section className="flex flex-col gap-3 rounded-lg border border-line p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-[15px] font-semibold">Expected balance per week</h2>
              <span className="text-xs text-ink-2">Excludes future sales and ad spend: it shows what is already committed.</span>
            </div>
            <BalanceLine data={[{ date: f.asOf, value: f.opening }, ...f.weeks.map((w) => ({ date: w.week, value: w.end }))]} name="Expected bank balance per week" />
          </section>
          <section className="flex flex-col gap-3">
            <h2 className="text-[15px] font-semibold">Planned payments</h2>
            {f.upcoming.length === 0 ? <p className="text-sm text-ink-2">No planned payments.</p> : (
              <ul className="flex flex-col divide-y divide-line rounded-lg border border-line">
                {f.upcoming.map((c) => (
                  <li key={c.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                    <span className="w-24 shrink-0 tabular-nums text-ink-2">{c.date}</span>
                    <span className="flex-1">{c.description ?? (c.kind === "in" ? "Incoming" : "Outgoing")}</span>
                    <span className={cn("tabular-nums", c.kind === "out" ? "text-danger" : "text-positive")}>{c.kind === "out" ? "−" : "+"}{fmt(c.amount, "eur")}</span>
                    {canWrite && <DeleteCash id={c.id} />}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </>
  );
}
