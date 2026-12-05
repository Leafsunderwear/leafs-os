import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ActionItems } from "./action-items";
import { MeetingNotes } from "./meeting-notes";
import { RespondButtons } from "./respond";
import { KIND_STYLE } from "@/lib/calendar-style";
import { personName } from "@/components/people";
import { Avatar, cn } from "@/components/ui/primitives";
import { getPeople } from "@/lib/projects";
import { getEvent } from "@/lib/modules";
import { getSession } from "@/lib/session";
import { formatTime, localParts } from "@/lib/time";

export const metadata: Metadata = { title: "Event" };

const RESPONSE: Record<string, string> = { accepted: "Going", declined: "Not going", pending: "Invited" };

export default async function EventPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  const data = await getEvent(id);
  if (!data) notFound();
  const { event, notes, items } = data;
  const people = await getPeople();
  const me = event.attendees.find((a) => a.id === session.profile.id);
  const canEdit = session.preview || event.created_by === session.profile.id || !!me || session.access.isSuperAdmin;
  const canDelete = session.preview || event.created_by === session.profile.id || session.access.isSuperAdmin;
  const start = localParts(event.starts_at), end = localParts(event.ends_at);
  const dateText = new Date(event.starts_at).toLocaleDateString("en-GB", { timeZone: "Europe/Amsterdam", weekday: "long", day: "numeric", month: "long", year: "numeric" });

  return (
    <div className="grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_280px]">
      <div className="flex min-w-0 flex-col gap-8">
        <div className="flex flex-col gap-2">
          <Link href={`/calendar?view=week&date=${start.date}`} className="text-sm text-ink-2 hover:text-ink">← Calendar</Link>
          <div className="flex items-center gap-2">
            <span className={cn("rounded border-l-[3px] px-2 py-0.5 text-xs font-medium capitalize", KIND_STYLE[event.kind])}>{event.kind}</span>
            <span className="text-xs capitalize text-ink-2">{event.calendar} calendar</span>
          </div>
          <h1 className="text-[26px] font-semibold tracking-[-0.02em]">{event.title}</h1>
          <p className="text-ink-body">
            {dateText}{event.all_day ? (start.date !== end.date ? ` – ${new Date(event.ends_at).toLocaleDateString("en-GB", { timeZone: "Europe/Amsterdam", day: "numeric", month: "long" })}` : " · all day") : ` · ${formatTime(event.starts_at)}–${formatTime(event.ends_at)}`}
          </p>
          {(event.location || event.meeting_url) && (
            <p className="flex flex-wrap gap-3 text-sm">
              {event.location && <span className="text-ink-2">{event.location}</span>}
              {event.meeting_url && <a href={event.meeting_url} target="_blank" rel="noreferrer" className="font-medium text-brand">Join meeting ↗</a>}
            </p>
          )}
          {event.description && <p className="whitespace-pre-wrap text-ink-body">{event.description}</p>}
        </div>

        {event.kind === "meeting" && (
          <>
            <MeetingNotes eventId={event.id} agenda={notes.agenda} notes={notes.notes} canEdit={canEdit} />
            <ActionItems eventId={event.id} items={items} people={people} canEdit={canEdit} />
          </>
        )}
      </div>

      <aside className="flex flex-col gap-5 lg:border-l lg:border-line lg:pl-8">
        {me && <RespondButtons eventId={event.id} current={me.response} />}
        <div className="flex flex-col gap-2">
          <h2 className="text-xs font-medium text-ink-2">Attendees · {event.attendees.length}</h2>
          <ul className="flex flex-col gap-2">
            {event.attendees.map((a) => (
              <li key={a.id} className="flex items-center gap-2 text-sm">
                <Avatar name={personName(a)} src={a.avatar_url} size={22} />
                <span className="flex-1 truncate">{personName(a)}</span>
                <span className={cn("text-xs", a.response === "accepted" ? "text-positive" : a.response === "declined" ? "text-danger" : "text-ink-2")}>{RESPONSE[a.response]}</span>
              </li>
            ))}
            {event.attendees.length === 0 && <li className="text-sm text-ink-2">No attendees.</li>}
          </ul>
        </div>
        {canDelete && <RespondButtons eventId={event.id} current={null} deleteOnly />}
      </aside>
    </div>
  );
}
