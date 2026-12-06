import Link from "next/link";
import type { Metadata } from "next";
import { NewPageButton } from "./new-page-button";
import { relativeTime } from "@/components/ui/primitives";
import { getDepartments } from "@/lib/projects";
import { getSession } from "@/lib/session";
import { getWikiTree } from "@/lib/studio";

export const metadata: Metadata = { title: "Wiki" };

export default async function WikiHome() {
  const [session, pages, departments] = await Promise.all([getSession(), getWikiTree(), getDepartments()]);
  const deptName = new Map(departments.map((d) => [d.id, d.name]));
  const spaces = [{ id: null, name: "Company" }, ...departments.map((d) => ({ id: d.id, name: d.name }))];
  const writable = spaces.filter((s) => session.access.can("wiki.write", s.id));
  const recent = [...pages].sort((a, b) => b.updated_at.localeCompare(a.updated_at)).slice(0, 8);
  const byId = new Map(pages.map((p) => [p.id, p]));

  return (
    <div className="flex max-w-3xl flex-col gap-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-[26px] font-semibold tracking-[-0.02em]">Wiki</h1>
          <p className="text-ink-2">The handbook, SOPs and guidelines. Every edit is kept in the page history.</p>
        </div>
        {writable.length > 0 && <NewPageButton spaces={writable} />}
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="text-[13px] font-semibold">Recently updated</h2>
        {recent.length === 0 && (
          <p className="rounded-lg border border-dashed border-line-strong px-4 py-8 text-center text-ink-2">
            No pages yet. A good first page is the company handbook: how you work, which tools, who owns what.
          </p>
        )}
        <ul className="overflow-hidden rounded-lg border border-line">
          {recent.map((p) => {
            const parent = p.parent_id ? byId.get(p.parent_id) : null;
            return (
              <li key={p.id} className="border-b border-line last:border-b-0">
                <Link href={`/wiki/${p.id}`} className="flex items-baseline justify-between gap-4 px-4 py-3 hover:bg-bg-subtle">
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate font-medium">{p.title}</span>
                    <span className="text-xs text-ink-2">{p.department_id ? deptName.get(p.department_id) : "Company"}{parent ? ` · in ${parent.title}` : ""}</span>
                  </span>
                  <span className="shrink-0 text-xs text-ink-2">{relativeTime(p.updated_at)}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
