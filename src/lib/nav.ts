import type { Access } from "./permissions";

export type IconName =
  | "home" | "tasks" | "inbox" | "calendar" | "chart" | "folder" | "film" | "megaphone"
  | "headset" | "box" | "lock" | "book" | "image" | "users" | "shield" | "target" | "news" | "sparkles";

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
  { label: "Calendar", href: "/calendar", icon: "calendar", anyOf: [], group: "personal" },
  { label: "Command Center", href: "/m/command-center", icon: "chart", anyOf: ["commandcenter.read", "commandcenter.read_marketing"], phase: 5, group: "company" },
  { label: "Goals & KPIs", href: "/goals", icon: "target", anyOf: ["company.read"], group: "company" },
  { label: "Announcements", href: "/announcements", icon: "news", anyOf: ["company.read"], group: "company" },
  { label: "Projects", href: "/projects", icon: "folder", anyOf: [], group: "work" },
  { label: "Creative Studio", href: "/creative", icon: "film", anyOf: ["creative.read", "creative.read_assigned"], group: "departments" },
  { label: "AI Studio", href: "/studio", icon: "sparkles", anyOf: ["studio.use"], group: "departments" },
  { label: "Marketing", href: "/m/marketing", icon: "megaphone", anyOf: ["marketing.read"], phase: 6, group: "departments" },
  { label: "Customer Success", href: "/m/customer-success", icon: "headset", anyOf: ["cs.read"], phase: 6, group: "departments" },
  { label: "Operations", href: "/m/operations", icon: "box", anyOf: ["ops.read", "ops.read_stock"], phase: 6, group: "departments" },
  { label: "Finance", href: "/m/finance", icon: "lock", anyOf: ["finance.read", "finance.read_department_budget"], phase: 6, group: "departments" },
  { label: "Wiki", href: "/wiki", icon: "book", anyOf: ["wiki.read"], group: "knowledge" },
  { label: "Asset Library", href: "/m/assets", icon: "image", anyOf: ["wiki.read"], phase: 4, group: "knowledge" },
  { label: "People", href: "/people", icon: "users", anyOf: ["directory.read"], group: "people" },
  { label: "Admin", href: "/admin/users", icon: "shield", anyOf: ["admin.users.read"], group: "admin" },
];

export const MODULE_INFO: Record<string, { title: string; phase: number; summary: string }> = {
  "command-center": { title: "Command Center", phase: 5, summary: "Revenue, profit, MER, ROAS and stock in one view, once Shopify and Meta Ads are connected. Every number shows its definition and source." },
  marketing: { title: "Marketing", phase: 6, summary: "Campaigns, testing plans, experiments and budgets, connected to creatives and performance." },
  "customer-success": { title: "Customer Success", phase: 6, summary: "Response and resolution times, return reasons and feedback from Commslayer, without copying customer data." },
  operations: { title: "Operations", phase: 6, summary: "Suppliers, purchase orders, stock, reorder alerts and fulfilment with DayOne." },
  finance: { title: "Finance", phase: 6, summary: "P&L, contribution margin, costs, budgets and cashflow for management reporting. Restricted access." },
  assets: { title: "Asset Library", phase: 4, summary: "Photography, creatives, brand files and documents with versions, tags and permissions." },
};

export function visibleNav(access: Access): NavItem[] {
  return NAV.filter((item) => item.anyOf.length === 0 || access.canAny(item.anyOf));
}
