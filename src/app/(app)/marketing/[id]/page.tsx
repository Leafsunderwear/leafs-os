import Link from "next/link";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { CampaignButton } from "../campaign-dialog";
import { Avatar, cn, formatDue } from "@/components/ui/primitives";
import { personName } from "@/components/people";
import { CHANNEL_LABEL, STAGES, STAGE_DOT, creativeId } from "@/lib/creative-meta";
import { isPreview } from "@/lib/env";
import { fmt } from "@/lib/format";
import { getCampaignResults, getCampaigns, STATUS_LABEL } from "@/lib/marketing";
import { getPeople } from "@/lib/projects";
import { getSession } from "@/lib/session";
import { getCreatives } from "@/lib/studio";

export const metadata: Metadata = { title: "Campaign" };

export default async function CampaignPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  if (!session.access.canAny(["marketing.read", "marketing.write"])) redirect("/home");
  const [campaigns, people, creatives] = await Promise.all([getCampaigns(), getPeople(), getCreatives()]);
  const c = campaigns.find((x) => x.id === id);
  if (!c) notFound();
  const r = (await getCampaignResults([c])).get(c.id);
  const linked = creatives.filter((x) => x.campaign_id === c.id);
  const canWrite = session.access.canAnywhere("marketing.write") && !isPreview;
  const used = r && c.budget ? r.spend / c.budget : null;

  return (
    <div className="flex max-w-4xl flex-col gap-6">
      <Link href="/marketing" className="text-sm text-ink-2 hover:text-ink">← Marketing</Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="flex items-center gap-2.5 text-[26px] font-semibold tracking-[-0.02em]"><span className="h-3.5 w-3.5 rounded" style={{ background: c.color }} />{c.name}</h1>
          <p className="text-ink-2">{STATUS_LABEL[c.status]} · {c.start_date ?? "no start date"}{c.end_date ? ` → ${c.end_date}` : ""} · {c.channels.join(", ") || "no channels"}{c.owner ? ` · ${personName(c.owner)}` : ""}</p>
          {c.objective && <p className="text-ink-body"><span className="font-medium">Goal:</span> {c.objective}</p>}
        </div>
        {canWrite && <CampaignButton campaign={c} people={people} />}
      </div>

      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          { l: "Budget", v: c.budget === null ? "—" : fmt(c.budget, "eur"), s: used === null ? undefined : `${fmt(used, "pct")} used` },
          { l: "Meta spend", v: r ? fmt(r.spend, "eur") : "—" },
          { l: "Meta-reported revenue", v: r ? fmt(r.value, "eur") : "—", s: r ? `${fmt(r.purchases, "int")} purchases` : undefined },
          { l: "ROAS (Meta)", v: r ? fmt(r.roas, "times") : "—" },
        ].map((k) => (
          <div key={k.l} className="flex flex-col gap-1 rounded-lg border border-line p-4">
            <span className="text-xs text-ink-2">{k.l}</span><span className="text-[20px] font-semibold tabular-nums">{k.v}</span>{k.s && <span className="text-xs text-ink-2">{k.s}</span>}
          </div>
        ))}
      </section>
      {!c.meta_match ? <p className="text-xs text-ink-2">Fill in &ldquo;Meta campaign name contains&rdquo; to pull spend and results from Meta.</p>
        : r && <p className="text-xs text-ink-2">Matched Meta campaigns: {r.matched.length ? r.matched.join(", ") : `none yet containing "${c.meta_match}"`}.</p>}

      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="text-[15px] font-semibold">Creatives <span className="text-xs font-normal text-ink-2">{linked.length}</span></h2>
          <Link href={`/creative?campaign=${c.id}`} className="text-sm font-medium text-brand">Open in Creative Management →</Link>
        </div>
        {linked.length === 0 ? <p className="rounded-lg border border-dashed border-line-strong px-4 py-6 text-center text-sm text-ink-2">No creatives linked yet. Open a creative and choose this campaign under Campaign.</p> : (
          <ul className="flex flex-col divide-y divide-line rounded-lg border border-line">
            {linked.map((x) => (
              <li key={x.id}>
                <Link href={`/creative/${x.number}`} className="flex items-center gap-3 px-4 py-2.5 text-sm hover:bg-bg-subtle">
                  <span className={cn("h-2 w-2 shrink-0 rounded-full", STAGE_DOT[x.stage])} />
                  <span className="flex-1 truncate font-medium">{x.title}</span>
                  <span className="font-mono text-[11px] text-ink-2">{creativeId(x.number)}</span>
                  <span className="w-20 text-xs text-ink-2">{STAGES.find((s) => s.id === x.stage)?.label}</span>
                  <span className="w-16 text-xs text-ink-2">{CHANNEL_LABEL[x.channel]}</span>
                  <span className="w-20 text-xs text-ink-2">{x.due_date ? formatDue(x.due_date) : "—"}</span>
                  {x.assignee ? <Avatar name={personName(x.assignee)} src={x.assignee.avatar_url} size={20} /> : <span className="w-5" />}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {c.notes && (
        <section className="flex flex-col gap-2"><h2 className="text-[15px] font-semibold">Notes</h2><p className="whitespace-pre-wrap text-sm text-ink-body">{c.notes}</p></section>
      )}
    </div>
  );
}
