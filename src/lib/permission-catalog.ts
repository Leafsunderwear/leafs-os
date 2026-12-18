/**
 * Every permission in plain words, grouped the way the menu is. Used by Admin → Roles & access.
 * The database (permissions table + RLS) stays the source of truth; this only labels and orders.
 */
export interface PermissionInfo {
  key: string;
  label: string;
  /** "view" < "edit" < "manage" — used to summarise what someone can do in a module. */
  level: "view" | "edit" | "manage";
  costly?: boolean;
  sensitive?: boolean;
}

export const PERMISSION_GROUPS: { module: string; items: PermissionInfo[] }[] = [
  { module: "Projects & tasks", items: [
    { key: "projects.read", label: "See projects of their department", level: "view" },
    { key: "projects.write", label: "Edit tasks in those projects", level: "edit" },
    { key: "projects.create", label: "Create projects", level: "edit" },
    { key: "projects.read_all", label: "See every project", level: "view" },
    { key: "projects.write_all", label: "Edit every project", level: "manage" },
    { key: "links.read_all", label: "See every link between records", level: "view" },
  ] },
  { module: "Creative Management", items: [
    { key: "creative.read_assigned", label: "Only creatives assigned to them", level: "view" },
    { key: "creative.read", label: "See all creatives", level: "view" },
    { key: "creative.write", label: "Create and edit creatives and briefs", level: "edit" },
    { key: "creative.approve", label: "Approve or request changes", level: "manage" },
  ] },
  { module: "AI Studio", items: [
    { key: "studio.use", label: "Generate and edit images with AI", level: "edit", costly: true },
  ] },
  { module: "Data", items: [
    { key: "commandcenter.read_marketing", label: "Marketing figures", level: "view" },
    { key: "commandcenter.read", label: "All business figures (revenue, orders, profit)", level: "view", sensitive: true },
  ] },
  { module: "Goals & company", items: [
    { key: "company.read", label: "Company calendar, announcements and goals", level: "view" },
    { key: "goals.write", label: "Create and update goals", level: "edit" },
    { key: "calendar.company.write", label: "Add company calendar events", level: "edit" },
    { key: "announcements.write", label: "Publish announcements", level: "edit" },
  ] },
  { module: "Research", items: [
    { key: "research.use", label: "Ask the research assistant (databank)", level: "edit", costly: true },
  ] },
  { module: "Operations, Wiki & Assets", items: [
    { key: "wiki.read", label: "Read the Wiki and department hubs", level: "view" },
    { key: "wiki.write", label: "Write Wiki pages", level: "edit" },
    { key: "assets.read_media", label: "Brand & product media only (logos, photos, designs)", level: "view" },
    { key: "assets.read", label: "View and download all assets, incl. documents", level: "view" },
    { key: "assets.write", label: "Upload and edit assets", level: "edit" },
    { key: "ops.read_stock", label: "Stock levels", level: "view" },
    { key: "ops.read", label: "Operations workspace", level: "view" },
    { key: "ops.write", label: "Onboardings, tools and access", level: "edit" },
  ] },
  { module: "Customer Success", items: [
    { key: "cs.read", label: "Customer Success workspace", level: "view" },
  ] },
  { module: "Marketing", items: [
    { key: "marketing.read", label: "Campaigns", level: "view" },
    { key: "marketing.write", label: "Edit campaigns and budgets", level: "edit" },
  ] },
  { module: "Finance", items: [
    { key: "finance.read_department_budget", label: "Budget of their own department", level: "view", sensitive: true },
    { key: "finance.read", label: "Finance workspace", level: "view", sensitive: true },
    { key: "finance.write", label: "Edit costs and cash figures", level: "manage", sensitive: true },
  ] },
  { module: "People", items: [
    { key: "directory.read", label: "Team directory", level: "view" },
    { key: "people.team.read", label: "Details of their own team", level: "view" },
    { key: "people.sensitive.read", label: "Sensitive employee records", level: "view", sensitive: true },
  ] },
  { module: "Admin", items: [
    { key: "admin.users.read", label: "See users and invitations", level: "view", sensitive: true },
    { key: "admin.users.manage", label: "Invite and deactivate users", level: "manage", sensitive: true },
    { key: "admin.roles.manage", label: "Assign roles to users", level: "manage", sensitive: true },
    { key: "admin.audit.read", label: "Read the audit log", level: "view", sensitive: true },
  ] },
];

export const ALL_PERMISSION_KEYS = PERMISSION_GROUPS.flatMap((g) => g.items.map((i) => i.key));

/** Permissions that make an account an admin: those accounts must use two-step sign-in. */
export const ADMIN_PERMISSIONS = ["*", "admin.users.manage", "admin.roles.manage", "finance.write"];
