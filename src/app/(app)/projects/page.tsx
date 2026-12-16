import type { Metadata } from "next";
import { NewProjectForm } from "./new-project-form";
import { ProjectsBrowser } from "./projects-browser";
import { getDepartments, getFolders, getProjects } from "@/lib/projects";
import { getSession } from "@/lib/session";

export const metadata: Metadata = { title: "Projects" };

export default async function ProjectsPage({ searchParams }: { searchParams: Promise<{ new?: string; folder?: string }> }) {
  const { new: openNew, folder } = await searchParams;
  const session = await getSession();
  const [projects, departments, folders] = await Promise.all([getProjects(), getDepartments(), getFolders()]);
  const canCreate = session.access.canAnywhere("projects.create");
  const creatable = session.access.can("projects.create") ? departments : departments.filter((d) => session.access.can("projects.create", d.id));
  const folderNames = [...new Set([...folders.map((f) => f.name), ...projects.map((p) => p.folder).filter((f): f is string => !!f)])];
  const current = folder && !folder.startsWith("dept:") ? folder : undefined;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-[26px] font-semibold tracking-[-0.02em]">Projects</h1>
          <p className="text-ink-2">Boards per team or project, sorted into folders. Open a board to plan tasks in a table with your own columns, on a board, a calendar or a timeline.</p>
        </div>
      </div>

      {canCreate && <NewProjectForm departments={creatable} companyWide={session.access.can("projects.create")} open={openNew === "1"} folders={folderNames} defaultFolder={current} />}

      <ProjectsBrowser canCreate={canCreate && !session.preview} folders={folders} initial={folder ?? null}
        boards={projects.map((p) => ({ id: p.id, key: p.key, name: p.name, description: p.description, color: p.color ?? "#005c28", folder: p.folder ?? null, department: p.department, visibility: p.visibility, open: p.open, done: p.done }))} />
    </div>
  );
}
