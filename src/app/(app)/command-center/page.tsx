import Link from "next/link";
import type { Metadata } from "next";
import { AlertTriangle, CheckCircle2, CircleSlash, PackageX } from "lucide-react";
import { FinancialsReport } from "./financials";
import { KpiTile } from "./kpi-tile";
import { SyncButton } from "./sync-button";
import { BarList, ShareBar, TrendChart } from "@/components/charts";
import { cn, relativeTime } from "@/components/ui/primitives";
import { getDashboard, type IntegrationState } from "@/lib/command-center";
import { getFinancials } from "@/lib/financials";
import { fmt } from "@/lib/format";
import { getDepartments } from "@/lib/projects";
import { getSession } from "@/lib/session";
import { sourceVisibility } from "@/lib/visibility";
import { redirect } from "next/navigation";

export const metadata: Metadata = { title: "Data" };
export const maxDuration = 300;

const RANGES = [7, 30, 90];
const SOURCE_NAME = { shopify: "Shopify", klaviyo: "Klaviyo", commslayer: "Commslayer", meta: "Meta Ads" } as const;
const BAR_KPIS = new Set(["revenue", "orders", "sessions", "email", "tickets", "meta_spend", "meta_value"]);

/** Report tabs: which headline numbers each one shows (only those with data appear). */
const TABS = [
  { id: "overview", label: "Overview", kpis: ["revenue", "orders", "aov", "conversion", "meta_spend", "mer", "email", "sessions"] },
  { id: "profit", label: "Revenue & profit", kpis: [] },
  { id: "ads", label: "Meta Ads", kpis: ["meta_spend", "meta_value", "roas", "mer", "cpa", "ctr", "cpm"] },
  { id: "email", label: "Email", kpis: ["email"] },
  { id: "stock", label: "Stock", kpis: [] },
] as const;
type TabId = (typeof TABS)[number]["id"];

export default async function CommandCenterPage({ searchParams }: { searchParams: Promise<{ range?: string; metric?: string; tab?: string }> }) {
  const sp = await searchParams;
  const range = RANGES.includes(Number(sp.range)) ? Number(sp.range) : 30;
  const tab: TabId = TABS.some((t) => t.id === sp.tab) ? (sp.tab as TabId) : "overview";
  const [session, departments] = await Promise.all([getSession(), getDepartments()]);
  const canSee = sourceVisibility(session.access, departments);
  if (!canSee.shopify && !canSee.commslayer && !canSee.klaviyo) redirect("/home");
  const canCosts = session.access.canAny(["finance.read", "finance.write"]);
  const [d, financials] = await Promise.all([
    getDashboard(range, canSee),
    tab === "profit" && canSee.shopify ? getFinancials(range, { costs: canCosts }) : Promise.resolve(null),
  ]);
  const allKpis = d.kpis;
  const order = TABS.find((t) => t.id === tab)!.kpis as readonly string[];
  d.kpis = order.map((key) => allKpis.find((k) => k.key === key)).filter((k): k is (typeof allKpis)[number] => !!k);
  const active = d.kpis.find((k) => k.key === sp.metric) ?? d.kpis[0];
  const q = (patch: Record<string, string>) => `/command-center?${new URLSearchParams({ range: String(range), tab, ...(active ? { metric: active.key } : {}), ...patch })}`;
  const tabHref = (t: TabId) => `/command-center?${new URLSearchParams({ range: String(range), tab: t })}`;
  const visibleSources = (Object.keys(canSee) as (keyof typeof canSee)[]).filter((s) => canSee[s]);
  const status = new Map(d.integrations.map((i) => [i.source, i]));
  const lastOk = d.integrations.map((i) => i.last_ok_at).filter(Boolean).sort().at(-1);
  const full = session.access.canAnywhere("commandcenter.read");

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-[26px] font-semibold tracking-[-0.02em]">Data</h1>
          <p className="text-ink-2">
            {lastOk ? <>Figures updated {relativeTime(lastOk)} · refreshed daily around 05:00</> : "No figures yet. Connect the sources below and run the first sync."}
          </p>
        </div>
        <div className="flex flex-wrap items-start gap-3">
          <nav aria-label="Period" className="flex rounded-md border border-line p-0.5">
            {RANGES.map((r) => (
              <Link key={r} href={q({ range: String(r) })} scroll={false} aria-current={range === r ? "page" : undefined}
                className={cn("rounded px-3 py-1.5 text-sm", range === r ? "bg-bg-muted font-medium" : "text-ink-2 hover:text-ink")}>{r} days</Link>
            ))}
          </nav>
          {full && <SyncButton />}
        </div>
      </div>

      <Sources sources={visibleSources.map((s) => status.get(s) ?? { source: s, status: "never", message: null, last_ok_at: null, last_run_at: null })} />

      <nav aria-label="Reports" className="flex flex-wrap gap-1 border-b border-line">
        {TABS.filter((t) => (t.id !== "profit" || canSee.shopify) && (t.id !== "ads" || canSee.meta) && (t.id !== "email" || canSee.klaviyo) && (t.id !== "stock" || d.stock.length > 0 || canSee.shopify)).map((t) => (
          <Link key={t.id} href={tabHref(t.id)} scroll={false} aria-current={tab === t.id ? "page" : undefined}
            className={cn("-mb-px border-b-2 px-3 py-2 text-sm", tab === t.id ? "border-brand font-medium text-ink" : "border-transparent text-ink-2 hover:text-ink")}>{t.label}</Link>
        ))}
      </nav>

      {tab === "profit" ? (financials ? <FinancialsReport f={financials} canCosts={canCosts} /> : null)
      : tab === "ads" && !canSee.meta ? null : tab === "ads" && !status.get("meta")?.last_ok_at && d.kpis.length === 0 ? (
        <div className="flex flex-col gap-2 rounded-lg border border-dashed border-line-strong px-5 py-8 text-sm text-ink-body">
          <p className="font-medium text-ink">Meta Ads is not connected yet.</p>
          <p className="text-ink-2">Once META_ACCESS_TOKEN and META_AD_ACCOUNT_ID are set, the daily sync adds spend, ROAS, MER, cost per purchase and results per campaign here.</p>
        </div>
      ) : tab !== "stock" && d.kpis.length === 0 ? (
        <p className="rounded-lg border border-dashed border-line-strong px-4 py-10 text-center text-ink-2">
          Nothing to show yet. Numbers appear after the first successful sync; nothing is estimated or made up.
        </p>
      ) : tab !== "stock" && (
        <>
          <section aria-label="Key figures" className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
            {d.kpis.map((k) => <KpiTile key={k.key} k={k} range={range} active={k.key === active?.key} href={q({ metric: k.key })} />)}
          </section>

          {active && (
            <section className="flex flex-col gap-3 rounded-lg border border-line p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-[15px] font-semibold">{active.label} per day</h2>
                <span className="text-xs text-ink-2">{active.definition}</span>
              </div>
              <TrendChart series={active.series} previous={active.previousSeries} format={active.format} kind={BAR_KPIS.has(active.key) ? "bar" : "line"} label={active.label} />
            </section>
          )}

          {tab === "overview" && (
            <section className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              {canSee.shopify && (
                <Card title="Best sellers" note={`Total sales per product, last ${range} days · Shopify`}>
                  <BarList items={d.topProducts.map((p) => ({ name: p.name, value: p.value, note: `${fmt(p.units, "int")} pcs` }))} format="eur" />
                </Card>
              )}
              {canSee.shopify && (
                <Card title="New vs returning customers" note={`Share of orders, last ${range} days · Shopify`}>
                  {d.newVsReturning ? <ShareBar a={{ label: "New", value: d.newVsReturning.new }} b={{ label: "Returning", value: d.newVsReturning.returning }} /> : <p className="text-sm text-ink-2">No orders in this period.</p>}
                </Card>
              )}
              {canSee.meta && d.campaigns.length > 0 && (
                <Card title="Ad spend per campaign" note={`Meta, last ${range} days`}>
                  <BarList items={d.campaigns.slice(0, 6).map((c) => ({ name: c.name, value: c.spend, note: c.roas === null ? undefined : `ROAS ${fmt(c.roas, "times")}` }))} format="eur" />
                  <Link href={tabHref("ads")} className="text-sm font-medium text-brand">Open Meta Ads report →</Link>
                </Card>
              )}
            </section>
          )}

          {tab === "ads" && <Campaigns campaigns={d.campaigns} range={range} />}

          {tab === "email" && (
            <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <Card title="Revenue per flow" note={`Revenue Klaviyo attributes to flows, last ${range} days`}>
                {d.emailShare !== null && <p className="text-sm"><span className="text-[20px] font-semibold tabular-nums">{fmt(d.emailShare, "pct")}</span> <span className="text-ink-2">of Klaviyo-tracked revenue came from email</span></p>}
                <BarList items={d.flows} format="eur" empty="No flow revenue in this period." />
              </Card>
              <Card title="Email lists" note="Profiles per list, latest count · Klaviyo">
                <BarList items={d.lists} format="int" empty="No lists yet." />
              </Card>
            </section>
          )}
        </>
      )}

      {tab === "stock" && (d.stock.length > 0 ? <Stock stock={d.stock} /> : (
        <p className="rounded-lg border border-dashed border-line-strong px-4 py-10 text-center text-ink-2">No stock figures yet. They arrive with the Shopify sync.</p>
      ))}
      {tab === "overview" && d.stock.some((s) => s.available <= 0 || (s.daysCover !== null && s.daysCover < 21)) && (
        <Link href={tabHref("stock")} className="flex items-center gap-2 rounded-lg border border-warn-line bg-warn-bg px-4 py-3 text-sm text-warn-ink">
          <AlertTriangle size={16} />
          {(() => {
            const out = d.stock.filter((s) => s.available <= 0).length;
            const low = d.stock.filter((s) => s.available > 0 && s.daysCover !== null && s.daysCover < 21).length;
            return `${out} ${out === 1 ? "variant" : "variants"} out of stock, ${low} to reorder soon. Open the stock report →`;
          })()}
        </Link>
      )}
    </div>
  );
}

function Campaigns({ campaigns, range }: { campaigns: Awaited<ReturnType<typeof getDashboard>>["campaigns"]; range: number }) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-col gap-0.5">
        <h2 className="text-[15px] font-semibold">Campaigns</h2>
        <span className="text-xs text-ink-2">Last {range} days, sorted by spend. Purchases and revenue as Meta attributes them (ad account&apos;s attribution setting).</span>
      </div>
      {campaigns.length === 0 ? <p className="text-sm text-ink-2">No campaign spend in this period.</p> : (
        <div className="overflow-x-auto rounded-lg border border-line">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="bg-bg-subtle text-left text-xs text-ink-2">
              <tr>{["Campaign", "Spend", "Purchases", "Revenue (Meta)", "ROAS", "Cost per purchase"].map((h, i) => <th key={h} className={cn("px-4 py-2 font-medium", i > 0 && "text-right")}>{h}</th>)}</tr>
            </thead>
            <tbody>
              {campaigns.map((c) => (
                <tr key={c.name} className="border-t border-line">
                  <td className="max-w-xs truncate px-4 py-2.5" title={c.name}>{c.name}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{fmt(c.spend, "eur")}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-ink-body">{fmt(c.purchases, "int")}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-ink-body">{fmt(c.value, "eur")}</td>
                  <td className="px-4 py-2.5 text-right font-medium tabular-nums">{fmt(c.roas, "times")}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-ink-body">{fmt(c.cpa, "eur")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function Card({ title, note, children }: { title: string; note: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-4 rounded-lg border border-line p-5">
      <div className="flex flex-col gap-0.5"><h2 className="text-[15px] font-semibold">{title}</h2><span className="text-xs text-ink-2">{note}</span></div>
      {children}
    </section>
  );
}

function Sources({ sources }: { sources: IntegrationState[] }) {
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Data sources">
      {sources.map((s) => {
        const Icon = s.status === "ok" ? CheckCircle2 : s.status === "error" ? AlertTriangle : CircleSlash;
        const text = s.status === "ok" ? `updated ${relativeTime(s.last_ok_at!)}` : s.status === "error" ? "sync failed" : "not connected";
        return (
          <li key={s.source} title={s.message ?? undefined}
            className={cn("flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs",
              s.status === "ok" ? "border-line text-ink-body" : s.status === "error" ? "border-danger/40 text-danger" : "border-dashed border-line-strong text-ink-2")}>
            <Icon size={13} className={s.status === "ok" ? "text-positive" : undefined} />
            <span className="font-medium">{SOURCE_NAME[s.source]}</span> {text}
            {s.status === "error" && s.message && <span className="max-w-xs truncate text-ink-2">· {s.message}</span>}
          </li>
        );
      })}
    </ul>
  );
}

function Stock({ stock }: { stock: Awaited<ReturnType<typeof getDashboard>>["stock"] }) {
  const state = (s: (typeof stock)[number]) =>
    s.available <= 0 ? { label: "Out of stock", icon: PackageX, cls: "text-danger" }
    : s.daysCover !== null && s.daysCover < 21 ? { label: "Reorder soon", icon: AlertTriangle, cls: "text-warn-ink" }
    : { label: "OK", icon: CheckCircle2, cls: "text-positive" };
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-col gap-0.5">
        <h2 className="text-[15px] font-semibold">Stock</h2>
        <span className="text-xs text-ink-2">Available units per variant in Shopify. Days of cover = available ÷ average daily units sold in the last 30 days. &ldquo;Reorder soon&rdquo; = under 21 days.</span>
      </div>
      <div className="overflow-x-auto rounded-lg border border-line">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="bg-bg-subtle text-left text-xs text-ink-2">
            <tr>{["Product", "Variant", "Available", "Sold (30 days)", "Days of cover", "Status"].map((h, i) => <th key={h} className={cn("px-4 py-2 font-medium", i >= 2 && i <= 4 && "text-right")}>{h}</th>)}</tr>
          </thead>
          <tbody>
            {stock.map((s) => {
              const st = state(s);
              return (
                <tr key={s.variant_id} className="border-t border-line">
                  <td className="px-4 py-2.5">{s.product}</td>
                  <td className="px-4 py-2.5 text-ink-body">{s.variant ?? "—"}{s.sku && <span className="ml-2 font-mono text-[11px] text-ink-2">{s.sku}</span>}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{fmt(s.available, "int")}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-ink-body">{fmt(s.sold30, "int")}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{s.daysCover === null ? "—" : fmt(s.daysCover, "int")}</td>
                  <td className="px-4 py-2.5"><span className={cn("flex items-center gap-1.5 text-xs font-medium", st.cls)}><st.icon size={14} />{st.label}</span></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
