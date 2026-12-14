import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Checklist } from "./checklist";
import { isPreview } from "@/lib/env";
import { getOnboarding, sections } from "@/lib/operations";
import { getSession } from "@/lib/session";

export const metadata: Metadata = { title: "Onboarding" };

export default async function OnboardingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [session, data] = await Promise.all([getSession(), getOnboarding(id)]);
  if (!data) notFound();
  const { onboarding: o, steps, done } = data;
  const me = session.profile.id;
  const canTick = !isPreview && (session.access.canAnywhere("ops.write") || session.access.canAnywhere("ops.read") || o.person_id === me || o.buddy?.id === me);
  const canComplete = !isPreview && session.access.canAnywhere("ops.write");
  const showBack = session.access.canAny(["ops.read", "ops.write"]);

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <div className="flex flex-col gap-2">
        {showBack && <Link href="/operations" className="text-sm text-ink-2 hover:text-ink">← Operations</Link>}
        <h1 className="text-[26px] font-semibold tracking-[-0.02em]">{o.person_id === me ? "Your onboarding" : `Onboarding · ${o.person_name}`}</h1>
        <p className="text-ink-2">{o.template_title}{o.buddy ? ` · buddy: ${o.buddy.full_name ?? o.buddy.email}` : ""} · started {new Date(`${o.start_date}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}</p>
      </div>
      <Checklist onboardingId={o.id} sections={sections(steps).map((s) => ({ name: s.name, steps: s.steps.map((x) => ({ ...x, done: done.has(x.id) })) }))}
        canTick={canTick} canComplete={canComplete} completed={!!o.completed_at} />
    </div>
  );
}
