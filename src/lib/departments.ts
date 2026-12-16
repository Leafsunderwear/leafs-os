import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import { isPreview } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import type { Department } from "@/lib/types";

/**
 * Department hubs (Operations). Each hub shows its department's knowledge: the pages imported from Notion
 * (kept in the repo under content/departments/<slug>/ and imported into the wiki, so they can be edited there)
 * plus any other wiki page in that department.
 */

/** The hubs Mitch chose (16 Dec). "operations" also covers Finance. */
export const HUBS = [
  { slug: "customer-success", title: "Customer Success", depts: ["customer-success"], icon: "headset" },
  { slug: "creative", title: "Creative & video editors", depts: ["creative"], icon: "film" },
  { slug: "marketing", title: "Marketing", depts: ["marketing"], icon: "megaphone" },
  { slug: "operations", title: "Operations & Finance", depts: ["operations", "finance"], icon: "box" },
] as const;
export type HubSlug = (typeof HUBS)[number]["slug"];
export const hubBySlug = (slug: string) => HUBS.find((h) => h.slug === slug);

export interface HubDoc {
  /** Stable key: the file name without extension, or the wiki page id for pages made in LEAFS OS. */
  key: string;
  title: string;
  section: string;
  body: string;
  source?: string;
  /** Wiki page holding this doc, once imported (then the wiki text is shown, so edits there count). */
  wikiId?: string;
  updatedAt?: string;
}

const CONTENT_DIR = path.join(process.cwd(), "content", "departments");

function parse(file: string, raw: string): Omit<HubDoc, "wikiId"> {
  const m = raw.match(/^---\n([\s\S]*?)\n---\n?/);
  const meta: Record<string, string> = {};
  if (m) for (const line of m[1].split("\n")) {
    const i = line.indexOf(":");
    if (i > 0) meta[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  return {
    key: file.replace(/\.md$/, ""),
    title: meta.title ?? file,
    section: meta.section ?? "Pages",
    source: meta.source,
    body: (m ? raw.slice(m[0].length) : raw).trim(),
  };
}

/** The docs shipped in the repo for one hub, in file order. */
export async function repoDocs(slug: string): Promise<Omit<HubDoc, "wikiId">[]> {
  const dir = path.join(CONTENT_DIR, slug);
  let files: string[] = [];
  try { files = (await fs.readdir(dir)).filter((f) => f.endsWith(".md")).sort(); } catch { return []; }
  return Promise.all(files.map(async (f) => parse(f, await fs.readFile(path.join(dir, f), "utf8"))));
}

interface WikiRow { id: string; title: string; body: string; section: string | null; source_url: string | null; department_id: string | null; updated_at: string; position: number }

/**
 * Docs for a hub: repo docs (replaced by their imported wiki copy when there is one), then the department's
 * other wiki pages. Wiki pages are read with the user's own client, so RLS decides what shows.
 */
export async function hubDocs(slug: string, deptIds: string[]): Promise<{ docs: HubDoc[]; notImported: number }> {
  const files = await repoDocs(slug);
  let rows: WikiRow[] = [];
  if (!isPreview && deptIds.length) {
    const supabase = await createClient();
    const { data } = await supabase.from("wiki_pages").select("id, title, body, section, source_url, department_id, updated_at, position")
      .in("department_id", deptIds).is("archived_at", null).order("position").order("title");
    rows = (data ?? []) as WikiRow[];
  }
  const bySource = new Map(rows.filter((r) => r.source_url).map((r) => [r.source_url!, r]));
  const used = new Set<string>();
  let notImported = 0;
  const docs: HubDoc[] = files.map((f) => {
    const w = bySource.get(sourceKey(slug, f));
    if (!w) { notImported++; return f; }
    used.add(w.id);
    return { ...f, title: w.title, body: w.body, section: w.section ?? f.section, wikiId: w.id, updatedAt: w.updated_at };
  });
  for (const r of rows) {
    if (used.has(r.id)) continue;
    docs.push({ key: r.id, title: r.title, section: r.section ?? "More pages", body: r.body, wikiId: r.id, updatedAt: r.updated_at });
  }
  return { docs, notImported };
}

/** The address an imported page is remembered by: its Notion source, or a repo path for docs without one. */
export function sourceKey(slug: string, doc: { key: string; source?: string }) {
  return doc.source?.startsWith("http") ? doc.source : `repo:${slug}/${doc.key}`;
}

/** Department records for a hub (Operations & Finance has two). */
export function hubDepartments(slug: string, departments: Department[]) {
  const hub = hubBySlug(slug);
  return hub ? departments.filter((d) => (hub.depts as readonly string[]).includes(d.slug)) : [];
}
