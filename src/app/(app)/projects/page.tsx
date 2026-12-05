import Link from "next/link";
import type { Metadata } from "next";
import { NewProjectForm } from "./new-project-form";
import { getDepartments, getProjects } from "@/lib/projects";
import { getSession } from "@/lib/session";

export const metadata: Metadata = { title: "Projects" };

const VISIBILITY: Record<string, string> = { company: "Whole company", department: "Department", members: "Members only" };

export default async function ProjectsPage({ searchParams }: { searchParams: Promise<{ new?: string }> }) {
  const { new: openNew } = await searchParams;
  const session = await getSession();
  const [projects, departments] = await Promise.all([getProjects(), getDepartments()]);
  const canCreate = session.access.canAnywhere("projects.create");
  const creatable = session.access.can("projects.create") ? departments : departments.filter((d) => session.access.can("projects.create", d.id));

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-[26px] font-semibold tracking-[-0.02em]">Projects</h1>
          <p className="text-ink-2">{projects.length} active {projects.length === 1 ? "project" : "projects"} you can see.</p>
        </div>
      </div>

      {canCreate && <NewProjectForm departments={creatable} companyWide={session.access.can("projects.create")} open={openNew === "1"} />}

      {projects.length === 0 ? (
        <p className="rounded-lg border border-dashed border-line-strong px-4 py-8 text-center text-ink-2">
          No projects yet.{canCreate ? " Create the first one above." : " You'll see projects here once someone adds you."}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-line">
          <table className="w-full min-w-[720px] border-collapse">
            <thead>
              <tr className="bg-bg-subtle text-left text-xs font-medium text-ink-2">
                <th className="border-b border-line px-4 py-2.5 font-medium">Project</th>
                <th className="border-b border-line px-4 py-2.5 font-medium">Department</th>
                <th className="border-b border-line px-4 py-2.5 font-medium">Visible to</th>
                <th className="border-b border-line px-4 py-2.5 font-medium">Progress</th>
              </tr>
            </thead>
            <tbody>
              {projects.map((p) => {
                const total = p.open + p.done;
                const pct = total ? Math.round((p.done / total) * 100) : 0;
                return (
                  <tr key={p.id} className="group hover:bg-bg-subtle">
                    <td className="border-b border-line px-4 py-3">
                      <Link href={`/projects/${p.key}`} className="flex items-center gap-3">
                        <span className="rounded border border-line-strong px-1.5 py-0.5 font-mono text-[11px] text-ink-2">{p.key}</span>
                        <span className="flex flex-col">
                          <span className="font-medium group-hover:text-brand">{p.name}</span>
                          {p.description && <span className="line-clamp-1 text-xs text-ink-2">{p.description}</span>}
                        </span>
                      </Link>
                    </td>
                    <td className="border-b border-line px-4 py-3 text-ink-body">{p.department ?? "—"}</td>
                    <td className="border-b border-line px-4 py-3 text-ink-body">{VISIBILITY[p.visibility]}</td>
                    <td className="border-b border-line px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="h-1.5 w-28 overflow-hidden rounded-full bg-bg-muted" role="img" aria-label={`${pct}% done`}>
                          <div className="h-full bg-brand" style={{ width: `${pct}%` }} />
                        </div>
                        <span className="text-xs text-ink-2">{p.done}/{total} done</span>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
