import Link from "next/link";
import type { Metadata } from "next";
import { NewProjectForm } from "./new-project-form";
import { cn } from "@/components/ui/primitives";
import { getDepartments, getProjects, type ProjectSummary } from "@/lib/projects";
import { getSession } from "@/lib/session";

export const metadata: Metadata = { title: "Projects" };

const VISIBILITY: Record<string, string> = { company: "Whole company", department: "Department", members: "Members only" };

/** A board sits in its folder, or (without one) under its department. */
const placeOf = (p: ProjectSummary) => p.folder || p.department || "Company";

export default async function ProjectsPage({ searchParams }: { searchParams: Promise<{ new?: string; folder?: string }> }) {
  const { new: openNew, folder } = await searchParams;
  const session = await getSession();
  const [projects, departments] = await Promise.all([getProjects(), getDepartments()]);
  const canCreate = session.access.canAnywhere("projects.create");
  const creatable = session.access.can("projects.create") ? departments : departments.filter((d) => session.access.can("projects.create", d.id));

  const places = [...new Set(projects.map(placeOf))].sort((a, b) => a.localeCompare(b));
  const shown = folder ? projects.filter((p) => placeOf(p) === folder) : projects;
  const sections = places.filter((pl) => !folder || pl === folder).map((pl) => ({ name: pl, boards: shown.filter((p) => placeOf(p) === pl) }));
  const folders = [...new Set(projects.map((p) => p.folder).filter((f): f is string => !!f))].sort();

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-[26px] font-semibold tracking-[-0.02em]">Projects</h1>
          <p className="text-ink-2">Boards per team or project, sorted into folders. Open a board to plan tasks in groups, on a board or a timeline.</p>
        </div>
      </div>

      {canCreate && <NewProjectForm departments={creatable} companyWide={session.access.can("projects.create")} open={openNew === "1"} folders={folders} />}

      {places.length > 1 && (
        <nav aria-label="Folders" className="flex flex-wrap gap-2">
          <Link href="/projects" aria-current={!folder ? "page" : undefined}
            className={cn("rounded-full border px-3 py-1 text-sm", !folder ? "border-brand bg-brand-tint font-medium text-brand" : "border-line text-ink-2 hover:text-ink")}>
            All boards <span className="text-xs">{projects.length}</span>
          </Link>
          {places.map((pl) => (
            <Link key={pl} href={`/projects?folder=${encodeURIComponent(pl)}`} aria-current={folder === pl ? "page" : undefined}
              className={cn("rounded-full border px-3 py-1 text-sm", folder === pl ? "border-brand bg-brand-tint font-medium text-brand" : "border-line text-ink-2 hover:text-ink")}>
              {pl} <span className="text-xs">{projects.filter((p) => placeOf(p) === pl).length}</span>
            </Link>
          ))}
        </nav>
      )}

      {projects.length === 0 ? (
        <p className="rounded-lg border border-dashed border-line-strong px-4 py-8 text-center text-ink-2">
          No boards yet.{canCreate ? " Create the first one above." : " You'll see boards here once someone adds you."}
        </p>
      ) : sections.map((sec) => (
        <section key={sec.name} className="flex flex-col gap-3" aria-label={sec.name}>
          <h2 className="text-[15px] font-semibold">{sec.name} <span className="text-xs font-normal text-ink-2">{sec.boards.length}</span></h2>
          <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {sec.boards.map((p) => {
              const total = p.open + p.done;
              const pct = total ? Math.round((p.done / total) * 100) : 0;
              return (
                <li key={p.id}>
                  <Link href={`/projects/${p.key}`} className="group flex h-full flex-col gap-3 rounded-lg border border-line p-4 transition-colors hover:border-line-strong hover:bg-bg-subtle">
                    <div className="flex items-start gap-3">
                      <span className="mt-1 h-3 w-3 shrink-0 rounded" style={{ background: p.color ?? "#005c28" }} aria-hidden="true" />
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="truncate font-medium group-hover:text-brand">{p.name}</span>
                        {p.description && <span className="line-clamp-2 text-xs text-ink-2">{p.description}</span>}
                      </span>
                      <span className="rounded border border-line-strong px-1.5 py-0.5 font-mono text-[11px] text-ink-2">{p.key}</span>
                    </div>
                    <div className="mt-auto flex items-center gap-3">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-bg-muted" role="img" aria-label={`${pct}% done`}>
                        <div className="h-full" style={{ width: `${pct}%`, background: p.color ?? "#005c28" }} />
                      </div>
                      <span className="text-xs tabular-nums text-ink-2">{p.open} open · {p.done} done</span>
                    </div>
                    <span className="text-xs text-ink-2">{p.department ?? "No department"} · {VISIBILITY[p.visibility]}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
