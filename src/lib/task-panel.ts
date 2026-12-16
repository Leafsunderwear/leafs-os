import "server-only";
import { isPreview } from "@/lib/env";
import { getTask, type TaskDetail } from "@/lib/projects";
import { createClient } from "@/lib/supabase/server";

/**
 * Everything the task panel on a board shows (feedback 16 Dec): the task itself, its files and web links,
 * and what it is linked to. Read with the user's own client, so RLS decides what appears.
 */

export type LinkType = "task" | "creative" | "goal" | "wiki_page" | "project";
export const LINK_LABEL: Record<LinkType, string> = { task: "Task", creative: "Creative", goal: "Goal", wiki_page: "Wiki page", project: "Board" };

export interface Attachment {
  id: string; kind: "file" | "link"; name: string; url: string | null; mime_type: string | null; size_bytes: number | null;
  created_at: string; author: string | null;
}
export interface LinkedItem { id: string; type: LinkType; targetId: string; title: string; sub: string | null; href: string; direction: "out" | "in" }
export interface TaskPanel extends TaskDetail { attachments: Attachment[]; links: LinkedItem[] }

const TABLE: Record<LinkType, string> = { task: "tasks", creative: "creatives", goal: "goals", wiki_page: "wiki_pages", project: "projects" };

/** Title, subtitle and address of linked items, looked up per type (items you cannot read are left out). */
export async function describeTargets(pairs: { type: LinkType; id: string }[]) {
  const out = new Map<string, { title: string; sub: string | null; href: string }>();
  if (isPreview || !pairs.length) return out;
  const supabase = await createClient();
  const by = (t: LinkType) => [...new Set(pairs.filter((p) => p.type === t).map((p) => p.id))];
  await Promise.all((Object.keys(TABLE) as LinkType[]).map(async (t) => {
    const ids = by(t);
    if (!ids.length) return;
    if (t === "task") {
      const { data } = await supabase.from("tasks").select("id, identifier, title, project:projects(key, name)").in("id", ids);
      for (const r of (data ?? []) as unknown as { id: string; identifier: string; title: string; project: { key: string; name: string } | null }[]) {
        out.set(`task:${r.id}`, { title: r.title, sub: `${r.identifier}${r.project ? ` · ${r.project.name}` : ""}`, href: r.project ? `/projects/${r.project.key}?task=${r.identifier}` : `/tasks/${r.identifier}` });
      }
    } else if (t === "creative") {
      const { data } = await supabase.from("creatives").select("id, number, title, stage").in("id", ids);
      for (const r of data ?? []) out.set(`creative:${r.id}`, { title: r.title, sub: `CR-${r.number} · ${r.stage}`, href: `/creative/${r.number}` });
    } else if (t === "goal") {
      const { data } = await supabase.from("goals").select("id, title, level").in("id", ids);
      for (const r of data ?? []) out.set(`goal:${r.id}`, { title: r.title, sub: `${r.level} goal`, href: `/goals/${r.id}` });
    } else if (t === "wiki_page") {
      const { data } = await supabase.from("wiki_pages").select("id, title").in("id", ids);
      for (const r of data ?? []) out.set(`wiki_page:${r.id}`, { title: r.title, sub: "Wiki", href: `/wiki/${r.id}` });
    } else {
      const { data } = await supabase.from("projects").select("id, key, name").in("id", ids);
      for (const r of data ?? []) out.set(`project:${r.id}`, { title: r.name, sub: `Board ${r.key}`, href: `/projects/${r.key}` });
    }
  }));
  return out;
}

export async function getTaskPanel(identifier: string): Promise<TaskPanel | null> {
  const detail = await getTask(identifier);
  if (!detail) return null;
  if (isPreview) return { ...detail, attachments: [], links: [] };
  const supabase = await createClient();
  const id = detail.task.id;
  const [{ data: files }, { data: out }, { data: inc }] = await Promise.all([
    supabase.from("task_attachments").select("id, kind, name, url, storage_path, mime_type, size_bytes, created_at, author:profiles!task_attachments_created_by_fkey(full_name, email)").eq("task_id", id).order("created_at"),
    supabase.from("entity_links").select("id, to_type, to_id").eq("from_type", "task").eq("from_id", id),
    supabase.from("entity_links").select("id, from_type, from_id").eq("to_type", "task").eq("to_id", id).eq("from_type", "task"),
  ]);
  type F = { id: string; kind: "file" | "link"; name: string; url: string | null; storage_path: string | null; mime_type: string | null; size_bytes: number | null; created_at: string; author: { full_name: string | null; email: string } | null };
  const rows = (files ?? []) as unknown as F[];
  const paths = rows.filter((r) => r.storage_path).map((r) => r.storage_path!);
  const signed = new Map<string, string>();
  if (paths.length) {
    const { data } = await supabase.storage.from("task-files").createSignedUrls(paths, 7200);
    for (const s of data ?? []) if (s.path && s.signedUrl) signed.set(s.path, s.signedUrl);
  }
  const attachments: Attachment[] = rows.map((r) => ({
    id: r.id, kind: r.kind, name: r.name, url: r.kind === "file" ? signed.get(r.storage_path!) ?? null : r.url,
    mime_type: r.mime_type, size_bytes: r.size_bytes, created_at: r.created_at, author: r.author?.full_name ?? r.author?.email ?? null,
  }));
  const pairs = [
    ...(out ?? []).map((l) => ({ link: l.id, type: l.to_type as LinkType, id: l.to_id as string, direction: "out" as const })),
    ...(inc ?? []).map((l) => ({ link: l.id, type: "task" as LinkType, id: l.from_id as string, direction: "in" as const })),
  ].filter((p) => p.type in TABLE);
  const info = await describeTargets(pairs.map((p) => ({ type: p.type, id: p.id })));
  const links: LinkedItem[] = pairs.flatMap((p) => {
    const i = info.get(`${p.type}:${p.id}`);
    return i ? [{ id: p.link, type: p.type, targetId: p.id, title: i.title, sub: i.sub, href: i.href, direction: p.direction }] : [];
  });
  return { ...detail, attachments, links };
}
