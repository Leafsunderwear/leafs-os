/** Demonstration data for calendar, goals and announcements (preview mode only, always labelled). */
import { demoProfiles } from "@/lib/demo";
import { addDays, localDate, zonedToUtc } from "@/lib/time";
import type { ActionItem, Announcement, CalendarEvent, Goal, GoalUpdate, Person } from "@/lib/types";

const P = (id: string): Person => {
  const p = demoProfiles.find((x) => x.id === id)!;
  return { id: p.id, full_name: p.full_name, email: p.email, avatar_url: null };
};
const today = localDate();
const at = (dayOffset: number, time: string) => zonedToUtc(addDays(today, dayOffset), time).toISOString();
const att = (id: string, response: "pending" | "accepted" | "declined" = "accepted") => ({ ...P(id), response });

const ev = (id: string, title: string, kind: CalendarEvent["kind"], calendar: CalendarEvent["calendar"], d: number, from: string, to: string, attendees: CalendarEvent["attendees"], extra: Partial<CalendarEvent> = {}): CalendarEvent => ({
  id, title, kind, calendar, description: null, department_id: null, project_id: null,
  starts_at: at(d, from), ends_at: at(d, to), all_day: false, location: null, meeting_url: null, created_by: "u-mitch", attendees, ...extra,
});

export const demoEvents: CalendarEvent[] = [
  ev("e1", "Weekly growth sync", "meeting", "company", 0, "09:30", "10:15", [att("u-mitch"), att("u-nick")], { meeting_url: "https://meet.google.com/" }),
  ev("e2", "Editor onboarding — credit system", "meeting", "personal", 0, "13:00", "14:00", [att("u-mitch"), att("u-jordy")]),
  ev("e3", "DayOne fulfilment check-in", "meeting", "department", 0, "16:00", "16:30", [att("u-nick"), att("u-mitch", "pending")], { department_id: "d-ops" }),
  ev("e4", "Creative review: January statics", "meeting", "department", 1, "11:00", "12:00", [att("u-mitch"), att("u-jordy")], { department_id: "d-cre" }),
  ev("e5", "Green boxer back in stock", "launch", "company", 4, "00:00", "23:59", [], { all_day: true }),
  ev("e6", "CS quality review", "meeting", "department", 2, "15:00", "15:45", [att("u-sanne"), att("u-nick")], { department_id: "d-cs" }),
  ev("e7", "Month close: November figures", "deadline", "company", 3, "00:00", "23:59", [], { all_day: true }),
  ev("e8", "Supplier call — sample approval", "meeting", "personal", -2, "10:00", "10:30", [att("u-nick"), att("u-mitch")]),
];

export const demoNotes = { agenda: "1. Credit system and pricing per creative\n2. Frame.io → LEAFS OS review flow\n3. First three briefs", notes: "Jordy starts with LF-0142 and two statics. Credits reviewed after two weeks." };

export const demoActionItems: ActionItem[] = [
  { id: "a1", title: "Send Jordy the brand guidelines and Mont files", assignee_id: "u-mitch", due_date: addDays(today, 1), task_id: null },
  { id: "a2", title: "Draft first three creative briefs", assignee_id: "u-mitch", due_date: addDays(today, 3), task_id: "t-CRE-15", task_identifier: "CRE-15" },
];

export const demoAnnouncements: Announcement[] = [
  { id: "n1", title: "LEAFS now ships to Belgium", body: "Free shipping from €50, €4.95 below that — the same for the Netherlands and Belgium. Customer Success templates have been updated.", audience: "company", department_id: null, pinned: true, published_at: at(0, "08:10"), author: P("u-nick") },
  { id: "n2", title: "Welcome Jordy, our first video editor", body: "Jordy works on credits. Briefs, versions and feedback live in LEAFS OS from now on instead of Frame.io.", audience: "company", department_id: null, pinned: false, published_at: at(-3, "17:20"), author: P("u-mitch") },
];

const g = (id: string, title: string, level: Goal["level"], owner: string, unit: string, start: number, target: number, current: number, status: Goal["status"], extra: Partial<Goal> = {}): Goal => ({
  id, parent_id: null, title, description: null, level, department_id: null, owner: P(owner), owner_id: owner,
  period: "2027-Q1", due_date: "2027-03-31", unit, start_value: start, target_value: target, current_value: current, status, ...extra,
});

export const demoGoals: Goal[] = [
  g("g1", "Reach €150k revenue in Q1", "company", "u-mitch", "€", 0, 150000, 41200, "on_track"),
  g("g1a", "MER above 2.5 on Meta", "company", "u-mitch", "×", 0, 2.5, 2.67, "on_track", { parent_id: "g1", metric: "mer", metric_start: "2026-12-01" }),
  g("g1b", "Launch 40 new creatives", "department", "u-mitch", "#", 0, 40, 11, "at_risk", { parent_id: "g1", department_id: "d-cre" }),
  g("g2", "Customer satisfaction 4.6+", "company", "u-nick", "★", 4.2, 4.6, 4.4, "at_risk"),
  g("g2a", "First response under 6 hours", "department", "u-sanne", "h", 24, 6, 6, "done", { parent_id: "g2", department_id: "d-cs" }),
  g("g3", "Green boxer restock delivered", "department", "u-nick", "%", 0, 100, 35, "off_track", { department_id: "d-ops" }),
];

export const demoGoalUpdates: GoalUpdate[] = [
  { id: "u2", value: 41200, status: "on_track", note: "Belgium live, first BE orders coming in.", created_at: at(0, "09:00"), author: P("u-mitch") },
  { id: "u1", value: 28900, status: "on_track", note: null, created_at: at(-7, "09:00"), author: P("u-mitch") },
];
