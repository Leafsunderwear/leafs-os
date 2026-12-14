import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Bot, ExternalLink } from "lucide-react";
import { KpiTile } from "../command-center/kpi-tile";
import { BarList, TrendChart } from "@/components/charts";
import { cn, relativeTime } from "@/components/ui/primitives";
import { getDashboard } from "@/lib/command-center";
import { commslayerLive, listConversations } from "@/lib/commslayer-live";
import { getDepartments } from "@/lib/projects";
import { getSession } from "@/lib/session";
import { sourceVisibility } from "@/lib/visibility";

export const metadata: Metadata = { title: "Customer Success" };

const RANGES = [7, 30, 90];
const STATUSES = [["open", "Open"], ["pending", "Pending"], ["resolved", "Resolved"], ["all", "All"]] as const;
const CS_KPIS = ["tickets", "frt", "resolution", "csat", "ai_share"];

export default async function CustomerSuccessPage({ searchParams }: { searchParams: Promise<{ range?: string; metric?: string; status?: string; after?: string }> }) {
  const sp = await searchParams;
  const range = RANGES.includes(Number(sp.range)) ? Number(sp.range) : 30;
  const status = STATUSES.some(([s]) => s === sp.status) ? sp.status! : "open";
  const [session, departments] = await Promise.all([getSession(), getDepartments()]);
  const canSee = sourceVisibility(session.access, departments);
  if (!canSee.commslayer) redirect("/home");

  const [dash, inbox] = await Promise.all([
    getDashboard(range, { shopify: false, klaviyo: false, meta: false, commslayer: true }),
    commslayerLive() ? listConversations(status, sp.after).then((r) => ({ ...r, error: null as string | null })).catch((e: Error) => ({ rows: [], next: null, error: e.message })) : null,
  ]);
  const kpis = dash.kpis.filter((k) => CS_KPIS.includes(k.key));
  const active = kpis.find((k) => k.key === sp.metric) ?? kpis[0];
  const q = (patch: Record<string, string>) => `/customer-success?${new URLSearchParams({ range: String(range), status, ...(active ? { metric: active.key } : {}), ...patch })}`;
  const cs = dash.integrations.find((i) => i.source === "commslayer");

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-[26px] font-semibold tracking-[-0.02em]">Customer Success</h1>
          <p className="text-ink-2">Support figures from Commslayer{cs?.last_ok_at ? `, updated ${relativeTime(cs.last_ok_at)}` : ""}. Conversations below are read live; replying happens in Commslayer.</p>
        </div>
        <nav aria-label="Period" className="flex rounded-md border border-line p-0.5">
          {RANGES.map((r) => (
            <Link key={r} href={q({ range: String(r) })} scroll={false} aria-current={range === r ? "page" : undefined}
              className={cn("rounded px-3 py-1.5 text-sm", range === r ? "bg-bg-muted font-medium" : "text-ink-2 hover:text-ink")}>{r} days</Link>
          ))}
        </nav>
      </div>

      {kpis.length === 0 ? (
        <p className="rounded-lg border border-dashed border-line-strong px-4 py-8 text-center text-ink-2">No support figures yet. They appear after the first sync with Commslayer.</p>
      ) : (
        <>
          <section className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
            {kpis.map((k) => <KpiTile key={k.key} k={k} range={range} active={k.key === active?.key} href={q({ metric: k.key })} />)}
          </section>
          <section className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            {active && (
              <div className="flex flex-col gap-3 rounded-lg border border-line p-5">
                <h2 className="text-[15px] font-semibold">{active.label} per day</h2>
                <TrendChart series={active.series} previous={active.previousSeries} format={active.format} kind={active.key === "tickets" ? "bar" : "line"} label={active.label} height={220} />
              </div>
            )}
            <div className="flex flex-col gap-4 rounded-lg border border-line p-5">
              <div className="flex flex-col gap-0.5"><h2 className="text-[15px] font-semibold">Contact reasons</h2><span className="text-xs text-ink-2">Conversations per reason, last {range} days</span></div>
              <BarList items={dash.reasons} format="int" empty="No contact reasons set yet." />
            </div>
          </section>
        </>
      )}

      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-[15px] font-semibold">Conversations</h2>
          <nav aria-label="Status" className="flex rounded-md border border-line p-0.5">
            {STATUSES.map(([s, label]) => (
              <Link key={s} href={q({ status: s })} scroll={false} aria-current={status === s ? "page" : undefined}
                className={cn("rounded px-3 py-1.5 text-sm", status === s ? "bg-bg-muted font-medium" : "text-ink-2 hover:text-ink")}>{label}</Link>
            ))}
          </nav>
        </div>
        {!inbox ? (
          <p className="rounded-lg border border-dashed border-line-strong px-4 py-8 text-center text-ink-2">Commslayer is not connected yet (COMMSLAYER_API_TOKEN).</p>
        ) : inbox.error ? (
          <p role="alert" className="rounded-lg border border-danger/40 px-4 py-3 text-sm text-danger">{inbox.error}</p>
        ) : inbox.rows.length === 0 ? (
          <p className="text-sm text-ink-2">No {status === "all" ? "" : status} conversations.</p>
        ) : (
          <ul className="overflow-hidden rounded-lg border border-line">
            {inbox.rows.map((c) => (
              <li key={c.id} className="border-b border-line last:border-b-0">
                <Link href={`/customer-success/conversations/${c.id}`} className="grid grid-cols-1 gap-x-6 gap-y-1 px-4 py-3 hover:bg-bg-subtle md:grid-cols-[minmax(0,1fr)_200px_110px]">
                  <span className="flex min-w-0 flex-col">
                    <span className="flex items-center gap-2">
                      {c.waiting && <span className="h-2 w-2 shrink-0 rounded-full bg-brand" title="Customer is waiting for a reply" />}
                      <span className="truncate font-medium">{c.contact_name || c.contact_email || "Unknown customer"}</span>
                      <span className="shrink-0 font-mono text-[11px] text-ink-2">#{c.display_id}</span>
                    </span>
                    <span className="truncate text-xs text-ink-2">{[c.contact_reason, c.inbox_name, ...c.labels].filter(Boolean).join(" · ")}</span>
                  </span>
                  <span className="flex items-center gap-1.5 text-sm text-ink-body">
                    {c.ai_agent_name && !c.assignee_name ? <><Bot size={14} className="text-ink-2" />{c.ai_agent_name} (AI)</> : c.assignee_name ?? <span className="text-ink-2">Unassigned</span>}
                  </span>
                  <span className="text-xs text-ink-2 md:text-right">{relativeTime(c.last_activity_at)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        {inbox?.next && <Link href={q({ after: inbox.next })} className="self-start text-sm font-medium text-brand">Older conversations →</Link>}
        <p className="flex items-center gap-1.5 text-xs text-ink-2"><ExternalLink size={12} />Open a conversation to read it; reply with &ldquo;Open in Commslayer&rdquo;. Customer messages are not stored in LEAFS OS.</p>
      </section>
    </div>
  );
}
