import type { Access } from "./permissions";

export type IconName =
  | "home" | "tasks" | "inbox" | "calendar" | "chart" | "folder" | "film" | "megaphone"
  | "headset" | "box" | "lock" | "book" | "image" | "users" | "shield" | "target" | "news" | "sparkles" | "database";

/** Sidebar sections, top to bottom. "settings" sits at the bottom of the rail and is for admins only. */
export type NavGroup = "personal" | "insights" | "work" | "company" | "settings";

export const GROUP_LABEL: Record<NavGroup, string> = {
  personal: "", insights: "Insights", work: "Work", company: "Company", settings: "Settings",
};

export interface NavItem {
  label: string;
  /** Shorter name for the collapsed rail, where the name sits under the icon. */
  short?: string;
  href: string;
  icon: IconName;
  /** Shown when the user holds any of these permissions (in any scope). Empty = every active user. */
  anyOf: string[];
  /** Hidden for video editors and CS agents, who get a focused menu (Mitch, 18 Dec). */
  notForFocusedRoles?: boolean;
  /** Being built: shown with an "In progress" mark in the menu. */
  inProgress?: boolean;
  /** Roadmap phase in which the module becomes real; undefined = available now. */
  phase?: number;
  group: NavGroup;
}

export const NAV: NavItem[] = [
  { label: "Home", href: "/home", icon: "home", anyOf: [], group: "personal" },
  { label: "Tasks", href: "/tasks", icon: "tasks", anyOf: [], group: "personal" },
  { label: "Calendar", href: "/calendar", icon: "calendar", anyOf: [], group: "personal" },
  { label: "Data", href: "/command-center", icon: "chart", anyOf: ["commandcenter.read", "commandcenter.read_marketing"], group: "insights" },
  { label: "Goals", href: "/goals", icon: "target", anyOf: ["company.read"], group: "insights", notForFocusedRoles: true },
  { label: "Research", href: "/research", icon: "database", anyOf: ["research.use"], group: "insights", inProgress: true },
  { label: "Projects", href: "/projects", icon: "folder", anyOf: ["projects.read", "projects.read_all", "projects.create"], group: "work" },
  { label: "Creative Management", short: "Creatives", href: "/creative", icon: "film", anyOf: ["creative.read", "creative.read_assigned"], group: "work" },
  { label: "AI Studio", href: "/studio", icon: "sparkles", anyOf: ["studio.use"], group: "work" },
  // Operations is the company hub: department hubs, Wiki, Assets, onboardings and tools all live inside it (feedback 16 Dec).
  // Marketing is off the menu for now; its pages still exist and campaigns still show in Creative Management.
  { label: "Operations", href: "/operations", icon: "box", anyOf: ["ops.read", "ops.write", "wiki.read", "assets.read", "assets.read_media"], group: "company" },
  { label: "Finance", href: "/finance", icon: "lock", anyOf: ["finance.read", "finance.write"], group: "company" },
  // Settings: admins only (feedback 14 Dec). Inbox, Announcements and Customer Success are off the menu for now;
  // their pages still exist and notifications still show on Home.
  { label: "People", href: "/people", icon: "users", anyOf: ["admin.users.read"], group: "settings" },
  { label: "Admin", href: "/admin/users", icon: "shield", anyOf: ["admin.users.read"], group: "settings" },
];

export const MODULE_INFO: Record<string, { title: string; phase: number; summary: string }> = {
  marketing: { title: "Marketing", phase: 6, summary: "Campaigns, testing plans, experiments and budgets, connected to creatives and performance." },
  operations: { title: "Operations", phase: 6, summary: "Suppliers, purchase orders, stock, reorder alerts and fulfilment with DayOne." },
  finance: { title: "Finance", phase: 6, summary: "P&L, contribution margin, costs, budgets and cashflow for management reporting. Restricted access." },
  assets: { title: "Asset Library", phase: 4, summary: "Photography, creatives, brand files and documents with versions, tags and permissions." },
};

/**
 * Video editors and Customer Success agents work in a focused menu: their own work, not company dashboards.
 * Recognised by their rights, so it also follows changes made in Admin → Roles & permissions.
 */
export function isFocusedRole(access: Access): "editor" | "cs" | null {
  if (access.isSuperAdmin) return null;
  if (access.canAnywhere("creative.read_assigned") && !access.canAnywhere("creative.read")) return "editor";
  if (access.canAnywhere("cs.read") && !access.canAny(["commandcenter.read", "projects.read", "projects.read_all"])) return "cs";
  return null;
}

export function visibleNav(access: Access): NavItem[] {
  const focused = isFocusedRole(access) !== null;
  return NAV.filter((item) => (item.anyOf.length === 0 || access.canAny(item.anyOf)) && !(focused && item.notForFocusedRoles));
}
