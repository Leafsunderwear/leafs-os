import "server-only";
import { isPreview } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import type { ActivityEvent, BoardColumn, CellValue, Comment, Department, Person, Project, ProjectFolder, ProjectTask, Status, TaskGroup } from "@/lib/types";
import * as demo from "@/lib/demo";

export type ProjectSummary = Project & { open: number; done: number; department: string | null };

/** Projects the user can read (RLS), with open/done counts. */
export async function getProjects(): Promise<ProjectSummary[]> {
  if (isPreview) return demo.demoProjects;
  const supabase = await createClient();
  const [{ data: projects }, { data: tasks }] = await Promise.all([
    supabase.from("projects").select("*, department:departments(name)").is("archived_at", null).order("created_at", { ascending: false }),
    supabase.from("tasks").select("project_id, completed_at").not("project_id", "is", null).is("archived_at", null),
  ]);
  const counts = new Map<string, { open: number; done: number }>();
  for (const t of tasks ?? []) {
    const c = counts.get(t.project_id as string) ?? { open: 0, done: 0 };
    if (t.completed_at) c.done++; else c.open++;
    counts.set(t.project_id as string, c);
  }
  type Row = Project & { department: { name: string } | null };
  return ((projects ?? []) as Row[]).map((p) => ({
    ...p, department: p.department?.name ?? null, open: counts.get(p.id)?.open ?? 0, done: counts.get(p.id)?.done ?? 0,
  }));
}

export async function getStatuses(): Promise<Status[]> {
  if (isPreview) return demo.demoStatuses;
  const supabase = await createClient();
  const { data } = await supabase.from("statuses").select("*").is("project_id", null).order("position");
  return (data ?? []) as Status[];
}

export async function getDepartments(): Promise<Department[]> {
  if (isPreview) return demo.demoDepartments;
  const supabase = await createClient();
  const { data } = await supabase.from("departments").select("*").order("name");
  return (data ?? []) as Department[];
}

/** Everyone the user may see (RLS on profiles), active only — used for assignee pickers. */
export async function getPeople(): Promise<Person[]> {
  if (isPreview) return demo.demoProfiles.map(({ id, full_name, email, avatar_url }) => ({ id, full_name, email, avatar_url }));
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("id, full_name, email, avatar_url").eq("status", "active").order("full_name");
  return (data ?? []) as Person[];
}

const TASK_SELECT =
  "*, status:statuses(name, category, color), project:projects(key, name), assignees:task_assignees(person:profiles!task_assignees_user_id_fkey(id, full_name, email, avatar_url))";

type RawTask = Omit<ProjectTask, "assignees"> & { assignees: { person: Person | null }[] };
const shape = (t: RawTask): ProjectTask => ({ ...t, assignees: t.assignees.map((a) => a.person).filter((p): p is Person => !!p) });

export interface ProjectDetail {
  project: Project;
  department: string | null;
  members: { person: Person; role: "owner" | "editor" | "viewer" }[];
  tasks: ProjectTask[];
  groups: TaskGroup[];
  columns: BoardColumn[];
  /** Custom cell values: task id → column id → value. */
  values: Record<string, Record<string, CellValue>>;
  myRole: "owner" | "editor" | "viewer" | null;
}

export async function getFolders(): Promise<ProjectFolder[]> {
  if (isPreview) return [];
  const supabase = await createClient();
  const { data } = await supabase.from("project_folders").select("id, name, color, position").order("position").order("name");
  return (data ?? []) as ProjectFolder[];
}

export async function getProject(key: string, userId: string): Promise<ProjectDetail | null> {
  if (isPreview) {
    const p = demo.demoProjects.find((x) => x.key === key.toUpperCase());
    if (!p) return null;
    const people = demo.demoProfiles.slice(0, 2).concat(demo.demoProfiles[3]);
    return {
      project: p, department: p.department, myRole: "owner",
      members: people.map((x, i) => ({ person: { id: x.id, full_name: x.full_name, email: x.email, avatar_url: null }, role: i === 0 ? "owner" : "editor" })),
      tasks: p.key === "CRE" ? demo.demoProjectTasks : [],
      groups: p.key === "CRE" ? demo.demoGroups : [],
      columns: p.key === "CRE" ? DEMO_COLUMNS : [], values: p.key === "CRE" ? demoValues() : {},
    };
  }
  const supabase = await createClient();
  const { data: project } = await supabase.from("projects").select("*, department:departments(name)").eq("key", key.toUpperCase()).maybeSingle();
  if (!project) return null;
  const [{ data: members }, { data: tasks }, { data: groups }, { data: columns }] = await Promise.all([
    supabase.from("project_members").select("member_role, person:profiles(id, full_name, email, avatar_url)").eq("project_id", project.id),
    supabase.from("tasks").select(TASK_SELECT).eq("project_id", project.id).is("archived_at", null)
      .order("position", { ascending: true }).order("created_at", { ascending: false }),
    supabase.from("task_groups").select("id, project_id, name, color, position").eq("project_id", project.id).order("position"),
    supabase.from("board_columns").select("id, project_id, name, type, options, position").eq("project_id", project.id).order("position"),
  ]);
  const values: Record<string, Record<string, CellValue>> = {};
  if (columns?.length) {
    const { data: cells } = await supabase.from("task_column_values").select("task_id, column_id, value").in("column_id", columns.map((c) => c.id));
    for (const c of cells ?? []) (values[c.task_id] ??= {})[c.column_id] = c.value as CellValue;
  }
  type M = { member_role: "owner" | "editor" | "viewer"; person: Person | null };
  const memberList = ((members ?? []) as unknown as M[]).filter((m) => m.person).map((m) => ({ person: m.person!, role: m.member_role }));
  return {
    project: project as Project,
    department: (project as { department: { name: string } | null }).department?.name ?? null,
    members: memberList,
    tasks: ((tasks ?? []) as unknown as RawTask[]).map(shape),
    groups: (groups ?? []) as TaskGroup[],
    columns: (columns ?? []) as BoardColumn[],
    values,
    myRole: memberList.find((m) => m.person.id === userId)?.role ?? null,
  };
}

export interface TaskDetail {
  task: ProjectTask;
  comments: Comment[];
  activity: { id: number; actor: string; text: string; at: string }[];
}

const VERB: Record<string, string> = {
  "task.created": "created this task",
  "task.status_changed": "changed the status",
  "task.assigned": "assigned someone",
  "task.unassigned": "removed an assignee",
  "task.commented": "commented",
  "task.due_changed": "changed the due date",
  "task.priority_changed": "changed the priority",
};

export async function getTask(identifier: string): Promise<TaskDetail | null> {
  if (isPreview) {
    const task = demo.demoProjectTasks.find((t) => t.identifier === identifier.toUpperCase());
    if (!task) return null;
    return {
      task, comments: demo.demoComments,
      activity: [
        { id: 2, actor: "Jordy", text: "changed the status", at: new Date(Date.now() - 40 * 60_000).toISOString() },
        { id: 1, actor: "Mitch", text: "created this task", at: new Date(Date.now() - 2 * 86_400_000).toISOString() },
      ],
    };
  }
  const supabase = await createClient();
  const { data: raw } = await supabase.from("tasks").select(TASK_SELECT).eq("identifier", identifier.toUpperCase()).maybeSingle();
  if (!raw) return null;
  const task = shape(raw as unknown as RawTask);
  const [{ data: comments }, { data: events }] = await Promise.all([
    supabase.from("comments").select("id, body, created_at, author:profiles(id, full_name, email, avatar_url)")
      .eq("entity_type", "task").eq("entity_id", task.id).order("created_at"),
    supabase.from("activity_events").select("id, actor_id, verb, created_at")
      .eq("entity_type", "task").eq("entity_id", task.id).neq("verb", "task.commented").order("created_at", { ascending: false }).limit(30),
  ]);
  const actorIds = [...new Set((events ?? []).map((e) => e.actor_id).filter(Boolean))] as string[];
  const { data: actors } = actorIds.length
    ? await supabase.from("profiles").select("id, full_name, email").in("id", actorIds)
    : { data: [] as { id: string; full_name: string | null; email: string }[] };
  const name = new Map((actors ?? []).map((a) => [a.id, a.full_name ?? a.email]));
  return {
    task,
    comments: (comments ?? []) as unknown as Comment[],
    activity: ((events ?? []) as Pick<ActivityEvent, "id" | "actor_id" | "verb" | "created_at">[]).map((e) => ({
      id: e.id, actor: (e.actor_id && name.get(e.actor_id)) || "Someone", text: VERB[e.verb] ?? e.verb, at: e.created_at,
    })),
  };
}

// ---- demo columns (preview mode only) ----
const DEMO_COLUMNS: BoardColumn[] = [
  { id: "dc1", project_id: "p1", name: "Budget", type: "money", options: [], position: 1 },
  { id: "dc2", project_id: "p1", name: "Channel", type: "select", options: [{ id: "m", label: "Meta", color: "#579bfc" }, { id: "t", label: "TikTok", color: "#a25ddc" }], position: 2 },
  { id: "dc3", project_id: "p1", name: "Reviewer", type: "person", options: [], position: 3 },
  { id: "dc4", project_id: "p1", name: "Frame.io", type: "link", options: [], position: 4 },
  { id: "dc5", project_id: "p1", name: "Approved", type: "checkbox", options: [], position: 5 },
];
function demoValues(): Record<string, Record<string, CellValue>> {
  const out: Record<string, Record<string, CellValue>> = {};
  demo.demoProjectTasks.forEach((t, i) => { out[t.id] = { dc1: 150 + i * 75, dc2: i % 2 ? "t" : "m", dc5: i % 3 === 0 }; });
  return out;
}
