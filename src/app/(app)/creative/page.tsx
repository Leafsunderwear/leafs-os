import Link from "next/link";
import type { Metadata } from "next";
import { AlertCircle, Clock3, RotateCcw, UserX } from "lucide-react";
import { CreativeBoard } from "./board";
import { FilterBar } from "./filter-bar";
import { NewCreativeForm } from "./new-creative-form";
import { Planning } from "./planning";
import { getCampaigns } from "@/lib/marketing";
import { personName } from "@/components/people";
import { Avatar, cn, formatDue } from "@/components/ui/primitives";
import { CHANNEL_LABEL, FORMAT_LABEL, PRODUCT_OPTIONS, REVIEW_LABEL, STAGES, STAGE_DOT, creativeId, nextStep } from "@/lib/creative-meta";
import { getDepartments, getPeople } from "@/lib/projects";
import { getSession } from "@/lib/session";
import { getCreatives } from "@/lib/studio";
import { addDays } from "@/lib/time";
import type { Creative } from "@/lib/types";

export const metadata: Metadata = { title: "Creative Management" };

type Focus = "review" | "changes" | "overdue" | "nomaker";
type Params = { view?: string; who?: string; format?: string; new?: string; week?: string; campaign?: string; q?: string; stage?: string; product?: string; focus?: string };

const isDone = (c: Creative) => ["approved", "live", "archived"].includes(c.stage);

export default async function CreativePage({ searchParams }: { searchParams: Promise<Params> }) {
  const sp = await searchParams;
  const { view = "planning", who = "all", format = "all", new: openNew, week = new Date().toISOString().slice(0, 10), campaign = "all", q = "", stage = "all", product = "all" } = sp;
  const focus = (["review", "changes", "overdue", "nomaker"].includes(sp.focus ?? "") ? sp.focus : undefined) as Focus | undefined;
  const [session, all, people, departments, campaignList] = await Promise.all([getSession(), getCreatives(), getPeople(), getDepartments(), getCampaigns()]);
  const today = new Date().toISOString().slice(0, 10);
  const me = session.profile.id;

  const is: Record<Focus, (c: Creative) => boolean> = {
    review: (c) => c.stage === "review" && c.latest_review === "pending",
    changes: (c) => c.latest_review === "changes_requested" && !isDone(c),
    overdue: (c) => !!c.due_date && c.due_date < today && !isDone(c),
    nomaker: (c) => ["brief", "production"].includes(c.stage) && !c.assignee_id,
  };
  const needle = q.trim().toLowerCase();
  const creatives = all
    .filter((c) => !needle || c.title.toLowerCase().includes(needle) || creativeId(c.number).toLowerCase().includes(needle) || (c.product ?? "").toLowerCase().includes(needle))
    .filter((c) => who === "all" || (who === "mine" ? c.assignee_id === me || c.owner_id === me : c.assignee_id === who))
    .filter((c) => format === "all" || c.format === format)
    .filter((c) => stage === "all" || c.stage === stage)
    .filter((c) => product === "all" || c.product === product)
    .filter((c) => campaign === "all" || c.campaign_id === campaign)
    .filter((c) => !focus || is[focus](c));

  const creativeDept = departments.find((d) => d.slug === "creative");
  const deptId = creativeDept?.id ?? departments.find((d) => session.access.can("creative.write", d.id))?.id ?? "";
  const canCreate = session.preview || (!!deptId && session.access.can("creative.write", deptId));
  const campaignMap = Object.fromEntries(campaignList.map((c) => [c.id, { name: c.name, color: c.color }]));
  const openCampaigns = campaignList.filter((c) => c.status !== "cancelled");

  const keep = { view, who, format, campaign, q, stage, product, ...(focus ? { focus } : {}), ...(view === "planning" ? { week } : {}) };
  const href = (patch: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...keep, ...patch })) if (v && v !== "all") p.set(k, v);
    return `/creative?${p.toString()}`;
  };

  const tiles: { id: Focus; label: string; hint: string; icon: typeof Clock3; tone: string }[] = [
    { id: "review", label: "To review", hint: "A version is waiting for a decision", icon: Clock3, tone: "text-[#6b3a99]" },
    { id: "changes", label: "Changes requested", hint: "Maker needs to upload a new version", icon: RotateCcw, tone: "text-warn-ink" },
    { id: "overdue", label: "Overdue", hint: "Past the due date, not approved", icon: AlertCircle, tone: "text-danger" },
    { id: "nomaker", label: "No maker", hint: "In brief or production without a maker", icon: UserX, tone: "text-ink-2" },
  ];
  const makers = people.filter((p) => all.some((c) => c.assignee_id === p.id));
  const products = [...new Set([...PRODUCT_OPTIONS, ...all.map((c) => c.product).filter((p): p is string => !!p)])];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-[26px] font-semibold tracking-[-0.02em]">Creative Management</h1>
          <p className="text-ink-2">Every creative from idea to live: who makes it, when it is due and what has to happen next.</p>
        </div>
        <nav aria-label="View" className="flex rounded-md border border-line p-0.5">
          {[["planning", "Planning"], ["board", "Pipeline"], ["list", "List"]].map(([id, label]) => (
            <Link key={id} href={href({ view: id })} aria-current={view === id ? "page" : undefined}
              className={cn("rounded px-3 py-1.5 text-sm", view === id ? "bg-bg-muted font-medium" : "text-ink-2 hover:text-ink")}>{label}</Link>
          ))}
        </nav>
      </div>

      {canCreate && <NewCreativeForm open={openNew === "1"} people={people} departmentId={deptId} campaigns={openCampaigns.map((c) => ({ id: c.id, name: c.name }))} />}

      <section aria-label="Needs attention" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map((t) => {
          const n = all.filter(is[t.id]).length;
          const on = focus === t.id;
          const Icon = t.icon;
          return (
            <Link key={t.id} href={on ? href({ focus: undefined }) : href({ focus: t.id, view: "list" })} aria-pressed={on}
              className={cn("flex flex-col gap-1 rounded-lg border px-4 py-3 transition-colors",
                on ? "border-brand bg-brand-tint" : n ? "border-line hover:border-line-strong" : "border-line opacity-60 hover:opacity-100")}>
              <span className={cn("flex items-center gap-1.5 text-xs font-medium", n ? t.tone : "text-ink-2")}><Icon size={14} />{t.label}</span>
              <span className="text-2xl font-semibold tabular-nums">{n}</span>
              <span className="text-[11px] text-ink-2">{on ? "Showing these · click to clear" : t.hint}</span>
            </Link>
          );
        })}
      </section>

      <FilterBar filters={[
        { name: "who", label: "Maker", options: [{ value: "mine", label: "Mine" }, ...makers.map((p) => ({ value: p.id, label: personName(p) }))] },
        { name: "stage", label: "Stage", options: STAGES.map((s) => ({ value: s.id, label: s.label })) },
        { name: "product", label: "Product", options: products.map((p) => ({ value: p, label: p })) },
        { name: "format", label: "Format", options: Object.entries(FORMAT_LABEL).map(([value, label]) => ({ value, label })) },
        ...(openCampaigns.length ? [{ name: "campaign", label: "Campaign", options: openCampaigns.map((c) => ({ value: c.id, label: c.name })) }] : []),
      ]} />

      {all.length === 0 ? (
        <p className="rounded-lg border border-dashed border-line-strong px-4 py-10 text-center text-ink-2">
          No creatives yet. Click “New creative”: a code and the product are enough to start.
        </p>
      ) : creatives.length === 0 ? (
        <p className="rounded-lg border border-dashed border-line-strong px-4 py-10 text-center text-ink-2">No creatives match these filters.</p>
      ) : view === "planning" ? (
        <Planning creatives={creatives} week={week} campaigns={campaignMap} canWrite={!session.preview && session.access.canAnywhere("creative.write")}
          nav={{ prev: href({ week: addDays(week, -28) }), next: href({ week: addDays(week, 28) }), today: href({ week: today }) }} />
      ) : view === "list" ? (
        <CreativeList creatives={creatives} campaigns={campaignMap} today={today} />
      ) : (
        <CreativeBoard creatives={creatives} />
      )}
    </div>
  );
}

/** List grouped by stage, soonest due first — readable with many creatives at once. */
function CreativeList({ creatives, campaigns, today }: { creatives: Creative[]; campaigns: Record<string, { name: string; color: string }>; today: string }) {
  const byDue = (a: Creative, b: Creative) => (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999") || b.number - a.number;
  return (
    <div className="flex flex-col gap-6">
      {STAGES.map((s) => {
        const rows = creatives.filter((c) => c.stage === s.id).sort(byDue);
        if (!rows.length) return null;
        return (
          <section key={s.id} className="flex flex-col gap-2">
            <h2 className="flex items-center gap-2 text-[13px] font-semibold"><span className={cn("h-2 w-2 rounded-full", STAGE_DOT[s.id])} />{s.label}<span className="font-normal text-ink-2">{rows.length}</span></h2>
            <div className="overflow-x-auto rounded-lg border border-line">
              <table className="w-full min-w-[900px] table-fixed text-sm">
                <colgroup><col className="w-[22%]" /><col className="w-[15%]" /><col className="w-[22%]" /><col className="w-[13%]" /><col className="w-[14%]" /><col className="w-[14%]" /></colgroup>
                <thead className="bg-bg-subtle text-left text-xs text-ink-2">
                  <tr>{["Creative", "Product", "Next step", "Maker", "Campaign", "Due"].map((h) => <th key={h} className="px-4 py-2 font-medium">{h}</th>)}</tr>
                </thead>
                <tbody>
                  {rows.map((c) => {
                    const step = nextStep(c);
                    const late = c.due_date && c.due_date < today && !isDone(c);
                    const camp = c.campaign_id ? campaigns[c.campaign_id] : undefined;
                    return (
                      <tr key={c.id} className="border-t border-line hover:bg-bg-subtle">
                        <td className="px-4 py-2.5">
                          <Link href={`/creative/${c.number}`} className="flex flex-col">
                            <span className="truncate font-mono font-medium hover:text-brand">{c.title}</span>
                            <span className="text-[11px] text-ink-2">{creativeId(c.number)} · {FORMAT_LABEL[c.format]} · {CHANNEL_LABEL[c.channel]}</span>
                          </Link>
                        </td>
                        <td className="truncate px-4 py-2.5 text-ink-body">{c.product ?? "—"}</td>
                        <td className="px-4 py-2.5">
                          <span className={cn("block truncate", step.who === "reviewer" ? "font-medium text-[#6b3a99] [[data-theme=dark]_&]:text-[#c9a6ea]" : c.latest_review === "changes_requested" && !isDone(c) ? "text-warn-ink" : "text-ink-body")}>{step.text}</span>
                          {c.version_count > 0 && <span className="text-[11px] text-ink-2">v{c.version_count}{c.latest_review ? ` · ${REVIEW_LABEL[c.latest_review]}` : ""}</span>}
                        </td>
                        <td className="px-4 py-2.5">{c.assignee ? <span className="flex min-w-0 items-center gap-2"><Avatar name={personName(c.assignee)} src={c.assignee.avatar_url} size={20} /><span className="truncate">{personName(c.assignee)}</span></span> : <span className="text-ink-2">—</span>}</td>
                        <td className="truncate px-4 py-2.5 text-ink-body">{camp ? <span className="flex items-center gap-1.5"><span className="h-2 w-2 shrink-0 rounded-full" style={{ background: camp.color }} /><span className="truncate">{camp.name}</span></span> : <span className="text-ink-2">—</span>}</td>
                        <td className={cn("px-4 py-2.5", late ? "font-medium text-danger" : "text-ink-body")}>{c.due_date ? formatDue(c.due_date) : "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        );
      })}
    </div>
  );
}
