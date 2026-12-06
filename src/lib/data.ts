import "server-only";
import { cache } from "react";
import { isPreview } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import type { Session } from "@/lib/session";
import type { AuditEntry, Department, Invitation, Notification, Profile, Role, Status, TaskWithRefs } from "@/lib/types";
import * as demo from "@/lib/demo";

const TASK_SELECT = "*, status:statuses(name, category, color), project:projects(key, name)";

/** Open tasks assigned to me, plus my personal tasks. RLS decides what is readable. */
export async function getMyOpenTasks(session: Session): Promise<TaskWithRefs[]> {
  if (isPreview) return demo.demoTasks;
  const supabase = await createClient();
  const uid = session.profile.id;
  const [assigned, personal] = await Promise.all([
    supabase.from("tasks").select(`${TASK_SELECT}, task_assignees!inner(user_id)`)
      .eq("task_assignees.user_id", uid).is("archived_at", null).is("completed_at", null),
    supabase.from("tasks").select(TASK_SELECT)
      .eq("created_by", uid).is("project_id", null).is("archived_at", null).is("completed_at", null),
  ]);
  const byId = new Map<string, TaskWithRefs>();
  for (const t of [...(assigned.data ?? []), ...(personal.data ?? [])] as TaskWithRefs[]) byId.set(t.id, t);
  return [...byId.values()].sort(compareTasks);
}

function compareTasks(a: TaskWithRefs, b: TaskWithRefs) {
  if (a.due_date && b.due_date && a.due_date !== b.due_date) return a.due_date < b.due_date ? -1 : 1;
  if (a.due_date && !b.due_date) return -1;
  if (!a.due_date && b.due_date) return 1;
  return b.priority - a.priority;
}

export function bucketTasks(tasks: TaskWithRefs[], today = new Date()) {
  const todayIso = today.toISOString().slice(0, 10);
  const week = new Date(today);
  week.setDate(week.getDate() + 7);
  const weekIso = week.toISOString().slice(0, 10);
  return {
    overdue: tasks.filter((t) => t.due_date && t.due_date < todayIso),
    today: tasks.filter((t) => t.due_date === todayIso),
    upcoming: tasks.filter((t) => t.due_date && t.due_date > todayIso && t.due_date <= weekIso),
    later: tasks.filter((t) => !t.due_date || t.due_date > weekIso),
  };
}

export async function getNotifications(limit = 30): Promise<Notification[]> {
  if (isPreview) return demo.demoNotifications;
  const supabase = await createClient();
  const { data } = await supabase.from("notifications").select("*").order("created_at", { ascending: false }).limit(limit);
  return (data ?? []) as Notification[];
}

/** Unread count for the rail badge: a head-only count query, no rows transferred. */
export const getUnreadCount = cache(async (): Promise<number> => {
  if (isPreview) return demo.demoNotifications.filter((n) => !n.read_at).length;
  const supabase = await createClient();
  const { count } = await supabase.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null);
  return count ?? 0;
});

const VERB_TEXT: Record<string, string> = {
  "task.created": "created",
  "task.status_changed": "changed the status of",
  "task.assigned": "assigned",
  "task.unassigned": "unassigned",
  "task.commented": "commented on",
  "task.due_changed": "changed the due date of",
  "task.priority_changed": "changed the priority of",
  "project.created": "created project",
  "goal.updated": "posted progress on",
  "wiki.created": "created the wiki page",
  "creative.created": "created",
  "creative.version_added": "uploaded a new version of",
  "creative.approved": "approved",
  "creative.changes_requested": "requested changes on",
  "creative.pending": "reopened the review of",
  "creative.stage_changed": "moved",
};

function activityObject(d: Record<string, unknown> | null) {
  const v = d?.identifier ?? d?.key ?? d?.title ?? "";
  return typeof v === "string" ? (v.length > 60 ? `${v.slice(0, 57)}…` : v) : "";
}

export async function getRecentActivity(limit = 8): Promise<{ id: number; actor: string; text: string; at: string }[]> {
  if (isPreview) return demo.demoActivity;
  const supabase = await createClient();
  const { data } = await supabase.from("activity_events").select("id, actor_id, verb, data, created_at")
    .order("created_at", { ascending: false }).limit(limit);
  const events = data ?? [];
  const actorIds = [...new Set(events.map((e) => e.actor_id).filter(Boolean))] as string[];
  const { data: people } = actorIds.length
    ? await supabase.from("profiles").select("id, full_name, email").in("id", actorIds)
    : { data: [] as Pick<Profile, "id" | "full_name" | "email">[] };
  const name = new Map((people ?? []).map((p) => [p.id, p.full_name ?? p.email]));
  return events.map((e) => ({
    id: e.id as number,
    actor: (e.actor_id && name.get(e.actor_id)) || "Someone",
    text: `${VERB_TEXT[e.verb as string] ?? e.verb} ${activityObject(e.data as Record<string, unknown> | null)}`.trim(),
    at: e.created_at as string,
  }));
}

export async function getDefaultStatuses(): Promise<Status[]> {
  if (isPreview) return [];
  const supabase = await createClient();
  const { data } = await supabase.from("statuses").select("*").is("project_id", null).order("position");
  return (data ?? []) as Status[];
}

export interface AdminData {
  profiles: Profile[];
  roles: Role[];
  departments: Department[];
  userRoles: { id?: string; user_id: string; role_id: string; department_id: string | null }[];
  invitations: Invitation[];
}

export async function getAdminData(): Promise<AdminData> {
  if (isPreview) {
    return {
      profiles: demo.demoProfiles, roles: demo.demoRoles, departments: demo.demoDepartments,
      userRoles: demo.demoUserRoles, invitations: demo.demoInvitations,
    };
  }
  const supabase = await createClient();
  const [profiles, roles, departments, userRoles, invitations] = await Promise.all([
    supabase.from("profiles").select("*").order("full_name"),
    supabase.from("roles").select("*").order("created_at"),
    supabase.from("departments").select("*").order("name"),
    supabase.from("user_roles").select("id, user_id, role_id, department_id"),
    supabase.from("invitations").select("*").eq("status", "pending").order("created_at", { ascending: false }),
  ]);
  return {
    profiles: (profiles.data ?? []) as Profile[],
    roles: (roles.data ?? []) as Role[],
    departments: (departments.data ?? []) as Department[],
    userRoles: userRoles.data ?? [],
    invitations: (invitations.data ?? []) as Invitation[],
  };
}

export async function getRolePermissions(): Promise<{ role_id: string; permission_key: string }[]> {
  if (isPreview) return demo.demoRolePermissions;
  const supabase = await createClient();
  const { data } = await supabase.from("role_permissions").select("role_id, permission_key");
  return data ?? [];
}

export async function getPermissions(): Promise<{ key: string; module: string; description: string }[]> {
  if (isPreview) return [];
  const supabase = await createClient();
  const { data } = await supabase.from("permissions").select("*").order("module").order("key");
  return data ?? [];
}

export async function getAuditLog(limit = 100): Promise<AuditEntry[]> {
  if (isPreview) return demo.demoAudit;
  const supabase = await createClient();
  const { data } = await supabase.from("audit_log").select("*").order("created_at", { ascending: false }).limit(limit);
  return (data ?? []) as AuditEntry[];
}
