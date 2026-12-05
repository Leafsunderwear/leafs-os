"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { isPreview } from "@/lib/env";
import { getSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { zonedToUtc } from "@/lib/time";

export interface FormState { ok: boolean; message: string }
const PREVIEW: FormState = { ok: false, message: "Preview mode: nothing is saved." };
const uuid = z.string().uuid();
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const time = z.string().regex(/^\d{2}:\d{2}$/);

const NewEvent = z.object({
  title: z.string().trim().min(1, "Give the event a title").max(300),
  kind: z.enum(["meeting", "event", "deadline", "launch", "leave"]),
  calendar: z.enum(["personal", "department", "company"]),
  department_id: z.union([z.literal(""), uuid]),
  date,
  end_date: z.union([z.literal(""), date]).optional(),
  start_time: z.union([z.literal(""), time]),
  end_time: z.union([z.literal(""), time]),
  all_day: z.literal("on").optional(),
  location: z.string().trim().max(300).optional(),
  meeting_url: z.union([z.literal(""), z.string().url("Meeting link must be a full URL")]).optional(),
  description: z.string().max(10000).optional(),
});

export async function createEvent(_prev: FormState, form: FormData): Promise<FormState> {
  const parsed = NewEvent.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message };
  if (isPreview) return PREVIEW;
  const d = parsed.data;
  const allDay = d.all_day === "on" || !d.start_time;
  const endDate = d.end_date || d.date;
  const starts = zonedToUtc(d.date, allDay ? "00:00" : d.start_time);
  const ends = zonedToUtc(endDate, allDay ? "23:59" : d.end_time || d.start_time);
  if (ends < starts) return { ok: false, message: "The end is before the start." };
  if (d.calendar === "department" && !d.department_id) return { ok: false, message: "Choose a department for a department event." };

  const attendees = z.array(uuid).parse(form.getAll("attendee"));
  const session = await getSession();
  const supabase = await createClient();
  const { data: ev, error } = await supabase.from("calendar_events").insert({
    title: d.title, kind: d.kind, calendar: d.calendar, department_id: d.calendar === "department" ? d.department_id : null,
    starts_at: starts.toISOString(), ends_at: ends.toISOString(), all_day: allDay,
    location: d.location || null, meeting_url: d.meeting_url || null, description: d.description || null,
    created_by: session.profile.id,
  }).select("id").single();
  if (error || !ev) {
    return { ok: false, message: error?.code === "42501" ? "You can't add events to that calendar." : "The event could not be saved." };
  }
  const invite = [...new Set([session.profile.id, ...attendees])];
  await supabase.from("event_attendees").insert(invite.map((user_id) => ({ event_id: ev.id, user_id, response: user_id === session.profile.id ? "accepted" : "pending" })));
  revalidatePath("/calendar");
  revalidatePath("/home");
  redirect(`/calendar/${ev.id}`);
}

export async function respond(eventId: string, response: "accepted" | "declined") {
  if (isPreview) return;
  const session = await getSession();
  const supabase = await createClient();
  await supabase.from("event_attendees").update({ response }).eq("event_id", uuid.parse(eventId)).eq("user_id", session.profile.id);
  revalidatePath(`/calendar/${eventId}`);
  revalidatePath("/home");
}

export async function deleteEvent(eventId: string) {
  if (isPreview) return;
  const supabase = await createClient();
  await supabase.from("calendar_events").delete().eq("id", uuid.parse(eventId));
  revalidatePath("/calendar");
  redirect("/calendar");
}

export async function saveNotes(eventId: string, agenda: string, notes: string) {
  if (isPreview) return { ok: false };
  const session = await getSession();
  const supabase = await createClient();
  const { error } = await supabase.from("meeting_notes").upsert({
    event_id: uuid.parse(eventId), agenda: agenda.slice(0, 20000), notes: notes.slice(0, 50000),
    updated_by: session.profile.id, updated_at: new Date().toISOString(),
  });
  revalidatePath(`/calendar/${eventId}`);
  return { ok: !error };
}

const NewItem = z.object({
  event_id: uuid,
  title: z.string().trim().min(1, "Describe the action").max(500),
  assignee_id: z.union([z.literal(""), uuid]),
  due_date: z.union([z.literal(""), date]),
});

export async function addActionItem(_prev: FormState, form: FormData): Promise<FormState> {
  const parsed = NewItem.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message };
  if (isPreview) return PREVIEW;
  const session = await getSession();
  const supabase = await createClient();
  const { error } = await supabase.from("action_items").insert({
    event_id: parsed.data.event_id, title: parsed.data.title, created_by: session.profile.id,
    assignee_id: parsed.data.assignee_id || null, due_date: parsed.data.due_date || null,
  });
  if (error) return { ok: false, message: "The action item could not be saved." };
  revalidatePath(`/calendar/${parsed.data.event_id}`);
  return { ok: true, message: "" };
}

/** Turns an action item into a personal task for its assignee (or the current user), linked back to the item. */
export async function convertToTask(itemId: string, eventId: string) {
  if (isPreview) return;
  const session = await getSession();
  const supabase = await createClient();
  const { data: item } = await supabase.from("action_items").select("*").eq("id", uuid.parse(itemId)).single();
  if (!item || item.task_id) return;
  const { data: status } = await supabase.from("statuses").select("id").is("project_id", null).eq("name", "To do").single();
  if (!status) return;
  const { data: task } = await supabase.from("tasks").insert({
    title: item.title, due_date: item.due_date, status_id: status.id, created_by: session.profile.id,
    description: "From meeting action items.",
  }).select("id").single();
  if (!task) return;
  await supabase.from("task_assignees").insert({ task_id: task.id, user_id: item.assignee_id ?? session.profile.id, assigned_by: session.profile.id });
  await supabase.from("action_items").update({ task_id: task.id }).eq("id", item.id);
  await supabase.from("entity_links").insert({ from_type: "task", from_id: task.id, to_type: "event", to_id: uuid.parse(eventId), created_by: session.profile.id });
  revalidatePath(`/calendar/${eventId}`);
  revalidatePath("/tasks");
  revalidatePath("/home");
}
