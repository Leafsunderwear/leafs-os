import type { Access } from "./permissions";

export type IconName =
  | "home" | "tasks" | "inbox" | "calendar" | "chart" | "folder" | "film" | "megaphone"
  | "headset" | "box" | "lock" | "book" | "image" | "users" | "shield" | "target";

export interface NavItem {
  label: string;
  href: string;
  icon: IconName;
  /** Shown when the user holds any of these permissions (in any scope). Empty = every active user. */
  anyOf: string[];
  /** Roadmap phase in which the module becomes real; undefined = available now. */
  phase?: number;
  group: "personal" | "company" | "work" | "departments" | "knowledge" | "people" | "admin";
}

export const NAV: NavItem[] = [
  { label: "Home", href: "/home", icon: "home", anyOf: [], group: "personal" },
  { label: "My tasks", href: "/tasks", icon: "tasks", anyOf: [], group: "personal" },
  { label: "Inbox", href: "/inbox", icon: "inbox", anyOf: [], group: "personal" },
  { label: "Calendar", href: "/m/calendar", icon: "calendar", anyOf: [], phase: 2, group: "personal" },
  { label: "Command Center", href: "/m/command-center", icon: "chart", anyOf: ["commandcenter.read", "commandcenter.read_marketing"], phase: 5, group: "company" },
  { label: "Goals & KPIs", href: "/m/goals", icon: "target", anyOf: ["commandcenter.read"], phase: 5, group: "company" },
  { label: "Projects", href: "/m/projects", icon: "folder", anyOf: ["projects.read"], phase: 2, group: "work" },
  { label: "Creative Studio", href: "/m/creative", icon: "film", anyOf: ["creative.read", "creative.read_assigned"], phase: 3, group: "departments" },
  { label: "Marketing", href: "/m/marketing", icon: "megaphone", anyOf: ["marketing.read"], phase: 6, group: "departments" },
  { label: "Customer Success", href: "/m/customer-success", icon: "headset", anyOf: ["cs.read"], phase: 6, group: "departments" },
  { label: "Operations", href: "/m/operations", icon: "box", anyOf: ["ops.read", "ops.read_stock"], phase: 6, group: "departments" },
  { label: "Finance", href: "/m/finance", icon: "lock", anyOf: ["finance.read", "finance.read_department_budget"], phase: 6, group: "departments" },
  { label: "Wiki", href: "/m/wiki", icon: "book", anyOf: ["wiki.read"], phase: 4, group: "knowledge" },
  { label: "Asset Library", href: "/m/assets", icon: "image", anyOf: ["wiki.read"], phase: 4, group: "knowledge" },
  { label: "People", href: "/m/people", icon: "users", anyOf: ["directory.read"], phase: 6, group: "people" },
  { label: "Admin", href: "/admin/users", icon: "shield", anyOf: ["admin.users.read"], group: "admin" },
];

export const MODULE_INFO: Record<string, { title: string; phase: number; summary: string }> = {
  calendar: { title: "Calendar", phase: 2, summary: "Personal, department and company calendars, meetings with agendas and action items that become tasks." },
  "command-center": { title: "Command Center", phase: 5, summary: "Revenue, profit, MER, ROAS and stock in one view, once Shopify and Meta Ads are connected. Every number shows its definition and source." },
  goals: { title: "Goals & KPIs", phase: 5, summary: "Company, quarterly, department and personal goals with owners, targets and progress." },
  projects: { title: "Projects", phase: 2, summary: "Projects with list, table, board, calendar and timeline views on the same tasks. Replaces Monday." },
  creative: { title: "Creative Studio", phase: 3, summary: "Creative pipeline from idea to live, version history and video review with timestamped comments. Replaces the Creative Tracker sheet and Frame.io." },
  marketing: { title: "Marketing", phase: 6, summary: "Campaigns, testing plans, experiments and budgets, connected to creatives and performance." },
  "customer-success": { title: "Customer Success", phase: 6, summary: "Response and resolution times, return reasons and feedback from Commslayer, without copying customer data." },
  operations: { title: "Operations", phase: 6, summary: "Suppliers, purchase orders, stock, reorder alerts and fulfilment with DayOne." },
  finance: { title: "Finance", phase: 6, summary: "P&L, contribution margin, costs, budgets and cashflow for management reporting. Restricted access." },
  wiki: { title: "Wiki", phase: 4, summary: "Company handbook, SOPs and guidelines with nested pages and version history. Replaces Notion." },
  assets: { title: "Asset Library", phase: 4, summary: "Photography, creatives, brand files and documents with versions, tags and permissions." },
  people: { title: "People", phase: 6, summary: "Directory, org chart, onboarding, leave and reviews. Sensitive records restricted." },
};

export function visibleNav(access: Access): NavItem[] {
  return NAV.filter((item) => item.anyOf.length === 0 || access.canAny(item.anyOf));
}
