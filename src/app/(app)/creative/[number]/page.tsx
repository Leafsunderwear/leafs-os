import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Brief, Details } from "./details";
import { Review } from "./review";
import { StagePicker } from "./stage-picker";
import { NextStep } from "./next-step";
import { personName } from "@/components/people";
import { formatDue } from "@/components/ui/primitives";
import { ExternalLink } from "lucide-react";
import { getCampaignOptions } from "@/lib/marketing";
import { getPeople } from "@/lib/projects";
import { getSession } from "@/lib/session";
import { getCreative } from "@/lib/studio";
import { CHANNEL_LABEL, FORMAT_LABEL, creativeId } from "@/lib/creative-meta";

export async function generateMetadata({ params }: { params: Promise<{ number: string }> }): Promise<Metadata> {
  return { title: `CR-${(await params).number}` };
}

export default async function CreativeDetailPage({ params }: { params: Promise<{ number: string }> }) {
  const n = Number((await params).number);
  if (!Number.isInteger(n) || n < 1) notFound();
  const [session, detail, people, campaigns] = await Promise.all([getSession(), getCreative(n), getPeople(), getCampaignOptions()]);
  if (!detail) notFound();
  const { creative: c, versions, comments } = detail;
  const me = session.profile.id;
  const canEdit = session.preview || [c.owner_id, c.assignee_id, c.created_by].includes(me) || session.access.can("creative.write", c.department_id);
  const canApprove = session.preview || session.access.can("creative.approve", c.department_id);
  const today = new Date().toISOString().slice(0, 10);
  const late = !!c.due_date && c.due_date < today && !["approved", "live"].includes(c.stage);
  const campaign = c.campaign_id ? campaigns.find((x) => x.id === c.campaign_id) : undefined;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2 text-sm text-ink-2">
          <Link href="/creative" className="hover:text-ink">Creative Management</Link>
          <span aria-hidden="true">/</span>
          <span className="font-mono text-xs">{creativeId(c.number)}</span>
        </div>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 flex-col gap-1.5">
            <h1 className="font-mono text-[26px] font-semibold leading-tight tracking-[-0.01em]">{c.title}</h1>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-2">
              {c.product && <span className="rounded-full border border-line px-2 py-0.5 text-xs text-ink">{c.product}</span>}
              <span>{FORMAT_LABEL[c.format]} · {CHANNEL_LABEL[c.channel]}</span>
              {c.assignee && <span>Maker: <span className="text-ink">{personName(c.assignee)}</span></span>}
              {c.due_date && <span className={late ? "font-medium text-danger" : ""}>Due {formatDue(c.due_date)}</span>}
              {campaign && <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: campaign.color }} />{campaign.name}</span>}
              {c.live_url && <a href={c.live_url} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 text-brand">Live ad <ExternalLink size={12} /></a>}
            </div>
          </div>
          <StagePicker id={c.id} number={c.number} stage={c.stage} canEdit={canEdit} />
        </div>
        <NextStep creative={c} canEdit={canEdit} />
      </div>

      <section id="versions" className="scroll-mt-20">
        <Review creativeId={c.id} number={c.number} versions={versions} comments={comments} canWrite={canEdit} canApprove={canApprove} preview={session.preview} />
      </section>

      <div className="grid grid-cols-1 gap-10 border-t border-line pt-8 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div id="brief" className="scroll-mt-20"><Brief creative={c} canEdit={canEdit} /></div>
        <aside id="details" className="flex scroll-mt-20 flex-col gap-4 lg:border-l lg:border-line lg:pl-8">
          <h2 className="text-[13px] font-semibold">Details</h2>
          <Details creative={c} people={people} canEdit={canEdit} campaigns={campaigns} />
        </aside>
      </div>
    </div>
  );
}
