import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { KeyRound } from "lucide-react";
import { HubGrid } from "./hub-grid";
import { NewTemplateButton, StartOnboarding } from "./onboarding-forms";
import { OpsNav } from "./ops-nav";
import { ToolsTable } from "./tools-table";
import { AvatarStack } from "@/components/people";
import { isPreview } from "@/lib/env";
import { getOnboardings, getTemplates, getTools } from "@/lib/operations";
import { getPeople } from "@/lib/projects";
import { getSession } from "@/lib/session";

export const metadata: Metadata = { title: "Operations" };

export default async function OperationsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const session = await getSession();
  const canRead = session.access.canAny(["ops.read", "ops.write"]);
  const canWrite = session.access.canAnywhere("ops.write") && !isPreview;
  const { tab: t } = await searchParams;
  const tab = canRead && (t === "tools" || t === "onboardings") ? t : "hubs";
  const [onboardings, templates, tools, people] = await Promise.all([getOnboardings(), canRead ? getTemplates() : [], canRead && tab === "tools" ? getTools() : [], getPeople()]);
  if (!canRead && !session.access.canAny(["wiki.read", "assets.read", "assets.read_media"])) {
    // People without the Operations workspace only see their own onboarding.
    const mine = onboardings.find((o) => !o.completed_at) ?? onboardings[0];
    if (mine) redirect(`/operations/onboardings/${mine.id}`);
    redirect("/home");
  }
  if (tab === "hubs") {
    const mine = onboardings.find((o) => !o.completed_at && o.person_id === session.profile.id);
    return (
      <div className="flex flex-col gap-6">
        <OpsNav active="hubs" access={session.access} title="Operations"
          intro="The company hub. Every department has its own space with its SOPs, knowledge and people. The Wiki, brand assets, onboardings and tools live here too." />
        {mine && (
          <Link href={`/operations/onboardings/${mine.id}`} className="flex items-center justify-between gap-3 rounded-xl border border-brand/40 bg-brand-tint/50 px-4 py-3 hover:bg-brand-tint">
            <span className="flex flex-col"><span className="text-sm font-medium">Continue your onboarding</span><span className="text-xs text-ink-2">{mine.template_title} · {mine.done}/{mine.total} done</span></span>
            <span className="text-sm font-medium text-brand">Open →</span>
          </Link>
        )}
        <HubGrid />
      </div>
    );
  }
  const active = onboardings.filter((o) => !o.completed_at);
  const done = onboardings.filter((o) => o.completed_at);
  const monthly = tools.reduce((a, x) => a + (x.cost_monthly ?? 0), 0);

  return (
    <div className="flex flex-col gap-6">
      <OpsNav active={tab} access={session.access} title={tab === "tools" ? "Tools & access" : "Onboardings"}
        intro={tab === "tools" ? "Which tools we use, what they cost and who has access. Passwords never live here." : "Onboard new people step by step, from a template per role."} />
      {tab === "onboardings" ? (
        <>
          <section className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-[15px] font-semibold">In progress <span className="text-xs font-normal text-ink-2">{active.length}</span></h2>
              {canWrite && templates.length > 0 && <StartOnboarding templates={templates} people={people} />}
            </div>
            {active.length === 0 ? <p className="rounded-lg border border-dashed border-line-strong px-4 py-6 text-center text-sm text-ink-2">Nobody is onboarding right now.</p> : (
              <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
                {active.map((o) => {
                  const pct = o.total ? Math.round((o.done / o.total) * 100) : 0;
                  return (
                    <li key={o.id}>
                      <Link href={`/operations/onboardings/${o.id}`} className="flex flex-col gap-3 rounded-lg border border-line p-4 hover:border-line-strong hover:bg-bg-subtle">
                        <div className="flex items-start justify-between gap-2">
                          <span className="flex flex-col"><span className="font-medium">{o.person_name}</span><span className="text-xs text-ink-2">{o.template_title}</span></span>
                          {o.buddy && <span className="flex items-center gap-1.5 text-xs text-ink-2">Buddy <AvatarStack people={[o.buddy]} size={20} /></span>}
                        </div>
                        <div className="flex items-center gap-3">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-bg-muted" role="img" aria-label={`${pct}% done`}><div className="h-full bg-brand" style={{ width: `${pct}%` }} /></div>
                          <span className="text-xs tabular-nums text-ink-2">{o.done}/{o.total}</span>
                        </div>
                        <span className="text-xs text-ink-2">Started {new Date(`${o.start_date}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-[15px] font-semibold">Onboarding templates</h2>
              {canWrite && <NewTemplateButton />}
            </div>
            <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {templates.map((tpl) => (
                <li key={tpl.id}>
                  <Link href={`/operations/templates/${tpl.id}`} className="flex flex-col gap-1 rounded-lg border border-line p-4 hover:border-line-strong hover:bg-bg-subtle">
                    <span className="font-medium">{tpl.title}</span>
                    <span className="text-xs text-ink-2">{tpl.role_label ?? "Any role"} · {tpl.step_count} steps</span>
                    {tpl.description && <span className="line-clamp-2 text-sm text-ink-body">{tpl.description}</span>}
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          {done.length > 0 && (
            <section className="flex flex-col gap-2">
              <h2 className="text-[15px] font-semibold">Completed</h2>
              <ul className="flex flex-col divide-y divide-line rounded-lg border border-line">
                {done.map((o) => (
                  <li key={o.id}><Link href={`/operations/onboardings/${o.id}`} className="flex justify-between px-4 py-2.5 text-sm hover:bg-bg-subtle"><span>{o.person_name} · {o.template_title}</span><span className="text-ink-2">Completed</span></Link></li>
                ))}
              </ul>
            </section>
          )}
        </>
      ) : (
        <>
          <div className="flex items-start gap-3 rounded-lg border border-line bg-bg-subtle px-4 py-3 text-sm text-ink-body">
            <KeyRound size={16} className="mt-0.5 shrink-0 text-ink-2" />
            <p>Passwords are never stored in LEAFS OS. Keep them in a password manager (1Password or Bitwarden Teams, with a shared vault per team) and note here <span className="font-medium">where</span> they live.</p>
          </div>
          <ToolsTable tools={tools} people={people} canWrite={canWrite} monthly={monthly} />
        </>
      )}
    </div>
  );
}
