import "server-only";
import { isPreview } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import type { Person } from "@/lib/types";

export interface OnboardingTemplate { id: string; title: string; role_label: string | null; description: string | null; source_url: string | null; step_count: number }
export interface OnboardingStep { id: string; template_id: string; section: string; title: string; detail: string | null; link: string | null; position: number }
export interface Onboarding {
  id: string; template_id: string; template_title: string; person_id: string | null; person_name: string;
  buddy: Person | null; start_date: string; completed_at: string | null; done: number; total: number;
}
export interface Tool {
  id: string; name: string; category: string; used_for: string | null; url: string | null; owner: Person | null;
  cost_monthly: number | null; credentials_location: string | null; notes: string | null;
  access: { person: Person; level: "admin" | "user" | "viewer" }[];
}

const PERSON = "id, full_name, email, avatar_url";

export async function getTemplates(): Promise<OnboardingTemplate[]> {
  if (isPreview) return DEMO_TEMPLATES;
  const supabase = await createClient();
  const { data } = await supabase.from("onboarding_templates").select("id, title, role_label, description, source_url, steps:onboarding_steps(count)")
    .is("archived_at", null).order("title");
  return ((data ?? []) as unknown as (Omit<OnboardingTemplate, "step_count"> & { steps: { count: number }[] })[])
    .map(({ steps, ...t }) => ({ ...t, step_count: steps[0]?.count ?? 0 }));
}

export async function getTemplate(id: string): Promise<{ template: OnboardingTemplate; steps: OnboardingStep[] } | null> {
  if (isPreview) {
    const template = DEMO_TEMPLATES.find((t) => t.id === id);
    return template ? { template, steps: DEMO_STEPS.filter((s) => s.template_id === id) } : null;
  }
  const supabase = await createClient();
  const [{ data: t }, { data: steps }] = await Promise.all([
    supabase.from("onboarding_templates").select("id, title, role_label, description, source_url").eq("id", id).maybeSingle(),
    supabase.from("onboarding_steps").select("*").eq("template_id", id).order("position"),
  ]);
  if (!t) return null;
  return { template: { ...(t as Omit<OnboardingTemplate, "step_count">), step_count: steps?.length ?? 0 }, steps: (steps ?? []) as OnboardingStep[] };
}

export async function getOnboardings(): Promise<Onboarding[]> {
  if (isPreview) return DEMO_ONBOARDINGS;
  const supabase = await createClient();
  const { data } = await supabase.from("onboardings")
    .select(`id, template_id, person_id, person_name, start_date, completed_at, template:onboarding_templates(title, steps:onboarding_steps(count)),
      buddy:profiles!onboardings_buddy_id_fkey(${PERSON}), progress:onboarding_progress(count)`)
    .order("start_date", { ascending: false });
  type Raw = { id: string; template_id: string; person_id: string | null; person_name: string; start_date: string; completed_at: string | null;
    template: { title: string; steps: { count: number }[] } | null; buddy: Person | null; progress: { count: number }[] };
  return ((data ?? []) as unknown as Raw[]).map((o) => ({
    id: o.id, template_id: o.template_id, template_title: o.template?.title ?? "Onboarding", person_id: o.person_id, person_name: o.person_name,
    buddy: o.buddy, start_date: o.start_date, completed_at: o.completed_at, done: o.progress[0]?.count ?? 0, total: o.template?.steps[0]?.count ?? 0,
  }));
}

export async function getOnboarding(id: string): Promise<{ onboarding: Onboarding; steps: OnboardingStep[]; done: Map<string, string> } | null> {
  if (isPreview) {
    const onboarding = DEMO_ONBOARDINGS.find((o) => o.id === id);
    if (!onboarding) return null;
    const steps = DEMO_STEPS.filter((s) => s.template_id === onboarding.template_id);
    return { onboarding, steps, done: new Map(steps.slice(0, onboarding.done).map((s) => [s.id, "2026-12-10T10:00:00Z"])) };
  }
  const all = await getOnboardings();
  const onboarding = all.find((o) => o.id === id);
  if (!onboarding) return null;
  const supabase = await createClient();
  const [{ data: steps }, { data: progress }] = await Promise.all([
    supabase.from("onboarding_steps").select("*").eq("template_id", onboarding.template_id).order("position"),
    supabase.from("onboarding_progress").select("step_id, done_at").eq("onboarding_id", id),
  ]);
  return { onboarding, steps: (steps ?? []) as OnboardingStep[], done: new Map((progress ?? []).map((p) => [p.step_id as string, p.done_at as string])) };
}

export async function getTools(): Promise<Tool[]> {
  if (isPreview) return DEMO_TOOLS;
  const supabase = await createClient();
  const { data } = await supabase.from("tools")
    .select(`id, name, category, used_for, url, cost_monthly, credentials_location, notes, owner:profiles!tools_owner_id_fkey(${PERSON}),
      access:tool_access(level, person:profiles!tool_access_user_id_fkey(${PERSON}))`)
    .order("category").order("name");
  type Raw = Omit<Tool, "access" | "cost_monthly"> & { cost_monthly: string | number | null; access: { level: Tool["access"][number]["level"]; person: Person | null }[] };
  return ((data ?? []) as unknown as Raw[]).map((t) => ({
    ...t, cost_monthly: t.cost_monthly === null ? null : Number(t.cost_monthly),
    access: t.access.filter((a) => a.person).map((a) => ({ person: a.person!, level: a.level })),
  }));
}

/** Sections in the order of their first step. */
export function sections(steps: OnboardingStep[]) {
  const out: { name: string; steps: OnboardingStep[] }[] = [];
  for (const s of [...steps].sort((a, b) => a.position - b.position)) {
    const sec = out.find((x) => x.name === s.section);
    if (sec) sec.steps.push(s); else out.push({ name: s.section, steps: [s] });
  }
  return out;
}

// ---- demo (preview mode only) ----
const P = (id: string, name: string): Person => ({ id, full_name: name, email: `${name.toLowerCase()}@leafs-underwear.com`, avatar_url: null });
const DEMO_TEMPLATES: OnboardingTemplate[] = [
  { id: "tpl-editor", title: "Video editor onboarding", role_label: "Video Editor", description: "The first weeks are about getting aligned fast.", source_url: null, step_count: 6 },
  { id: "tpl-cs", title: "Customer Success first week", role_label: "Customer Success Agent", description: "Tick off each item as you go.", source_url: null, step_count: 0 },
];
const DEMO_STEPS: OnboardingStep[] = [
  ["Week 1", "Read the full Video Editor System hub"], ["Week 1", "Get access to the Creative Studio"], ["Week 1", "Plan a call with Mitch about best performing ads"],
  ["Week 1", "Receive your first brief"], ["Preview rule (first weeks)", "Send a short snippet of the voiceover"], ["Preview rule (first weeks)", "Send the avatars you plan to use"],
].map(([section, title], i) => ({ id: `st-${i}`, template_id: "tpl-editor", section, title, detail: null, link: null, position: i }));
const DEMO_ONBOARDINGS: Onboarding[] = [
  { id: "ob-1", template_id: "tpl-editor", template_title: "Video editor onboarding", person_id: "u-jordy", person_name: "Jordy", buddy: P("u-mitch", "Mitch"), start_date: "2026-12-08", completed_at: null, done: 3, total: 6 },
];
const DEMO_TOOLS: Tool[] = [
  { id: "tl-1", name: "Shopify", category: "Store", used_for: "Orders, fulfilment status, refunds, discount codes", url: "https://admin.shopify.com", owner: P("u-nick", "Nick"), cost_monthly: 36, credentials_location: "Staff accounts — 1Password › Shared", notes: null, access: [{ person: P("u-nick", "Nick"), level: "admin" }, { person: P("u-sanne", "Sanne"), level: "user" }] },
  { id: "tl-2", name: "Commslayer", category: "Customer service", used_for: "All customer emails, AI replies", url: "https://app.commslayer.com", owner: P("u-nick", "Nick"), cost_monthly: 99, credentials_location: "Access via Nick", notes: null, access: [{ person: P("u-sanne", "Sanne"), level: "user" }] },
];
