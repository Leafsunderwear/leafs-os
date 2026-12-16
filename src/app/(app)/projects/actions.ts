"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getPeople } from "@/lib/projects";
import { isPreview } from "@/lib/env";
import { getSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";

export interface FormState {
  ok: boolean;
  message: string;
}

const PREVIEW: FormState = { ok: false, message: "Preview mode: nothing is saved." };
const uuid = z.string().uuid();
const dateOrEmpty = z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]);

function refresh(projectKey?: string, identifier?: string) {
  revalidatePath("/projects");
  if (projectKey) revalidatePath(`/projects/${projectKey}`);
  if (identifier) revalidatePath(`/tasks/${identifier}`);
  revalidatePath("/tasks");
  revalidatePath("/home");
}

/* ---------- Projects ---------- */

const NewProject = z.object({
  key: z.string().trim().toUpperCase().regex(/^[A-Z][A-Z0-9]{1,9}$/, "Key: 2–10 letters or digits, starting with a letter (e.g. CRE)"),
  name: z.string().trim().min(2, "Give the project a name").max(120),
  description: z.string().trim().max(2000).optional(),
  department_id: z.union([z.literal(""), uuid]),
  visibility: z.enum(["company", "department", "members"]),
  folder: z.string().trim().max(60).optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
});

export async function createProject(_prev: FormState, form: FormData): Promise<FormState> {
  const parsed = NewProject.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message };
  if (isPreview) return PREVIEW;
  const session = await getSession();
  if (parsed.data.visibility === "department" && !parsed.data.department_id) {
    return { ok: false, message: "Choose a department, or make the project visible to the company or to members only." };
  }
  const supabase = await createClient();
  const { data: created, error } = await supabase.from("projects").insert({
    key: parsed.data.key, name: parsed.data.name, description: parsed.data.description || null,
    department_id: parsed.data.department_id || null, visibility: parsed.data.visibility, created_by: session.profile.id,
    folder: parsed.data.folder || null, color: parsed.data.color ?? "#005c28",
  }).select("id").single();
  if (error) {
    if (error.code === "23505") return { ok: false, message: `The key ${parsed.data.key} is already in use.` };
    if (error.code === "42501") return { ok: false, message: "You can't create projects in that department." };
    return { ok: false, message: "The project could not be created." };
  }
  // Every new board starts with two groups, like Monday; rename or add more on the board.
  if (created) {
    await supabase.from("task_groups").insert([
      { project_id: created.id, name: "This week", color: "#005c28", position: 1 },
      { project_id: created.id, name: "Next up", color: "#2f6fbf", position: 2 },
    ]);
  }
  refresh();
  redirect(`/projects/${parsed.data.key}`);
}

const Member = z.object({ project_id: uuid, project_key: z.string(), user_id: uuid, member_role: z.enum(["owner", "editor", "viewer"]) });

export async function addMember(form: FormData) {
  if (isPreview) return;
  const m = Member.parse(Object.fromEntries(form));
  const supabase = await createClient();
  await supabase.from("project_members").upsert({ project_id: m.project_id, user_id: m.user_id, member_role: m.member_role });
  refresh(m.project_key);
}

export async function removeMember(projectId: string, projectKey: string, userId: string) {
  if (isPreview) return;
  const supabase = await createClient();
  await supabase.from("project_members").delete().eq("project_id", uuid.parse(projectId)).eq("user_id", uuid.parse(userId));
  refresh(projectKey);
}

/* ---------- Tasks ---------- */

const NewTask = z.object({
  project_id: uuid,
  project_key: z.string(),
  title: z.string().trim().min(1, "Give the task a title").max(500),
  status_id: uuid,
  due_date: dateOrEmpty.optional(),
  priority: z.coerce.number().int().min(0).max(4).default(0),
});

export async function createProjectTask(_prev: FormState, form: FormData): Promise<FormState> {
  const parsed = NewTask.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message };
  if (isPreview) return PREVIEW;
  const assignees = z.array(uuid).parse(form.getAll("assignee"));
  const session = await getSession();
  const supabase = await createClient();
  const { data: task, error } = await supabase.from("tasks").insert({
    project_id: parsed.data.project_id, title: parsed.data.title, status_id: parsed.data.status_id,
    due_date: parsed.data.due_date || null, priority: parsed.data.priority, created_by: session.profile.id,
  }).select("id, identifier").single();
  if (error || !task) return { ok: false, message: "The task could not be saved. Do you have edit rights in this project?" };
  if (assignees.length) {
    await supabase.from("task_assignees").insert(assignees.map((user_id) => ({ task_id: task.id, user_id, assigned_by: session.profile.id })));
  }
  refresh(parsed.data.project_key);
  return { ok: true, message: `${task.identifier} added.` };
}

export async function setStatus(taskId: string, statusId: string, projectKey?: string, identifier?: string) {
  if (isPreview) return;
  const supabase = await createClient();
  await supabase.from("tasks").update({ status_id: uuid.parse(statusId) }).eq("id", uuid.parse(taskId));
  refresh(projectKey, identifier);
}

const TaskFields = z.object({
  title: z.string().trim().min(1).max(500).optional(),
  description: z.string().max(20000).optional(),
  due_date: dateOrEmpty.optional(),
  start_date: dateOrEmpty.optional(),
  priority: z.coerce.number().int().min(0).max(4).optional(),
  group_id: z.union([z.literal(""), uuid]).optional(),
});

export async function updateTask(taskId: string, identifier: string, projectKey: string | null, fields: z.input<typeof TaskFields>) {
  if (isPreview) return { ok: false };
  const f = TaskFields.parse(fields);
  const patch: Record<string, unknown> = {};
  if (f.title !== undefined) patch.title = f.title;
  if (f.description !== undefined) patch.description = f.description || null;
  if (f.due_date !== undefined) patch.due_date = f.due_date || null;
  if (f.priority !== undefined) patch.priority = f.priority;
  if (f.start_date !== undefined) patch.start_date = f.start_date || null;
  if (f.group_id !== undefined) patch.group_id = f.group_id || null;
  const supabase = await createClient();
  const { error } = await supabase.from("tasks").update(patch).eq("id", uuid.parse(taskId));
  refresh(projectKey ?? undefined, identifier);
  if (error?.code === "23514") return { ok: false, message: "The start date must be on or before the due date." };
  return { ok: !error, message: error ? "This task could not be changed." : "" };
}

export async function setAssignee(taskId: string, userId: string, assigned: boolean, identifier: string, projectKey: string | null) {
  if (isPreview) return;
  const session = await getSession();
  const supabase = await createClient();
  if (assigned) {
    await supabase.from("task_assignees").insert({ task_id: uuid.parse(taskId), user_id: uuid.parse(userId), assigned_by: session.profile.id });
  } else {
    await supabase.from("task_assignees").delete().eq("task_id", uuid.parse(taskId)).eq("user_id", uuid.parse(userId));
  }
  refresh(projectKey ?? undefined, identifier);
}

export async function archiveTask(taskId: string, identifier: string, projectKey: string | null) {
  if (isPreview) return;
  const supabase = await createClient();
  await supabase.from("tasks").update({ archived_at: new Date().toISOString() }).eq("id", uuid.parse(taskId));
  refresh(projectKey ?? undefined, identifier);
  redirect(projectKey ? `/projects/${projectKey}` : "/tasks");
}

/* ---------- Comments ---------- */

export async function addComment(_prev: FormState, form: FormData): Promise<FormState> {
  const body = z.string().trim().min(1, "Write something first").max(10000).safeParse(form.get("body"));
  if (!body.success) return { ok: false, message: body.error.issues[0].message };
  if (isPreview) return PREVIEW;
  const taskId = uuid.parse(form.get("task_id"));
  const identifier = z.string().parse(form.get("identifier"));
  const session = await getSession();
  const supabase = await createClient();
  const { data: comment, error } = await supabase.from("comments")
    .insert({ entity_type: "task", entity_id: taskId, body: body.data, author_id: session.profile.id }).select("id").single();
  if (error || !comment) return { ok: false, message: "The comment could not be saved." };
  const mentioned = await resolveMentions(body.data, session.profile.id);
  if (mentioned.length) {
    // Mentions are a convenience: a failed insert must not lose the comment itself.
    await supabase.from("comment_mentions").insert(mentioned.map((user_id) => ({ comment_id: comment.id, user_id })));
  }
  revalidatePath(`/tasks/${identifier}`);
  const key = z.string().optional().parse(form.get("project_key") ?? undefined);
  if (key) revalidatePath(`/projects/${key}`);
  return { ok: true, message: "" };
}

/** "@Sanne" or "@sanne.devries" → active people whose first name or e-mail local part matches. */
async function resolveMentions(text: string, authorId: string): Promise<string[]> {
  const handles = [...text.matchAll(/(^|\s)@([\p{L}][\p{L}.\-]{1,40})/gu)].map((m) => m[2].toLowerCase().replace(/[.\-]+$/, ""));
  if (!handles.length) return [];
  const people = await getPeople();
  const ids = new Set<string>();
  for (const h of handles) {
    const hit = people.filter((p) => {
      const first = (p.full_name ?? "").split(" ")[0]?.toLowerCase();
      const local = p.email.split("@")[0].toLowerCase();
      return first === h || local === h;
    });
    if (hit.length === 1 && hit[0].id !== authorId) ids.add(hit[0].id);
  }
  return [...ids];
}

/* ---------- Boards (Monday-style) ---------- */

export interface BoardResult { ok: boolean; message?: string }
const fail = (message: string): BoardResult => ({ ok: false, message });
const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);

const BoardFields = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(2000).nullable(),
  folder: z.string().trim().max(60).nullable(),
  color: hex,
});

export async function updateBoard(projectId: string, projectKey: string, fields: z.input<typeof BoardFields>): Promise<BoardResult> {
  if (isPreview) return fail("Preview mode: nothing is saved.");
  const f = BoardFields.safeParse(fields);
  if (!f.success) return fail(f.error.issues[0].message);
  const supabase = await createClient();
  const { error } = await supabase.from("projects").update({ ...f.data, description: f.data.description || null, folder: f.data.folder || null }).eq("id", uuid.parse(projectId));
  if (error) return fail("Only the board's owners and editors can change it.");
  refresh(projectKey);
  return { ok: true };
}

export async function createGroup(projectId: string, projectKey: string, name: string, color: string): Promise<BoardResult> {
  if (isPreview) return fail("Preview mode: nothing is saved.");
  const n = z.string().trim().min(1, "Give the group a name").max(80).safeParse(name);
  if (!n.success) return fail(n.error.issues[0].message);
  const supabase = await createClient();
  const { data: last } = await supabase.from("task_groups").select("position").eq("project_id", uuid.parse(projectId)).order("position", { ascending: false }).limit(1);
  const { error } = await supabase.from("task_groups").insert({ project_id: projectId, name: n.data, color: hex.parse(color), position: (last?.[0]?.position ?? 0) + 1 });
  if (error) return fail("You can't add groups to this board.");
  refresh(projectKey);
  return { ok: true };
}

export async function updateGroup(groupId: string, projectKey: string, fields: { name?: string; color?: string; position?: number }): Promise<BoardResult> {
  if (isPreview) return fail("Preview mode: nothing is saved.");
  const f = z.object({ name: z.string().trim().min(1).max(80).optional(), color: hex.optional(), position: z.number().finite().optional() }).parse(fields);
  const supabase = await createClient();
  const { error } = await supabase.from("task_groups").update(f).eq("id", uuid.parse(groupId));
  if (error) return fail("The group could not be changed.");
  refresh(projectKey);
  return { ok: true };
}

/** Removes a group; its tasks stay on the board, without a group. */
export async function deleteGroup(groupId: string, projectKey: string): Promise<BoardResult> {
  if (isPreview) return fail("Preview mode: nothing is saved.");
  const supabase = await createClient();
  const { error } = await supabase.from("task_groups").delete().eq("id", uuid.parse(groupId));
  if (error) return fail("The group could not be removed.");
  refresh(projectKey);
  return { ok: true };
}

/** Inline "+ Add task" in a group: title only, first "to do" status, placed at the end of the group. */
export async function quickAddTask(projectId: string, projectKey: string, groupId: string | null, title: string): Promise<BoardResult> {
  if (isPreview) return fail("Preview mode: nothing is saved.");
  const t = z.string().trim().min(1, "Type a task name").max(500).safeParse(title);
  if (!t.success) return fail(t.error.issues[0].message);
  const session = await getSession();
  const supabase = await createClient();
  const [{ data: statuses }, { data: last }] = await Promise.all([
    supabase.from("statuses").select("id, category, position").is("project_id", null).order("position"),
    supabase.from("tasks").select("position").eq("project_id", uuid.parse(projectId)).order("position", { ascending: false }).limit(1),
  ]);
  const status = (statuses ?? []).find((s) => s.category === "todo") ?? statuses?.[0];
  if (!status) return fail("No statuses are set up.");
  const { error } = await supabase.from("tasks").insert({
    project_id: projectId, title: t.data, status_id: status.id, group_id: groupId ? uuid.parse(groupId) : null,
    position: (last?.[0]?.position ?? 0) + 1, created_by: session.profile.id,
  });
  if (error) return fail("The task could not be added. Do you have edit rights on this board?");
  refresh(projectKey);
  return { ok: true };
}

const CellField = z.discriminatedUnion("field", [
  z.object({ field: z.literal("title"), value: z.string().trim().min(1).max(500) }),
  z.object({ field: z.literal("status_id"), value: uuid }),
  z.object({ field: z.literal("priority"), value: z.number().int().min(0).max(4) }),
  z.object({ field: z.literal("start_date"), value: z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]) }),
  z.object({ field: z.literal("due_date"), value: z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]) }),
  z.object({ field: z.literal("group_id"), value: z.union([z.literal(""), uuid]) }),
]);

/** One cell edited in the table view. */
export async function setTaskCell(taskId: string, projectKey: string, cell: z.input<typeof CellField>): Promise<BoardResult> {
  if (isPreview) return fail("Preview mode: nothing is saved.");
  const c = CellField.safeParse(cell);
  if (!c.success) return fail("That value is not valid.");
  const value = c.data.value === "" ? null : c.data.value;
  const supabase = await createClient();
  const { error } = await supabase.from("tasks").update({ [c.data.field]: value }).eq("id", uuid.parse(taskId));
  if (error) {
    if (error.code === "23514") return fail("The start date must be on or before the due date.");
    return fail("This task could not be changed.");
  }
  refresh(projectKey);
  return { ok: true };
}

/* ---------- Folders ---------- */

const folderName = z.string().trim().min(1, "Give the folder a name").max(60);

export async function createFolder(name: string, color: string): Promise<BoardResult> {
  if (isPreview) return fail("Preview mode: nothing is saved.");
  const n = folderName.safeParse(name);
  if (!n.success) return fail(n.error.issues[0].message);
  const supabase = await createClient();
  const { data: last } = await supabase.from("project_folders").select("position").order("position", { ascending: false }).limit(1);
  const { error } = await supabase.from("project_folders").insert({ name: n.data, color: hex.parse(color), position: (last?.[0]?.position ?? 0) + 1 });
  if (error) return fail(error.code === "23505" ? "A folder with that name already exists." : "You can't create folders.");
  refresh();
  return { ok: true };
}

/** Renames a folder and moves its boards along. */
export async function renameFolder(id: string, oldName: string, name: string): Promise<BoardResult> {
  if (isPreview) return fail("Preview mode: nothing is saved.");
  const n = folderName.safeParse(name);
  if (!n.success) return fail(n.error.issues[0].message);
  const supabase = await createClient();
  const { error } = await supabase.from("project_folders").update({ name: n.data }).eq("id", uuid.parse(id));
  if (error) return fail(error.code === "23505" ? "A folder with that name already exists." : "The folder could not be renamed.");
  await supabase.from("projects").update({ folder: n.data }).eq("folder", oldName);
  refresh();
  return { ok: true };
}

/** Removes a folder; its boards stay, filed under their department again. */
export async function deleteFolder(id: string, name: string): Promise<BoardResult> {
  if (isPreview) return fail("Preview mode: nothing is saved.");
  const supabase = await createClient();
  const { error } = await supabase.from("project_folders").delete().eq("id", uuid.parse(id));
  if (error) return fail("The folder could not be removed.");
  await supabase.from("projects").update({ folder: null }).eq("folder", name);
  refresh();
  return { ok: true };
}

export async function moveBoard(projectId: string, folder: string | null): Promise<BoardResult> {
  if (isPreview) return fail("Preview mode: nothing is saved.");
  const f = z.union([z.null(), folderName]).parse(folder);
  const supabase = await createClient();
  const { data, error } = await supabase.from("projects").update({ folder: f }).eq("id", uuid.parse(projectId)).select("key").maybeSingle();
  if (error || !data) return fail("Only the board's owners and editors can move it.");
  refresh(data.key);
  return { ok: true };
}

/* ---------- Custom columns ---------- */

const COLUMN_TYPES = ["text", "number", "money", "select", "date", "checkbox", "person", "link"] as const;
const SelectOption = z.object({ id: z.string().min(1).max(20), label: z.string().trim().min(1).max(40), color: hex });
const ColumnFields = z.object({
  name: z.string().trim().min(1, "Give the column a name").max(60),
  type: z.enum(COLUMN_TYPES),
  options: z.array(SelectOption).max(30).default([]),
});

export async function addColumn(projectId: string, projectKey: string, input: z.input<typeof ColumnFields>): Promise<BoardResult> {
  if (isPreview) return fail("Preview mode: nothing is saved.");
  const f = ColumnFields.safeParse(input);
  if (!f.success) return fail(f.error.issues[0].message);
  const supabase = await createClient();
  const { data: last } = await supabase.from("board_columns").select("position").eq("project_id", uuid.parse(projectId)).order("position", { ascending: false }).limit(1);
  const { error } = await supabase.from("board_columns").insert({ project_id: projectId, ...f.data, position: (last?.[0]?.position ?? 0) + 1 });
  if (error) return fail("Only the board's owners and editors can add columns.");
  refresh(projectKey);
  return { ok: true };
}

export async function updateColumn(columnId: string, projectKey: string, input: Partial<z.input<typeof ColumnFields>> & { position?: number }): Promise<BoardResult> {
  if (isPreview) return fail("Preview mode: nothing is saved.");
  const f = ColumnFields.partial().extend({ position: z.number().finite().optional() }).safeParse(input);
  if (!f.success) return fail(f.error.issues[0].message);
  const supabase = await createClient();
  const { error } = await supabase.from("board_columns").update(f.data).eq("id", uuid.parse(columnId));
  if (error) return fail("The column could not be changed.");
  refresh(projectKey);
  return { ok: true };
}

export async function deleteColumn(columnId: string, projectKey: string): Promise<BoardResult> {
  if (isPreview) return fail("Preview mode: nothing is saved.");
  const supabase = await createClient();
  const { error } = await supabase.from("board_columns").delete().eq("id", uuid.parse(columnId));
  if (error) return fail("The column could not be removed.");
  refresh(projectKey);
  return { ok: true };
}

const CellValue = z.union([z.null(), z.string().max(2000), z.number().finite(), z.boolean()]);

/** One custom cell. null clears it. */
export async function setColumnValue(taskId: string, columnId: string, projectKey: string, value: z.input<typeof CellValue>): Promise<BoardResult> {
  if (isPreview) return fail("Preview mode: nothing is saved.");
  const v = CellValue.safeParse(value);
  if (!v.success) return fail("That value is not valid.");
  const supabase = await createClient();
  const empty = v.data === null || v.data === "";
  const { error } = empty
    ? await supabase.from("task_column_values").delete().eq("task_id", uuid.parse(taskId)).eq("column_id", uuid.parse(columnId))
    : await supabase.from("task_column_values").upsert({ task_id: taskId, column_id: columnId, value: v.data, updated_at: new Date().toISOString() });
  if (error) return fail("This cell could not be saved.");
  refresh(projectKey);
  return { ok: true };
}

/* ---------- Task panel: links, files and web links ---------- */

const LINK_TYPES = ["task", "creative", "goal", "wiki_page", "project"] as const;

export interface LinkTarget { type: (typeof LINK_TYPES)[number]; id: string; title: string; sub: string }

/** Things a task can be linked to, matching the search text (only what the user may see). */
export async function searchLinkTargets(q: string): Promise<LinkTarget[]> {
  if (isPreview) return [];
  const text = z.string().trim().max(100).parse(q);
  if (text.length < 2) return [];
  const like = `%${text.replace(/[%_,()]/g, " ")}%`;
  const supabase = await createClient();
  const [tasks, creatives, goals, wiki, projects] = await Promise.all([
    supabase.from("tasks").select("id, identifier, title").is("archived_at", null).or(`title.ilike.${like},identifier.ilike.${like}`).limit(8),
    supabase.from("creatives").select("id, number, title").ilike("title", like).limit(6),
    supabase.from("goals").select("id, title, level").is("archived_at", null).ilike("title", like).limit(5),
    supabase.from("wiki_pages").select("id, title").is("archived_at", null).ilike("title", like).limit(5),
    supabase.from("projects").select("id, key, name").is("archived_at", null).or(`name.ilike.${like},key.ilike.${like}`).limit(5),
  ]);
  return [
    ...(tasks.data ?? []).map((r) => ({ type: "task" as const, id: r.id, title: r.title, sub: r.identifier })),
    ...(creatives.data ?? []).map((r) => ({ type: "creative" as const, id: r.id, title: r.title, sub: `Creative CR-${r.number}` })),
    ...(goals.data ?? []).map((r) => ({ type: "goal" as const, id: r.id, title: r.title, sub: `${r.level} goal` })),
    ...(wiki.data ?? []).map((r) => ({ type: "wiki_page" as const, id: r.id, title: r.title, sub: "Wiki page" })),
    ...(projects.data ?? []).map((r) => ({ type: "project" as const, id: r.id, title: r.name, sub: `Board ${r.key}` })),
  ];
}

export async function addTaskLink(taskId: string, projectKey: string, identifier: string, target: { type: string; id: string }): Promise<BoardResult> {
  if (isPreview) return fail("Preview mode: nothing is saved.");
  const t = z.object({ type: z.enum(LINK_TYPES), id: uuid }).parse(target);
  if (t.type === "task" && t.id === taskId) return fail("A task can't be linked to itself.");
  const session = await getSession();
  const supabase = await createClient();
  const { error } = await supabase.from("entity_links").insert({ from_type: "task", from_id: uuid.parse(taskId), to_type: t.type, to_id: t.id, created_by: session.profile.id });
  if (error) return fail(error.code === "23505" ? "Already linked." : "You can't change this task.");
  refresh(projectKey, identifier);
  return { ok: true };
}

export async function removeTaskLink(linkId: string, projectKey: string, identifier: string): Promise<BoardResult> {
  if (isPreview) return fail("Preview mode: nothing is saved.");
  const supabase = await createClient();
  const { error } = await supabase.from("entity_links").delete().eq("id", uuid.parse(linkId));
  if (error) return fail("The link could not be removed.");
  refresh(projectKey, identifier);
  return { ok: true };
}

const FileInput = z.object({
  path: z.string().max(500), name: z.string().trim().min(1).max(300), mime: z.string().max(120).nullable(), size: z.number().int().nonnegative(),
});

/** Registers a file the browser already uploaded to 'task-files' under '<task id>/…'. */
export async function addTaskFile(taskId: string, projectKey: string, identifier: string, file: z.input<typeof FileInput>): Promise<BoardResult> {
  if (isPreview) return fail("Preview mode: nothing is saved.");
  const f = FileInput.parse(file);
  if (!f.path.startsWith(`${uuid.parse(taskId)}/`)) return fail("That file does not belong to this task.");
  const session = await getSession();
  const supabase = await createClient();
  const { error } = await supabase.from("task_attachments").insert({ task_id: taskId, kind: "file", name: f.name, storage_path: f.path, mime_type: f.mime, size_bytes: f.size, created_by: session.profile.id });
  if (error) return fail("The file could not be added.");
  refresh(projectKey, identifier);
  return { ok: true };
}

export async function addTaskUrl(taskId: string, projectKey: string, identifier: string, input: { url: string; name: string }): Promise<BoardResult> {
  if (isPreview) return fail("Preview mode: nothing is saved.");
  const u = z.object({ url: z.string().trim().url("Paste a full link, starting with https://").max(2000).refine((x) => /^https?:\/\//.test(x), "Use an http(s) link"), name: z.string().trim().max(300) }).safeParse(input);
  if (!u.success) return fail(u.error.issues[0].message);
  const session = await getSession();
  const supabase = await createClient();
  const name = u.data.name || new URL(u.data.url).hostname.replace(/^www\./, "");
  const { error } = await supabase.from("task_attachments").insert({ task_id: uuid.parse(taskId), kind: "link", name, url: u.data.url, created_by: session.profile.id });
  if (error) return fail("The link could not be added.");
  refresh(projectKey, identifier);
  return { ok: true };
}

export async function removeTaskAttachment(id: string, projectKey: string, identifier: string): Promise<BoardResult> {
  if (isPreview) return fail("Preview mode: nothing is saved.");
  const supabase = await createClient();
  const { data, error } = await supabase.from("task_attachments").delete().eq("id", uuid.parse(id)).select("storage_path").maybeSingle();
  if (error || !data) return fail("It could not be removed.");
  if (data.storage_path) await supabase.storage.from("task-files").remove([data.storage_path]);
  refresh(projectKey, identifier);
  return { ok: true };
}
