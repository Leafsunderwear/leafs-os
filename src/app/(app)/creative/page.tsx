import Link from "next/link";
import type { Metadata } from "next";
import { CreativeBoard } from "./board";
import { NewCreativeForm } from "./new-creative-form";
import { Planning } from "./planning";
import { getCampaigns } from "@/lib/marketing";
import { personName } from "@/components/people";
import { Avatar, cn, formatDue } from "@/components/ui/primitives";
import { CHANNEL_LABEL, FORMAT_LABEL, REVIEW_LABEL, STAGES, STAGE_DOT, creativeId } from "@/lib/creative-meta";
import { getDepartments, getPeople } from "@/lib/projects";
import { getSession } from "@/lib/session";
import { getCreatives } from "@/lib/studio";
import { addDays } from "@/lib/time";

export const metadata: Metadata = { title: "Creative Management" };

export default async function CreativePage({ searchParams }: { searchParams: Promise<{ view?: string; who?: string; format?: string; new?: string; week?: string; campaign?: string }> }) {
  const { view = "planning", who = "all", format = "all", new: openNew, week = new Date().toISOString().slice(0, 10), campaign = "all" } = await searchParams;
  const [session, allCreatives, people, departments, campaignList] = await Promise.all([getSession(), getCreatives(), getPeople(), getDepartments(), getCampaigns()]);
  const all = campaign === "all" ? allCreatives : allCreatives.filter((c) => c.campaign_id === campaign);
  const campaignMap = Object.fromEntries(campaignList.map((c) => [c.id, { name: c.name, color: c.color }]));
  const me = session.profile.id;
  const creatives = all
    .filter((c) => who === "all" || (who === "mine" ? c.assignee_id === me || c.owner_id === me : c.assignee_id === who))
    .filter((c) => format === "all" || c.format === format);
  const writableDepts = departments.filter((d) => session.access.can("creative.write", d.id));
  const canCreate = session.preview || writableDepts.length > 0;
  const today = new Date().toISOString().slice(0, 10);
  const inReview = all.filter((c) => c.stage === "review").length;
  const q = (patch: Record<string, string>) => {
    const p = new URLSearchParams({ view, who, format, campaign, ...(view === "planning" ? { week } : {}), ...patch });
    return `/creative?${p.toString()}`;
  };
  const chip = (active: boolean) => cn("rounded-full border px-3 py-1 text-xs", active ? "border-brand bg-brand-tint text-brand" : "border-line text-ink-2 hover:text-ink");
  const makers = people.filter((p) => all.some((c) => c.assignee_id === p.id));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-[26px] font-semibold tracking-[-0.02em]">Creative Management</h1>
          <p className="text-ink-2">Plan which creatives go live when, then take each from brief to approved: versions and review in one place.{inReview > 0 && <> <span className="font-medium text-ink">{inReview} waiting for review.</span></>}</p>
        </div>
        <nav aria-label="View" className="flex rounded-md border border-line p-0.5">
          {[["planning", "Planning"], ["board", "Pipeline"], ["list", "List"]].map(([id, label]) => (
            <Link key={id} href={q({ view: id })} aria-current={view === id ? "page" : undefined}
              className={cn("rounded px-3 py-1.5 text-sm", view === id ? "bg-bg-muted font-medium" : "text-ink-2 hover:text-ink")}>{label}</Link>
          ))}
        </nav>
      </div>

      {canCreate && (
        <NewCreativeForm open={openNew === "1"} people={people} departments={session.preview ? departments : writableDepts}
          defaultDept={(session.preview ? departments : writableDepts).find((d) => d.slug === "creative")?.id ?? writableDepts[0]?.id ?? ""} />
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Link href={q({ who: "all" })} className={chip(who === "all")}>Everyone</Link>
        <Link href={q({ who: "mine" })} className={chip(who === "mine")}>Mine</Link>
        {makers.map((p) => <Link key={p.id} href={q({ who: p.id })} className={chip(who === p.id)}>{personName(p)}</Link>)}
        <span className="mx-1 h-4 w-px bg-line" aria-hidden="true" />
        <Link href={q({ format: "all" })} className={chip(format === "all")}>All formats</Link>
        {Object.entries(FORMAT_LABEL).map(([id, label]) => <Link key={id} href={q({ format: id })} className={chip(format === id)}>{label}</Link>)}
        {campaignList.length > 0 && (
          <>
            <span className="mx-1 h-4 w-px bg-line" aria-hidden="true" />
            <Link href={q({ campaign: "all" })} className={chip(campaign === "all")}>All campaigns</Link>
            {campaignList.filter((c) => c.status !== "cancelled").map((c) => (
              <Link key={c.id} href={q({ campaign: c.id })} className={chip(campaign === c.id)}>
                <span className="mr-1 inline-block h-2 w-2 rounded-full" style={{ background: c.color }} aria-hidden="true" />{c.name}
              </Link>
            ))}
          </>
        )}
      </div>

      {allCreatives.length === 0 ? (
        <p className="rounded-lg border border-dashed border-line-strong px-4 py-10 text-center text-ink-2">
          No creatives yet. Add your first idea: a working title and the angle is enough.
        </p>
      ) : view === "planning" ? (
        <Planning creatives={creatives} week={week} campaigns={campaignMap} canWrite={!session.preview && session.access.canAnywhere("creative.write")}
          nav={{ prev: q({ week: addDays(week, -28) }), next: q({ week: addDays(week, 28) }), today: q({ week: today }) }} />
      ) : view === "list" ? (
        <div className="overflow-x-auto rounded-lg border border-line">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="bg-bg-subtle text-left text-xs text-ink-2">
              <tr>{["Creative", "Stage", "Format", "Maker", "Versions", "Due"].map((h) => <th key={h} className="px-4 py-2 font-medium">{h}</th>)}</tr>
            </thead>
            <tbody>
              {creatives.map((c) => (
                <tr key={c.id} className="border-t border-line hover:bg-bg-subtle">
                  <td className="px-4 py-2.5">
                    <Link href={`/creative/${c.number}`} className="flex flex-col">
                      <span className="font-medium hover:text-brand">{c.title}</span>
                      <span className="font-mono text-[11px] text-ink-2">{creativeId(c.number)} · {CHANNEL_LABEL[c.channel]}</span>
                    </Link>
                  </td>
                  <td className="px-4 py-2.5"><span className="flex items-center gap-2"><span className={cn("h-2 w-2 rounded-full", STAGE_DOT[c.stage])} />{STAGES.find((s) => s.id === c.stage)?.label}</span></td>
                  <td className="px-4 py-2.5 text-ink-body">{FORMAT_LABEL[c.format]}</td>
                  <td className="px-4 py-2.5">{c.assignee ? <span className="flex items-center gap-2"><Avatar name={personName(c.assignee)} src={c.assignee.avatar_url} size={20} />{personName(c.assignee)}</span> : <span className="text-ink-2">—</span>}</td>
                  <td className="px-4 py-2.5 text-ink-body">{c.version_count ? `v${c.version_count}${c.latest_review ? ` · ${REVIEW_LABEL[c.latest_review]}` : ""}` : "—"}</td>
                  <td className={cn("px-4 py-2.5", c.due_date && c.due_date < today && !["approved", "live"].includes(c.stage) ? "font-medium text-danger" : "text-ink-body")}>{c.due_date ? formatDue(c.due_date) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <CreativeBoard creatives={creatives} />
      )}
    </div>
  );
}
