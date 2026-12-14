import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CampaignButton } from "./campaign-dialog";
import { cn } from "@/components/ui/primitives";
import { isPreview } from "@/lib/env";
import { fmt } from "@/lib/format";
import { getCampaignResults, getCampaigns, STATUS_LABEL, type Campaign } from "@/lib/marketing";
import { getPeople } from "@/lib/projects";
import { getSession } from "@/lib/session";
import { getCreatives } from "@/lib/studio";
import { addDays, localDate } from "@/lib/time";

export const metadata: Metadata = { title: "Marketing" };

const STATUS_STYLE: Record<Campaign["status"], string> = {
  planning: "bg-bg-muted text-ink-body", live: "bg-brand-tint text-brand", done: "bg-bg-muted text-ink-2", cancelled: "bg-bg-muted text-ink-2 line-through",
};
const monthStart = (d: string) => `${d.slice(0, 7)}-01`;
const addMonths = (d: string, n: number) => { const x = new Date(`${d}T12:00:00Z`); x.setUTCMonth(x.getUTCMonth() + n); return x.toISOString().slice(0, 10); };

export default async function MarketingPage() {
  const session = await getSession();
  if (!session.access.canAny(["marketing.read", "marketing.write"])) redirect("/home");
  const canWrite = session.access.canAnywhere("marketing.write") && !isPreview;
  const [campaigns, people, creatives] = await Promise.all([getCampaigns(), getPeople(), getCreatives()]);
  const results = await getCampaignResults(campaigns);
  const today = localDate();
  const from = monthStart(addMonths(today, -1));
  const months = Array.from({ length: 4 }, (_, i) => addMonths(from, i));
  const end = addDays(addMonths(from, 4), -1);
  const span = (Date.parse(`${end}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000 + 1;
  const pos = (d: string) => Math.max(0, Math.min(span, (Date.parse(`${d}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000));
  const dated = campaigns.filter((c) => c.start_date && c.status !== "cancelled" && (c.end_date ?? c.start_date)! >= from && c.start_date! <= end);
  const count = (id: string) => creatives.filter((c) => c.campaign_id === id).length;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-[26px] font-semibold tracking-[-0.02em]">Marketing</h1>
          <p className="text-ink-2">Campaigns on one calendar, with their creatives, budget and what Meta reports for them.</p>
        </div>
        {canWrite && <CampaignButton people={people} />}
      </div>

      <section className="flex flex-col gap-2" aria-label="Campaign calendar">
        <div className="overflow-x-auto rounded-lg border border-line">
          <div className="min-w-[760px]">
            <div className="grid grid-cols-[220px_1fr] border-b border-line bg-bg-subtle text-xs text-ink-2">
              <div className="px-3 py-1.5 font-medium">Campaign</div>
              <div className="relative grid grid-cols-4">
                {months.map((m) => <div key={m} className="border-l border-line px-2 py-1.5">{new Date(`${m}T12:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" })}</div>)}
              </div>
            </div>
            {dated.length === 0 && <p className="px-3 py-8 text-center text-sm text-ink-2">No campaigns with dates in these four months.</p>}
            {dated.map((c) => {
              const l = pos(c.start_date!), r = pos(addDays(c.end_date ?? c.start_date!, 1));
              return (
                <div key={c.id} className="grid grid-cols-[220px_1fr] border-b border-line last:border-b-0">
                  <Link href={`/marketing/${c.id}`} className="truncate px-3 py-2 text-sm hover:text-brand">{c.name}</Link>
                  <div className="relative">
                    <div className="absolute inset-0 grid grid-cols-4">{months.map((m) => <div key={m} className="border-l border-line" />)}</div>
                    {today >= from && today <= end && <div aria-hidden="true" className="absolute inset-y-0 w-px bg-danger/60" style={{ left: `${(pos(today) / span) * 100}%` }} />}
                    <Link href={`/marketing/${c.id}`} title={`${c.start_date} – ${c.end_date ?? "open"}`}
                      className="absolute top-1/2 flex h-6 -translate-y-1/2 items-center overflow-hidden rounded px-2 text-[11px] font-medium text-white"
                      style={{ left: `${(l / span) * 100}%`, width: `${Math.max(1.5, ((r - l) / span) * 100)}%`, background: c.color }}>
                      <span className="truncate">{STATUS_LABEL[c.status]}</span>
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        <span className="text-xs text-ink-2">Red line = today. Campaigns without dates are listed below.</span>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-[15px] font-semibold">All campaigns</h2>
        {campaigns.length === 0 ? (
          <p className="rounded-lg border border-dashed border-line-strong px-4 py-8 text-center text-ink-2">No campaigns yet.{canWrite ? " Create the first one and link creatives to it." : ""}</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-line">
            <table className="w-full min-w-[860px] text-sm">
              <thead className="bg-bg-subtle text-left text-xs text-ink-2">
                <tr>{["Campaign", "Status", "Dates", "Channels", "Creatives", "Budget", "Meta spend", "ROAS"].map((h, i) => <th key={h} className={cn("px-4 py-2 font-medium", i >= 4 && "text-right")}>{h}</th>)}</tr>
              </thead>
              <tbody>
                {campaigns.map((c) => {
                  const r = results.get(c.id);
                  return (
                    <tr key={c.id} className="border-t border-line hover:bg-bg-subtle">
                      <td className="px-4 py-2.5"><Link href={`/marketing/${c.id}`} className="flex items-center gap-2 font-medium hover:text-brand"><span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: c.color }} />{c.name}</Link></td>
                      <td className="px-4 py-2.5"><span className={cn("rounded px-2 py-0.5 text-xs font-medium", STATUS_STYLE[c.status])}>{STATUS_LABEL[c.status]}</span></td>
                      <td className="whitespace-nowrap px-4 py-2.5 tabular-nums text-ink-body">{c.start_date ?? "—"}{c.end_date ? ` → ${c.end_date}` : ""}</td>
                      <td className="px-4 py-2.5 text-ink-body">{c.channels.join(", ") || "—"}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{count(c.id)}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{c.budget === null ? "—" : fmt(c.budget, "eur")}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{r ? fmt(r.spend, "eur") : <span className="text-ink-2">—</span>}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{r ? fmt(r.roas, "times") : <span className="text-ink-2">—</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className="text-xs text-ink-2">Meta spend and ROAS appear once a campaign has &ldquo;Meta campaign name contains&rdquo; filled in and Meta Ads is connected.</p>
      </section>
    </div>
  );
}
