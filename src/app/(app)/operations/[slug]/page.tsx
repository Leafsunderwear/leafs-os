import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink, FileText, PencilLine, Target } from "lucide-react";
import { canSeeHub, peopleByDepartment } from "../hub-grid";
import { ImportDocsButton } from "./import-button";
import { GoalStatusBadge, ProgressBar } from "@/components/goal-bits";
import { Markdown } from "@/components/markdown";
import { personName } from "@/components/people";
import { Avatar, cn } from "@/components/ui/primitives";
import { Icon } from "@/components/ui/icon";
import { hubBySlug, hubDepartments, hubDocs } from "@/lib/departments";
import { getGoals, goalProgress } from "@/lib/modules";
import type { IconName } from "@/lib/nav";
import { getTemplates } from "@/lib/operations";
import { getDepartments, getPeople } from "@/lib/projects";
import { getSession } from "@/lib/session";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  return { title: hubBySlug(slug)?.title ?? "Department" };
}

/** Words that tie an onboarding template to a hub (templates have no department of their own). */
const TEMPLATE_MATCH: Record<string, RegExp> = {
  "customer-success": /customer success|support|\bcs\b/i,
  creative: /editor|creative|video/i,
  marketing: /marketing|media buy/i,
  operations: /operations|finance/i,
};

export default async function HubPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ doc?: string }> }) {
  const { slug } = await params;
  const { doc: docKey } = await searchParams;
  const hub = hubBySlug(slug);
  if (!hub) notFound();
  const [session, departments, people, members] = await Promise.all([getSession(), getDepartments(), getPeople(), peopleByDepartment()]);
  const depts = hubDepartments(slug, departments);
  const ids = depts.map((d) => d.id);
  if (!canSeeHub(session, ids)) notFound();
  const dept = depts[0];
  const color = dept?.color ?? "#005c28";
  const canOps = session.access.canAny(["ops.read", "ops.write"]);
  const [{ docs, notImported }, goals, templates] = await Promise.all([
    hubDocs(slug, ids),
    session.access.canAnywhere("company.read") ? getGoals() : Promise.resolve([]),
    canOps ? getTemplates() : Promise.resolve([]),
  ]);
  const team = ids.flatMap((id) => members.get(id) ?? []).map((id) => people.find((p) => p.id === id)).filter((p) => !!p);
  const lead = dept?.lead_id ? people.find((p) => p.id === dept.lead_id) : undefined;
  const deptGoals = goals.filter((g) => g.level === "department" && g.department_id && ids.includes(g.department_id) && !g.parent_id);
  const hubTemplates = templates.filter((t) => TEMPLATE_MATCH[slug]?.test(`${t.title} ${t.role_label ?? ""}`));
  const sections = [...new Set(docs.map((d) => d.section))];
  const current = docs.find((d) => d.key === docKey) ?? null;
  const canImport = notImported > 0 && !session.preview && !!dept && session.access.can("wiki.write", dept.id);

  return (
    <div className="flex flex-col gap-6">
      <Link href="/operations" className="flex w-fit items-center gap-1.5 text-sm text-ink-2 hover:text-ink"><ArrowLeft size={14} />All departments</Link>

      <header className="relative overflow-hidden rounded-2xl px-6 py-7 text-white" style={{ background: `linear-gradient(120deg, ${color} 0%, color-mix(in srgb, ${color} 50%, #000) 100%)` }}>
        <div aria-hidden="true" className="absolute -right-10 -top-16 h-64 w-64 rounded-full opacity-15" style={{ background: "radial-gradient(circle, #fff 0%, transparent 70%)" }} />
        <div className="relative flex flex-wrap items-end justify-between gap-6">
          <div className="flex max-w-2xl flex-col gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/15 backdrop-blur"><Icon name={hub.icon as IconName} size={22} /></span>
            <div className="flex flex-col gap-1">
              <h1 className="text-[28px] font-semibold tracking-[-0.02em]">{hub.title}</h1>
              {dept?.tagline && <p className="text-white/80">{dept.tagline}</p>}
            </div>
          </div>
          <dl className="flex gap-6 text-sm">
            <div className="flex flex-col"><dt className="text-white/70">Pages</dt><dd className="text-xl font-semibold tabular-nums">{docs.length}</dd></div>
            <div className="flex flex-col"><dt className="text-white/70">People</dt><dd className="text-xl font-semibold tabular-nums">{team.length}</dd></div>
            <div className="flex flex-col"><dt className="text-white/70">Goals</dt><dd className="text-xl font-semibold tabular-nums">{deptGoals.length}</dd></div>
          </dl>
        </div>
      </header>

      {canImport && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-bg-subtle px-4 py-3">
          <p className="text-sm text-ink-body"><span className="font-medium">{notImported} {notImported === 1 ? "page comes" : "pages come"} from Notion.</span> Import them into the Wiki to edit them in LEAFS OS.</p>
          <ImportDocsButton slug={slug} />
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
        <aside className="flex flex-col gap-5 lg:sticky lg:top-24 lg:self-start">
          <nav aria-label={`${hub.title} pages`} className="flex flex-col gap-4">
            <Link href={`/operations/${slug}`} aria-current={!current ? "page" : undefined}
              className={cn("rounded-lg px-3 py-2 text-sm", !current ? "bg-bg-muted font-medium" : "text-ink-body hover:bg-bg-subtle")}>Overview</Link>
            {sections.map((s) => (
              <div key={s} className="flex flex-col gap-0.5">
                <span className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-2">{s}</span>
                {docs.filter((d) => d.section === s).map((d) => (
                  <Link key={d.key} href={`/operations/${slug}?doc=${encodeURIComponent(d.key)}`} aria-current={current?.key === d.key ? "page" : undefined}
                    className={cn("flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm", current?.key === d.key ? "bg-bg-muted font-medium text-ink" : "text-ink-body hover:bg-bg-subtle")}>
                    <FileText size={14} className="shrink-0 text-ink-2" aria-hidden="true" /><span className="truncate">{d.title}</span>
                  </Link>
                ))}
              </div>
            ))}
          </nav>
        </aside>

        <div className="min-w-0">
          {current ? (
            <article className="flex flex-col gap-5 rounded-2xl border border-line px-6 py-6 md:px-10 md:py-8">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
                <div className="flex flex-col gap-1">
                  <span className="text-xs font-medium uppercase tracking-[0.08em]" style={{ color }}>{current.section}</span>
                  <h2 className="text-[24px] font-semibold tracking-[-0.02em]">{current.title}</h2>
                  {current.updatedAt && <span className="text-xs text-ink-2">Updated {new Date(current.updatedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</span>}
                </div>
                <div className="flex items-center gap-2">
                  {current.wikiId && <Link href={`/wiki/${current.wikiId}?edit=1`} className="flex items-center gap-1.5 rounded-md border border-line px-2.5 py-1.5 text-sm text-ink-body hover:bg-bg-subtle"><PencilLine size={14} />Edit in Wiki</Link>}
                  {current.source?.startsWith("http") && <a href={current.source} target="_blank" rel="noreferrer noopener" className="flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm text-ink-2 hover:bg-bg-subtle"><ExternalLink size={14} />Notion</a>}
                </div>
              </div>
              <Markdown className="hub-doc">{current.body}</Markdown>
            </article>
          ) : (
            <div className="flex flex-col gap-6">
              {dept?.description && <p className="max-w-3xl text-[15px] leading-relaxed text-ink-body">{dept.description}</p>}

              <section className="flex flex-col gap-3">
                <h2 className="text-[15px] font-semibold">Knowledge</h2>
                {docs.length === 0 ? <p className="rounded-xl border border-dashed border-line-strong px-4 py-8 text-center text-sm text-ink-2">No pages yet. Add one in the Wiki under this department.</p> : (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {docs.map((d) => (
                      <Link key={d.key} href={`/operations/${slug}?doc=${encodeURIComponent(d.key)}`}
                        className="group flex flex-col gap-2 rounded-xl border border-line p-4 transition hover:border-line-strong hover:bg-bg-subtle">
                        <span className="text-[11px] font-semibold uppercase tracking-[0.08em]" style={{ color }}>{d.section}</span>
                        <span className="font-medium group-hover:text-brand">{d.title}</span>
                        <span className="line-clamp-2 text-sm text-ink-2">{excerpt(d.body)}</span>
                      </Link>
                    ))}
                  </div>
                )}
              </section>

              <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                <section className="flex flex-col gap-3 rounded-xl border border-line p-4">
                  <h2 className="text-[15px] font-semibold">Team</h2>
                  {lead && <div className="flex items-center gap-2 text-sm"><Avatar name={personName(lead)} src={lead.avatar_url} size={28} /><span className="flex flex-col"><span className="font-medium">{personName(lead)}</span><span className="text-xs text-ink-2">Department lead</span></span></div>}
                  {team.length === 0 ? <p className="text-sm text-ink-2">Nobody is assigned to this department yet. Set a person&apos;s department under People.</p> : (
                    <ul className="flex flex-wrap gap-2">
                      {team.map((p) => <li key={p.id} className="flex items-center gap-2 rounded-full border border-line py-1 pl-1 pr-3 text-sm"><Avatar name={personName(p)} src={p.avatar_url} size={22} />{personName(p)}</li>)}
                    </ul>
                  )}
                </section>

                <section className="flex flex-col gap-3 rounded-xl border border-line p-4">
                  <div className="flex items-center justify-between"><h2 className="text-[15px] font-semibold">Goals</h2><Link href="/goals" className="text-xs text-ink-2 hover:text-ink">All goals →</Link></div>
                  {deptGoals.length === 0 ? <p className="text-sm text-ink-2">No department goals yet.</p> : (
                    <ul className="flex flex-col gap-3">
                      {deptGoals.slice(0, 4).map((g) => (
                        <li key={g.id}>
                          <Link href={`/goals/${g.id}`} className="flex flex-col gap-1.5">
                            <span className="flex items-center justify-between gap-2 text-sm"><span className="flex items-center gap-1.5 font-medium"><Target size={14} className="text-ink-2" />{g.title}</span><GoalStatusBadge status={g.status} /></span>
                            <ProgressBar pct={goalProgress(g)} status={g.status} />
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>

              {hubTemplates.length > 0 && (
                <section className="flex flex-col gap-3">
                  <h2 className="text-[15px] font-semibold">Onboarding</h2>
                  <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {hubTemplates.map((t) => (
                      <li key={t.id}><Link href={`/operations/templates/${t.id}`} className="flex flex-col gap-1 rounded-xl border border-line p-4 hover:border-line-strong hover:bg-bg-subtle"><span className="font-medium">{t.title}</span><span className="text-xs text-ink-2">{t.role_label ?? "Any role"} · {t.step_count} steps</span></Link></li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function excerpt(md: string) {
  return md.replace(/^>\s?/gm, "").replace(/[#*_`|>\-[\]]/g, " ").replace(/\(https?:[^)]+\)/g, "").replace(/\s+/g, " ").trim().slice(0, 180);
}
