"use client";

import { useActionState, useState } from "react";
import { createEvent, type FormState } from "../actions";
import { personName } from "@/components/people";
import { buttonClass, cn, inputClass } from "@/components/ui/primitives";
import type { Department, Person } from "@/lib/types";

const label = "flex flex-col gap-1.5 text-xs font-medium text-ink-2";

export function EventForm({ defaultDate, people, departments, myDepartment, canCompany }: {
  defaultDate: string; people: Person[]; departments: Department[]; myDepartment: string | null; canCompany: boolean;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(createEvent, { ok: false, message: "" });
  const [allDay, setAllDay] = useState(false);
  const [scope, setScope] = useState("personal");

  return (
    <form action={action} className="flex flex-col gap-5">
      <label className={label}>Title<input name="title" required maxLength={300} placeholder="Weekly growth sync" className={inputClass} autoFocus /></label>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label className={label}>Type
          <select name="kind" defaultValue="meeting" className={inputClass}>
            <option value="meeting">Meeting</option><option value="event">Event</option><option value="launch">Launch</option>
            <option value="deadline">Deadline</option><option value="leave">Leave / time off</option>
          </select>
        </label>
        <label className={label}>Calendar
          <select name="calendar" value={scope} onChange={(e) => setScope(e.target.value)} className={inputClass}>
            <option value="personal">Personal (only me and invitees)</option>
            <option value="department">Department</option>
            {canCompany && <option value="company">Company</option>}
          </select>
        </label>
      </div>
      {scope === "department" && (
        <label className={label}>Department
          <select name="department_id" defaultValue={myDepartment ?? departments[0]?.id} className={inputClass}>
            {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </label>
      )}
      {scope !== "department" && <input type="hidden" name="department_id" value="" />}

      <div className="flex flex-col gap-3 rounded-lg border border-line p-4">
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="all_day" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} className="accent-brand" />All day</label>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <label className={label}>Date<input type="date" name="date" required defaultValue={defaultDate} className={inputClass} /></label>
          {allDay ? (
            <label className={label}>Until<input type="date" name="end_date" defaultValue={defaultDate} className={inputClass} /></label>
          ) : (
            <>
              <label className={label}>From<input type="time" name="start_time" required defaultValue="09:00" step={900} className={inputClass} /></label>
              <label className={label}>To<input type="time" name="end_time" required defaultValue="09:30" step={900} className={inputClass} /></label>
            </>
          )}
          {allDay && <><input type="hidden" name="start_time" value="" /><input type="hidden" name="end_time" value="" /></>}
        </div>
        <p className="text-xs text-ink-2">Times are in Amsterdam time.</p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label className={label}>Location <span className="font-normal">(optional)</span><input name="location" maxLength={300} className={inputClass} /></label>
        <label className={label}>Meeting link <span className="font-normal">(optional)</span><input name="meeting_url" type="url" placeholder="https://meet.google.com/…" className={inputClass} /></label>
      </div>

      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1.5 text-xs font-medium text-ink-2">Invite</legend>
        <div className="flex flex-wrap gap-1.5">
          {people.map((p) => (
            <label key={p.id} className="flex cursor-pointer items-center gap-1.5 rounded-md border border-line-strong px-2.5 py-1 text-sm has-[:checked]:border-brand has-[:checked]:bg-brand-tint has-[:checked]:text-brand">
              <input type="checkbox" name="attendee" value={p.id} className="sr-only" />{personName(p)}
            </label>
          ))}
          {people.length === 0 && <span className="text-sm text-ink-2">No one else to invite yet.</span>}
        </div>
      </fieldset>

      <label className={label}>Description <span className="font-normal">(optional)</span>
        <textarea name="description" rows={3} className={cn(inputClass, "h-auto py-2")} />
      </label>

      {state.message && <p role="alert" className="text-sm text-danger">{state.message}</p>}
      <div><button type="submit" disabled={pending} className={buttonClass.primary}>{pending ? "Saving…" : "Create event"}</button></div>
    </form>
  );
}
