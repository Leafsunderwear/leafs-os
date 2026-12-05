/** Row types for the Phase 1 tables (mirror supabase/migrations). Regenerate with `supabase gen types` once the project is linked. */

export type ProfileStatus = "active" | "deactivated";
export type StatusCategory = "todo" | "in_progress" | "review" | "done" | "canceled";

export interface Department {
  id: string;
  slug: string;
  name: string;
}

export interface Profile {
  id: string;
  email: string;
  full_name: string | null;
  avatar_url: string | null;
  title: string | null;
  department_id: string | null;
  status: ProfileStatus;
  deactivated_at: string | null;
  created_at: string;
}

export interface Role {
  id: string;
  key: string;
  name: string;
  description: string | null;
  is_system: boolean;
}

export interface UserRole {
  id: string;
  user_id: string;
  role_id: string;
  department_id: string | null;
  created_at: string;
}

export interface Invitation {
  id: string;
  email: string;
  role_id: string;
  department_id: string | null;
  status: "pending" | "accepted" | "revoked";
  expires_at: string;
  created_at: string;
}

export interface Status {
  id: string;
  project_id: string | null;
  name: string;
  category: StatusCategory;
  position: number;
  color: string;
}

export interface Task {
  id: string;
  project_id: string | null;
  identifier: string;
  title: string;
  description: string | null;
  status_id: string;
  priority: number;
  due_date: string | null;
  created_by: string;
  completed_at: string | null;
  archived_at: string | null;
  created_at: string;
}

export interface TaskWithRefs extends Task {
  status: Pick<Status, "name" | "category" | "color"> | null;
  project: { key: string; name: string } | null;
}

export interface Notification {
  id: string;
  type: string;
  title: string;
  body: string | null;
  entity_type: string | null;
  entity_id: string | null;
  read_at: string | null;
  created_at: string;
}

export interface ActivityEvent {
  id: number;
  actor_id: string | null;
  verb: string;
  entity_type: string;
  entity_id: string;
  data: Record<string, unknown>;
  created_at: string;
}

export interface AuditEntry {
  id: number;
  actor_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  created_at: string;
}

export interface Project {
  id: string;
  key: string;
  name: string;
  description: string | null;
  department_id: string | null;
  visibility: "company" | "department" | "members";
  created_by: string | null;
  archived_at: string | null;
  created_at: string;
}

export interface Person {
  id: string;
  full_name: string | null;
  email: string;
  avatar_url: string | null;
}

export interface ProjectTask extends TaskWithRefs {
  assignees: Person[];
}

export interface Comment {
  id: string;
  body: string;
  created_at: string;
  author: Person | null;
}

export type CalendarKind = "meeting" | "event" | "deadline" | "launch" | "leave";
export type CalendarScope = "personal" | "department" | "company";

export interface CalendarEvent {
  id: string;
  title: string;
  description: string | null;
  kind: CalendarKind;
  calendar: CalendarScope;
  department_id: string | null;
  project_id: string | null;
  starts_at: string;
  ends_at: string;
  all_day: boolean;
  location: string | null;
  meeting_url: string | null;
  created_by: string;
  attendees: (Person & { response: "pending" | "accepted" | "declined" })[];
}

export interface ActionItem {
  id: string;
  title: string;
  assignee_id: string | null;
  due_date: string | null;
  task_id: string | null;
  task_identifier?: string | null;
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  audience: "company" | "department";
  department_id: string | null;
  pinned: boolean;
  published_at: string;
  author: Person | null;
}

export type GoalStatus = "on_track" | "at_risk" | "off_track" | "done";

export interface Goal {
  id: string;
  parent_id: string | null;
  title: string;
  description: string | null;
  level: "company" | "department" | "personal";
  department_id: string | null;
  owner: Person | null;
  owner_id: string;
  period: string | null;
  due_date: string | null;
  unit: string;
  start_value: number;
  target_value: number;
  current_value: number;
  status: GoalStatus;
}

export interface GoalUpdate {
  id: string;
  value: number;
  status: GoalStatus;
  note: string | null;
  created_at: string;
  author: Person | null;
}
