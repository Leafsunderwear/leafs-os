"use server";

import { isPreview } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

export interface SearchHit {
  type: "task" | "project" | "wiki" | "creative" | "goal" | "person" | "event";
  title: string;
  subtitle: string;
  href: string;
}

/** Searches everything the user may read (RLS applies to every query). At most 5 hits per kind. */
export async function searchAll(raw: string): Promise<SearchHit[]> {
  const q = raw.trim().slice(0, 80);
  if (q.length < 2) return [];
  // Characters that would break PostgREST filter syntax are dropped; wildcards are escaped.
  const like = `%${q.replace(/[,()"'*:]/g, " ").replace(/[%_\\]/g, (c) => `\\${c}`)}%`;

  if (isPreview) {
    const { demoTasks } = await import("@/lib/demo");
    const { demoWikiPages, demoCreatives } = await import("@/lib/demo-studio");
    const m = (s: string) => s.toLowerCase().includes(q.toLowerCase());
    return [
      ...demoTasks.filter((t) => m(t.title) || m(t.identifier)).slice(0, 5).map((t) => ({ type: "task" as const, title: t.title, subtitle: t.identifier, href: `/tasks/${t.identifier}` })),
      ...demoCreatives.filter((c) => m(c.title)).slice(0, 5).map((c) => ({ type: "creative" as const, title: c.title, subtitle: `CR-${c.number}`, href: `/creative/${c.number}` })),
      ...demoWikiPages.filter((p) => m(p.title) || m(p.body)).slice(0, 5).map((p) => ({ type: "wiki" as const, title: p.title, subtitle: "Wiki", href: `/wiki/${p.id}` })),
    ];
  }

  const supabase = await createClient();
  const terms = q.toLowerCase().match(/[\p{L}\p{N}]+/gu)?.slice(0, 6) ?? [];
  const fts = terms.map((t) => `${t}:*`).join(" & ");
  const idMatch = q.match(/^([a-z]{1,10})-(\d+)$/i);
  const crMatch = q.match(/^cr-?(\d+)$/i);

  const [tasks, projects, wiki, creatives, goals, people] = await Promise.all([
    idMatch && !crMatch
      ? supabase.from("tasks").select("identifier, title, project:projects(name)").eq("identifier", q.toUpperCase()).limit(1)
      : supabase.from("tasks").select("identifier, title, project:projects(name)").ilike("title", like).is("archived_at", null).order("updated_at", { ascending: false }).limit(5),
    supabase.from("projects").select("key, name").or(`name.ilike.${like},key.ilike.${like}`).is("archived_at", null).limit(4),
    fts ? supabase.from("wiki_pages").select("id, title").textSearch("search", fts, { config: "simple" }).is("archived_at", null).limit(5) : Promise.resolve({ data: [] }),
    crMatch
      ? supabase.from("creatives").select("number, title, stage").eq("number", Number(crMatch[1])).limit(1)
      : supabase.from("creatives").select("number, title, stage").ilike("title", like).limit(5),
    supabase.from("goals").select("id, title, period").ilike("title", like).is("archived_at", null).limit(3),
    supabase.from("profiles").select("id, full_name, email, title").or(`full_name.ilike.${like},email.ilike.${like}`).eq("status", "active").limit(4),
  ]);

  type T = { identifier: string; title: string; project: { name: string } | null };
  return [
    ...((tasks.data ?? []) as unknown as T[]).map((t) => ({ type: "task" as const, title: t.title, subtitle: `${t.identifier}${t.project ? ` · ${t.project.name}` : ""}`, href: `/tasks/${t.identifier}` })),
    ...((creatives.data ?? []) as { number: number; title: string; stage: string }[]).map((c) => ({ type: "creative" as const, title: c.title, subtitle: `CR-${c.number} · ${c.stage}`, href: `/creative/${c.number}` })),
    ...((wiki.data ?? []) as { id: string; title: string }[]).map((w) => ({ type: "wiki" as const, title: w.title, subtitle: "Wiki", href: `/wiki/${w.id}` })),
    ...((projects.data ?? []) as { key: string; name: string }[]).map((p) => ({ type: "project" as const, title: p.name, subtitle: p.key, href: `/projects/${p.key}` })),
    ...((goals.data ?? []) as { id: string; title: string; period: string | null }[]).map((g) => ({ type: "goal" as const, title: g.title, subtitle: g.period ?? "Goal", href: `/goals/${g.id}` })),
    ...((people.data ?? []) as { id: string; full_name: string | null; email: string; title: string | null }[]).map((p) => ({ type: "person" as const, title: p.full_name ?? p.email, subtitle: p.title ?? p.email, href: `/people#${p.id}` })),
  ];
}
