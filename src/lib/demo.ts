/**
 * Demonstration data for preview mode (LEAFS_PREVIEW=1, never in production).
 * Every screen that shows it carries the "Demonstration data" label.
 */
import { Access } from "@/lib/permissions";
import type { AuditEntry, Comment, Department, Invitation, Notification, Person, Profile, Project, ProjectTask, Role, Status, TaskGroup, TaskWithRefs } from "@/lib/types";
import type { Session } from "@/lib/session";

const iso = (offsetDays: number) => {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
};
const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();

export const demoDepartments: Department[] = [
  { id: "d-lead", slug: "leadership", name: "Leadership" },
  { id: "d-cre", slug: "creative", name: "Creative" },
  { id: "d-mkt", slug: "marketing", name: "Marketing" },
  { id: "d-cs", slug: "customer-success", name: "Customer Success" },
  { id: "d-ops", slug: "operations", name: "Operations" },
  { id: "d-fin", slug: "finance", name: "Finance" },
];

const person = (id: string, email: string, full_name: string, title: string, department_id: string | null, status: Profile["status"] = "active"): Profile => ({
  id, email, full_name, title, department_id, status, avatar_url: null, deactivated_at: null, created_at: ago(60 * 24 * 30),
});

export const demoProfiles: Profile[] = [
  person("u-mitch", "mitch@leafs-underwear.com", "Mitch", "Co-founder", "d-lead"),
  person("u-nick", "nick@leafs-underwear.com", "Nick", "Co-founder", "d-lead"),
  person("u-sanne", "sanne@leafs-underwear.com", "Sanne", "Customer Success", "d-cs"),
  person("u-jordy", "jordy.edits@gmail.com", "Jordy", "Video editor (freelance)", null),
];

export const demoRoles: Role[] = [
  { id: "r-founder", key: "founder", name: "Founder / Super Admin", description: "Full access to every department and all company data", is_system: true },
  { id: "r-manager", key: "department_manager", name: "Department Manager", description: "Leads a department", is_system: true },
  { id: "r-employee", key: "employee", name: "Employee", description: "Works inside a department", is_system: true },
  { id: "r-strategist", key: "creative_strategist", name: "Creative Strategist", description: "Owns briefs, angles and creative approvals", is_system: true },
  { id: "r-editor", key: "video_editor", name: "Video Editor", description: "Works on assigned creatives only", is_system: true },
  { id: "r-buyer", key: "media_buyer", name: "Media Buyer", description: "Runs campaigns; reads marketing figures", is_system: true },
  { id: "r-cs", key: "cs_agent", name: "Customer Success Agent", description: "Handles customer success work", is_system: true },
  { id: "r-freelancer", key: "freelancer", name: "Freelancer", description: "Sees only assigned projects and tasks", is_system: true },
  { id: "r-partner", key: "external_partner", name: "External Partner", description: "Sees only what is explicitly shared", is_system: true },
];

export const demoUserRoles: { user_id: string; role_id: string; department_id: string | null }[] = [
  { user_id: "u-mitch", role_id: "r-founder", department_id: null },
  { user_id: "u-nick", role_id: "r-founder", department_id: null },
  { user_id: "u-sanne", role_id: "r-cs", department_id: "d-cs" },
  { user_id: "u-jordy", role_id: "r-freelancer", department_id: null },
];

export const demoInvitations: Invitation[] = [
  { id: "i-1", email: "creative@leafs-underwear.com", role_id: "r-strategist", department_id: "d-cre", status: "pending", expires_at: iso(12), created_at: ago(60 * 26) },
];

export function demoSession(): Session {
  // Preview a role home locally: LEAFS_PREVIEW_AS=video_editor | cs_agent.
  const as = process.env.LEAFS_PREVIEW_AS;
  const perms = as === "video_editor" ? ["creative.read_assigned", "studio.use", "projects.read", "projects.write", "wiki.read", "assets.read_media", "company.read"]
    : as === "cs_agent" ? ["cs.read", "ops.read_stock", "wiki.read", "company.read"] : null;
  return {
    profile: demoProfiles[0],
    roleNames: [perms ? (as === "video_editor" ? "Video Editor" : "Customer Success Agent") : "Founder / Super Admin"],
    access: new Access(perms ? perms.map((permission) => ({ permission, departmentId: null })) : [{ permission: "*", departmentId: null }]),
    preview: true,
    aal2: true,
    needsTwoStep: false,
  };
}

const st = {
  todo: { name: "To do", category: "todo" as const, color: "#5f6663" },
  progress: { name: "In progress", category: "in_progress" as const, color: "#1d6b3a" },
  review: { name: "In review", category: "review" as const, color: "#b37a00" },
};
const task = (identifier: string, title: string, project: { key: string; name: string } | null, due: string | null, status: TaskWithRefs["status"], priority = 0): TaskWithRefs => ({
  id: `t-${identifier}`, identifier, title, project, due_date: due, status, priority, project_id: project ? `p-${project.key}` : null,
  description: null, status_id: "s", created_by: "u-mitch", completed_at: null, archived_at: null, created_at: ago(600),
});

export const demoTasks: TaskWithRefs[] = [
  task("LEAD-3", "Choose the LEAFS OS design direction", { key: "LEAD", name: "Leadership" }, iso(0), st.progress, 3),
  task("CRE-14", "Approve edit v2 — Waistband after 50 washes", { key: "CRE", name: "Creative" }, iso(0), st.review, 2),
  task("MKT-8", "Brief 4 launch statics", { key: "MKT", name: "Marketing" }, iso(0), st.todo, 2),
  task("OPS-31", "Confirm restock date for the green boxer", { key: "OPS", name: "Operations" }, iso(-1), st.progress, 3),
  task("WEB-4", "Final images for PDP Concept 01", { key: "WEB", name: "Website" }, iso(-2), st.todo, 1),
  task("CS-12", "Sign off refund wording for NL and BE", { key: "CS", name: "Customer Success" }, iso(2), st.todo, 1),
  task("T-7", "Renew Monday seats or export boards", null, iso(5), st.todo, 0),
];

export const demoNotifications: Notification[] = [
  { id: "n1", type: "task.assigned", title: "CRE-14 · Approve edit v2 — Waistband after 50 washes", body: "Assigned by Jordy", entity_type: "task", entity_id: "t-CRE-14", read_at: null, created_at: ago(25) },
  { id: "n2", type: "mention", title: "Nick mentioned you in OPS-31", body: "Can we open back-in-stock emails for green before the restock date is final?", entity_type: "task", entity_id: "t-OPS-31", read_at: null, created_at: ago(42) },
  { id: "n3", type: "task.assigned", title: "CS-12 · Sign off refund wording for NL and BE", body: "Assigned by Sanne", entity_type: "task", entity_id: "t-CS-12", read_at: ago(200), created_at: ago(300) },
];

export const demoActivity = [
  { id: 1, actor: "Jordy", text: "moved CRE-14 to In review", at: ago(25) },
  { id: 2, actor: "Sanne", text: "created CS-12", at: ago(300) },
  { id: 3, actor: "Nick", text: "moved OPS-31 to In progress", at: ago(380) },
  { id: 4, actor: "Mitch", text: "created LEAD-3", at: ago(60 * 26) },
];

export const demoAudit: AuditEntry[] = [
  { id: 3, actor_id: "u-mitch", action: "insert", entity_type: "invitations", entity_id: "i-1", before: null, after: { email: "creative@leafs-underwear.com" }, created_at: ago(60 * 26) },
  { id: 2, actor_id: "u-mitch", action: "insert", entity_type: "user_roles", entity_id: "r-freelancer", before: null, after: { user_id: "u-jordy" }, created_at: ago(60 * 50) },
  { id: 1, actor_id: "u-nick", action: "update", entity_type: "profiles", entity_id: "u-sanne", before: { department_id: null }, after: { department_id: "d-cs" }, created_at: ago(60 * 72) },
];

/** Mirrors supabase/migrations/20261204120100_seed_roles.sql for the roles page in preview mode. */
const SEED: Record<string, string[]> = {
  "r-founder": ["*"],
  "r-manager": ["projects.read", "projects.write", "projects.create", "directory.read", "people.team.read", "commandcenter.read", "finance.read_department_budget", "creative.read", "creative.approve", "marketing.read", "marketing.write", "cs.read", "ops.read", "wiki.read", "wiki.write"],
  "r-employee": ["projects.read", "projects.write", "projects.create", "directory.read", "creative.read", "marketing.read", "cs.read", "ops.read", "wiki.read"],
  "r-strategist": ["projects.read", "projects.write", "projects.create", "directory.read", "creative.read", "creative.approve", "marketing.read", "wiki.read"],
  "r-editor": ["creative.read_assigned", "wiki.read"],
  "r-buyer": ["projects.read", "directory.read", "commandcenter.read_marketing", "creative.read", "marketing.read", "marketing.write", "wiki.read"],
  "r-cs": ["projects.read", "projects.write", "directory.read", "cs.read", "ops.read_stock", "wiki.read"],
  "r-freelancer": [],
  "r-partner": [],
};
export const demoRolePermissions = Object.entries(SEED).flatMap(([role_id, perms]) => perms.map((permission_key) => ({ role_id, permission_key })));

/* ---------- Projects (preview mode) ---------- */

export const demoStatuses: Status[] = [
  { id: "s-backlog", project_id: null, name: "Backlog", category: "todo", position: 0, color: "#8a918d" },
  { id: "s-todo", project_id: null, name: "To do", category: "todo", position: 1, color: "#5f6663" },
  { id: "s-progress", project_id: null, name: "In progress", category: "in_progress", position: 2, color: "#1d6b3a" },
  { id: "s-review", project_id: null, name: "In review", category: "review", position: 3, color: "#b37a00" },
  { id: "s-done", project_id: null, name: "Done", category: "done", position: 4, color: "#005c28" },
  { id: "s-canceled", project_id: null, name: "Canceled", category: "canceled", position: 5, color: "#8a918d" },
];

export const demoProjects: (Project & { open: number; done: number; department: string | null })[] = [
  { id: "p-CRE", key: "CRE", name: "Q1 creative testing", description: "Statics and UGC for the January launch push.", department_id: "d-cre", visibility: "department", folder: "Launch Q1", color: "#005c28", created_by: "u-mitch", archived_at: null, created_at: ago(60 * 24 * 6), open: 6, done: 3, department: "Creative" },
  { id: "p-WEB", key: "WEB", name: "PDP Concept 01", description: "New product page in the Studio direction.", department_id: "d-mkt", visibility: "company", folder: "Launch Q1", color: "#2f6fbf", created_by: "u-mitch", archived_at: null, created_at: ago(60 * 24 * 12), open: 4, done: 7, department: "Marketing" },
  { id: "p-OPS", key: "OPS", name: "Green boxer restock", description: "Supplier, sample approval and DayOne inbound.", department_id: "d-ops", visibility: "department", color: "#c2410c", created_by: "u-nick", archived_at: null, created_at: ago(60 * 24 * 3), open: 3, done: 1, department: "Operations" },
];

const P = (id: string): Person => {
  const p = demoProfiles.find((x) => x.id === id)!;
  return { id: p.id, full_name: p.full_name, email: p.email, avatar_url: null };
};
const stOf = (id: string) => {
  const s = demoStatuses.find((x) => x.id === id)!;
  return { name: s.name, category: s.category, color: s.color };
};
export const demoGroups: TaskGroup[] = [
  { id: "g-week", project_id: "p-CRE", name: "This week", color: "#005c28", position: 1 },
  { id: "g-next", project_id: "p-CRE", name: "Next up", color: "#2f6fbf", position: 2 },
  { id: "g-done", project_id: "p-CRE", name: "Done", color: "#6b716e", position: 3 },
];
const groupOf = (status: string) => (status === "s-done" ? "g-done" : status === "s-backlog" ? "g-next" : "g-week");
const pt = (n: number, title: string, status: string, assignees: string[], due: number | null, priority = 0): ProjectTask => ({
  group_id: groupOf(status), start_date: due === null ? null : iso(due - 2), position: n,
  id: `t-CRE-${n}`, identifier: `CRE-${n}`, title, project_id: "p-CRE", project: { key: "CRE", name: "Q1 creative testing" },
  status_id: status, status: stOf(status), assignees: assignees.map(P), due_date: due === null ? null : iso(due), priority,
  description: null, created_by: "u-mitch", completed_at: status === "s-done" ? ago(60 * 24) : null, archived_at: null, created_at: ago(600),
});

export const demoProjectTasks: ProjectTask[] = [
  pt(15, "Brief: anti-chafe on the bike (UGC)", "s-backlog", [], null),
  pt(16, "Hook test — 3 openers for 50 washes", "s-backlog", ["u-mitch"], 6, 1),
  pt(12, "Static: waistband close-up, 4:5", "s-todo", ["u-jordy"], 2, 2),
  pt(13, "Static: feels like nothing on, 1:1", "s-todo", ["u-jordy"], 3, 1),
  pt(14, "Edit v2 — Waistband after 50 washes", "s-review", ["u-jordy", "u-mitch"], 0, 3),
  pt(11, "Script: sweat test 10 km", "s-progress", ["u-mitch"], 1, 2),
  pt(9, "Static: green colourway teaser", "s-done", ["u-jordy"], -3),
  pt(8, "Brief: stays put all day", "s-done", ["u-mitch"], -5),
];

export const demoComments: Comment[] = [
  { id: "c1", body: "v2 is up. Shortened the intro to 1.5 s and moved the wash counter forward.", created_at: ago(40), author: P("u-jordy") },
  { id: "c2", body: "Looks good. Can we try the hook with the wash counter in the first frame?", created_at: ago(18), author: P("u-mitch") },
];
