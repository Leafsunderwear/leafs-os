import "server-only";
import { withLiveValues } from "@/lib/goal-metrics";
import { isPreview } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import type { ActionItem, Announcement, CalendarEvent, Goal, GoalUpdate, Person } from "@/lib/types";
import * as demo from "@/lib/demo-modules";

const PERSON = "id, full_name, email, avatar_url";

/* ---------------- Calendar ---------------- */

const EVENT_SELECT = `*, attendees:event_attendees(response, person:profiles(${PERSON}))`;
type RawEvent = Omit<CalendarEvent, "attendees"> & { attendees: { response: CalendarEvent["attendees"][number]["response"]; person: Person | null }[] };
const shapeEvent = (e: RawEvent): CalendarEvent => ({
  ...e, attendees: e.attendees.filter((a) => a.person).map((a) => ({ ...a.person!, response: a.response })),
});

/** Events overlapping [fromIso, toIso) that the user may see (RLS). */
export async function getEvents(fromIso: string, toIso: string): Promise<CalendarEvent[]> {
  if (isPreview) return demo.demoEvents.filter((e) => e.ends_at >= fromIso && e.starts_at < toIso);
  const supabase = await createClient();
  const { data } = await supabase.from("calendar_events").select(EVENT_SELECT)
    .lt("starts_at", toIso).gte("ends_at", fromIso).order("starts_at");
  return ((data ?? []) as unknown as RawEvent[]).map(shapeEvent);
}

export async function getEvent(id: string): Promise<{ event: CalendarEvent; notes: { agenda: string; notes: string }; items: ActionItem[] } | null> {
  if (isPreview) {
    const event = demo.demoEvents.find((e) => e.id === id);
    return event ? { event, notes: demo.demoNotes, items: demo.demoActionItems } : null;
  }
  const supabase = await createClient();
  const { data } = await supabase.from("calendar_events").select(EVENT_SELECT).eq("id", id).maybeSingle();
  if (!data) return null;
  const [{ data: notes }, { data: items }] = await Promise.all([
    supabase.from("meeting_notes").select("agenda, notes").eq("event_id", id).maybeSingle(),
    supabase.from("action_items").select("id, title, assignee_id, due_date, task_id, task:tasks(identifier)").eq("event_id", id).order("created_at"),
  ]);
  type RawItem = ActionItem & { task: { identifier: string } | null };
  return {
    event: shapeEvent(data as unknown as RawEvent),
    notes: { agenda: notes?.agenda ?? "", notes: notes?.notes ?? "" },
    items: ((items ?? []) as unknown as RawItem[]).map((i) => ({ ...i, task_identifier: i.task?.identifier ?? null })),
  };
}

/* ---------------- Announcements ---------------- */

export async function getAnnouncements(limit = 20): Promise<Announcement[]> {
  if (isPreview) return demo.demoAnnouncements.slice(0, limit);
  const supabase = await createClient();
  const { data } = await supabase.from("announcements").select(`*, author:profiles(${PERSON})`)
    .order("pinned", { ascending: false }).order("published_at", { ascending: false }).limit(limit);
  return (data ?? []) as unknown as Announcement[];
}

/* ---------------- Goals ---------------- */

const GOAL_SELECT = `*, owner:profiles!goals_owner_id_fkey(${PERSON})`;
const num = (g: Goal): Goal => ({ ...g, start_value: Number(g.start_value), target_value: Number(g.target_value), current_value: Number(g.current_value) });

export async function getGoals(): Promise<Goal[]> {
  if (isPreview) return withLiveValues(demo.demoGoals);
  const supabase = await createClient();
  const { data } = await supabase.from("goals").select(GOAL_SELECT).is("archived_at", null).order("created_at");
  return withLiveValues(((data ?? []) as unknown as Goal[]).map(num));
}

export async function getGoal(id: string): Promise<{ goal: Goal; children: Goal[]; updates: GoalUpdate[] } | null> {
  if (isPreview) {
    const goal = demo.demoGoals.find((x) => x.id === id);
    return goal ? { goal, children: demo.demoGoals.filter((x) => x.parent_id === id), updates: demo.demoGoalUpdates } : null;
  }
  const supabase = await createClient();
  const { data } = await supabase.from("goals").select(GOAL_SELECT).eq("id", id).maybeSingle();
  if (!data) return null;
  const [{ data: children }, { data: updates }] = await Promise.all([
    supabase.from("goals").select(GOAL_SELECT).eq("parent_id", id).is("archived_at", null).order("created_at"),
    supabase.from("goal_updates").select(`id, value, status, note, created_at, author:profiles(${PERSON})`).eq("goal_id", id).order("created_at", { ascending: false }),
  ]);
  const [goal, ...kids] = await withLiveValues([num(data as unknown as Goal), ...((children ?? []) as unknown as Goal[]).map(num)]);
  return {
    goal,
    children: kids,
    updates: ((updates ?? []) as unknown as GoalUpdate[]).map((u) => ({ ...u, value: Number(u.value) })),
  };
}

/** Progress 0–100 from start to target; works for goals where lower is better (target < start). */
export function goalProgress(g: Pick<Goal, "start_value" | "target_value" | "current_value" | "status">) {
  if (g.status === "done") return 100;
  const span = g.target_value - g.start_value;
  if (span === 0) return g.current_value === g.target_value ? 100 : 0;
  // Floor, so a goal only shows 100% once the target is actually reached (2.49 of 2.5 is 99%, not 100%).
  return Math.max(0, Math.min(100, Math.floor(((g.current_value - g.start_value) / span) * 100)));
}

/* ---------------- Workload ---------------- */

/** Open tasks per person (for people with a project read-all view); RLS limits what is counted. */
export async function getWorkload(): Promise<{ person: Person; open: number; overdue: number }[]> {
  const today = new Date().toISOString().slice(0, 10);
  if (isPreview) {
    const { demoProfiles } = await import("@/lib/demo");
    const counts: Record<string, [number, number]> = { "u-mitch": [9, 2], "u-nick": [6, 1], "u-sanne": [4, 0], "u-jordy": [5, 0] };
    return demoProfiles.map((p) => ({ person: { id: p.id, full_name: p.full_name, email: p.email, avatar_url: null }, open: counts[p.id][0], overdue: counts[p.id][1] }));
  }
  const supabase = await createClient();
  const { data } = await supabase.from("task_assignees")
    .select(`person:profiles!task_assignees_user_id_fkey(${PERSON}), task:tasks!inner(due_date, completed_at, archived_at)`)
    .is("task.completed_at", null).is("task.archived_at", null);
  type Row = { person: Person | null; task: { due_date: string | null } };
  const map = new Map<string, { person: Person; open: number; overdue: number }>();
  for (const r of (data ?? []) as unknown as Row[]) {
    if (!r.person) continue;
    const e = map.get(r.person.id) ?? { person: r.person, open: 0, overdue: 0 };
    e.open++;
    if (r.task.due_date && r.task.due_date < today) e.overdue++;
    map.set(r.person.id, e);
  }
  return [...map.values()].sort((a, b) => b.open - a.open);
}
