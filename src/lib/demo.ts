/**
 * Demonstration data for preview mode (LEAFS_PREVIEW=1, never in production).
 * Every screen that shows it carries the "Demonstration data" label.
 */
import { Access } from "@/lib/permissions";
import type { AuditEntry, Department, Invitation, Notification, Profile, Role, TaskWithRefs } from "@/lib/types";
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
  return {
    profile: demoProfiles[0],
    roleNames: ["Founder / Super Admin"],
    access: new Access([{ permission: "*", departmentId: null }]),
    preview: true,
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
