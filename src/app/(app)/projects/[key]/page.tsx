import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Board } from "./board";
import { BoardSettings } from "./board-settings";
import { TableView } from "./table-view";
import { TaskDrawer } from "./task-drawer";
import { getTaskPanel } from "@/lib/task-panel";
import { Members } from "./members";
import { NewTaskForm } from "./new-task-form";
import { ProjectCalendar, ProjectTimeline } from "./time-views";
import { cn } from "@/components/ui/primitives";
import { getFolders, getPeople, getProject, getStatuses } from "@/lib/projects";
import { getSession } from "@/lib/session";
import { localDate } from "@/lib/time";

export async function generateMetadata({ params }: { params: Promise<{ key: string }> }): Promise<Metadata> {
  return { title: (await params).key.toUpperCase() };
}

const VIEWS = [
  { id: "table", label: "Table" },
  { id: "board", label: "Board" },
  { id: "calendar", label: "Calendar" },
  { id: "timeline", label: "Timeline" },
] as const;

export default async function ProjectPage({
  params, searchParams,
}: { params: Promise<{ key: string }>; searchParams: Promise<{ view?: string; month?: string; task?: string }> }) {
  const [{ key }, { view = "table", month: monthParam, task: taskParam }] = await Promise.all([params, searchParams]);
  const session = await getSession();
  const detail = await getProject(key, session.profile.id);
  if (!detail) notFound();
  const [statuses, people, folders, panel] = await Promise.all([
    getStatuses(), getPeople(), getFolders(),
    taskParam && /^[A-Za-z0-9]+-\d+$/.test(taskParam) ? getTaskPanel(taskParam) : Promise.resolve(null),
  ]);
  const { project, tasks, members, myRole, groups } = detail;
  const canEdit =
    session.access.can("projects.write_all") || myRole === "owner" || myRole === "editor" ||
    (project.visibility !== "members" && !!project.department_id && session.access.can("projects.write", project.department_id));
  const canManageMembers = session.access.can("projects.write_all") || myRole === "owner";
  const active = VIEWS.find((v) => v.id === view)?.id ?? "table";
  const month = /^\d{4}-\d{2}$/.test(monthParam ?? "") ? monthParam! : localDate().slice(0, 7);
  const openCount = tasks.filter((t) => !t.completed_at && t.status?.category !== "canceled").length;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2 text-sm text-ink-2">
          <Link href="/projects" className="hover:text-ink">Projects</Link>
          <span aria-hidden="true">/</span>
          {project.folder && <><Link href={`/projects?folder=${encodeURIComponent(project.folder)}`} className="hover:text-ink">{project.folder}</Link><span aria-hidden="true">/</span></>}
          <span className="font-mono text-xs">{project.key}</span>
        </div>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex max-w-2xl flex-col gap-1">
            <h1 className="flex items-center gap-2.5 text-[26px] font-semibold tracking-[-0.02em]">
              <span className="h-3.5 w-3.5 shrink-0 rounded" style={{ background: project.color ?? "#005c28" }} aria-hidden="true" />
              {project.name}
            </h1>
            {project.description && <p className="text-ink-2">{project.description}</p>}
            <p className="text-xs text-ink-2">
              {detail.department ?? "No department"} · {openCount} open · {tasks.length - openCount} closed
            </p>
          </div>
          <div className="flex flex-wrap items-start gap-2">
          {canEdit && <BoardSettings project={project} folders={folders} columns={detail.columns} groups={groups} />}
          <Members
            projectId={project.id}
            projectKey={project.key}
            members={members}
            people={people}
            canManage={canManageMembers}
          />
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line">
        <nav aria-label="Views" className="flex gap-1">
          {VIEWS.map((v) => (
            <Link
              key={v.id}
              href={`/projects/${project.key}?view=${v.id}`}
              aria-current={active === v.id ? "page" : undefined}
              className={cn(
                "-mb-px border-b-2 px-3 py-2 text-sm",
                active === v.id ? "border-brand font-medium text-ink" : "border-transparent text-ink-2 hover:text-ink",
              )}
            >
              {v.label}
            </Link>
          ))}
        </nav>
      </div>

      {canEdit && active !== "table" && <NewTaskForm projectId={project.id} projectKey={project.key} statuses={statuses} people={people} />}

      {active === "board" && <Board tasks={tasks} statuses={statuses} projectKey={project.key} canEdit={canEdit} />}
      {active === "table" && <TableView tasks={tasks} groups={groups} statuses={statuses} people={people} projectId={project.id} projectKey={project.key} canEdit={canEdit} columns={detail.columns} values={detail.values} />}
      {active === "calendar" && <ProjectCalendar tasks={tasks} projectKey={project.key} month={month} />}
      {panel && panel.task.project?.key === project.key && (
        <TaskDrawer panel={panel} projectKey={project.key} statuses={statuses} people={people} groups={groups} columns={detail.columns}
          values={detail.values[panel.task.id] ?? {}} canEdit={canEdit} me={session.profile.id}
          closeHref={`/projects/${project.key}?view=${active}${active === "calendar" || active === "timeline" ? `&month=${month}` : ""}`} />
      )}
      {active === "timeline" && <ProjectTimeline tasks={tasks} projectKey={project.key} month={month} />}
    </div>
  );
}
