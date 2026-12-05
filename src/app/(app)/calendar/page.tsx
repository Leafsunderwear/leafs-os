import Link from "next/link";
import type { Metadata } from "next";
import { buttonClass, cn } from "@/components/ui/primitives";
import { getMyOpenTasks } from "@/lib/data";
import { getEvents } from "@/lib/modules";
import { getSession } from "@/lib/session";
import { addDays, formatDay, formatTime, localDate, localParts, startOfMonth, startOfWeek, zonedToUtc } from "@/lib/time";
import type { CalendarEvent, TaskWithRefs } from "@/lib/types";
import { KIND_STYLE } from "@/lib/calendar-style";

export const metadata: Metadata = { title: "Calendar" };


const HOUR_FROM = 7, HOUR_TO = 21, PX = 48;

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ view?: string; date?: string }> }) {
  const sp = await searchParams;
  const view = sp.view === "month" ? "month" : "week";
  const today = localDate();
  const anchor = /^\d{4}-\d{2}-\d{2}$/.test(sp.date ?? "") ? sp.date! : today;

  const first = view === "week" ? startOfWeek(anchor) : startOfWeek(startOfMonth(anchor));
  const days = Array.from({ length: view === "week" ? 7 : 42 }, (_, i) => addDays(first, i));
  const session = await getSession();
  const [events, tasks] = await Promise.all([
    getEvents(zonedToUtc(days[0]).toISOString(), zonedToUtc(addDays(days.at(-1)!, 1)).toISOString()),
    getMyOpenTasks(session),
  ]);
  const deadlines = tasks.filter((t) => t.due_date && t.due_date >= days[0] && t.due_date <= days.at(-1)!);

  const prev = view === "week" ? addDays(anchor, -7) : addDays(startOfMonth(anchor), -1);
  const next = view === "week" ? addDays(anchor, 7) : addDays(startOfMonth(anchor), 32);
  const title = view === "week"
    ? `${formatDay(days[0], { day: "numeric", month: "short" })} – ${formatDay(days[6], { day: "numeric", month: "short", year: "numeric" })}`
    : formatDay(startOfMonth(anchor), { month: "long", year: "numeric" });
  const href = (date: string, v = view) => `/calendar?view=${v}&date=${date}`;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="text-[26px] font-semibold tracking-[-0.02em]">Calendar</h1>
          <span className="text-ink-2">{title}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex overflow-hidden rounded-md border border-line-strong">
            <Link href={href(prev)} className="px-2.5 py-1.5 text-sm hover:bg-bg-muted" aria-label="Previous">‹</Link>
            <Link href={href(today)} className="border-x border-line-strong px-3 py-1.5 text-sm hover:bg-bg-muted">Today</Link>
            <Link href={href(next)} className="px-2.5 py-1.5 text-sm hover:bg-bg-muted" aria-label="Next">›</Link>
          </div>
          <div className="flex overflow-hidden rounded-md border border-line-strong text-sm">
            {(["week", "month"] as const).map((v) => (
              <Link key={v} href={href(anchor, v)} aria-current={view === v ? "page" : undefined}
                className={cn("px-3 py-1.5 capitalize", view === v ? "bg-bg-muted font-medium" : "hover:bg-bg-subtle")}>{v}</Link>
            ))}
          </div>
          <Link href={`/calendar/new?date=${anchor === today ? today : anchor}`} className={buttonClass.primary}>+ New event</Link>
        </div>
      </div>

      <div className="flex flex-wrap gap-4 text-xs text-ink-2">
        {(["meeting", "event", "launch", "deadline", "leave"] as const).map((k) => (
          <span key={k} className="flex items-center gap-1.5"><span className={cn("h-2.5 w-2.5 rounded-sm border-l-[3px]", KIND_STYLE[k])} />{k[0].toUpperCase() + k.slice(1)}</span>
        ))}
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm border border-dashed border-ink-2" />Task due</span>
      </div>

      {view === "week" ? (
        <WeekGrid days={days} events={events} deadlines={deadlines} today={today} />
      ) : (
        <MonthGrid days={days} events={events} deadlines={deadlines} today={today} month={anchor.slice(0, 7)} />
      )}
    </div>
  );
}

function DeadlineChip({ t }: { t: TaskWithRefs }) {
  return (
    <Link href={`/tasks/${t.identifier}`} className="block truncate rounded border border-dashed border-ink-2/50 px-1.5 py-0.5 text-[11px] text-ink-body hover:border-brand">
      {t.identifier} · {t.title}
    </Link>
  );
}

function WeekGrid({ days, events, deadlines, today }: { days: string[]; events: CalendarEvent[]; deadlines: TaskWithRefs[]; today: string }) {
  const hours = Array.from({ length: HOUR_TO - HOUR_FROM }, (_, i) => HOUR_FROM + i);
  return (
    <div className="overflow-x-auto rounded-lg border border-line">
      <div className="min-w-[860px]">
        <div className="grid grid-cols-[56px_repeat(7,minmax(0,1fr))] border-b border-line bg-bg-subtle">
          <div />
          {days.map((d) => (
            <div key={d} className={cn("border-l border-line px-2 py-2 text-xs", d === today && "text-brand")}>
              <div className="font-semibold">{formatDay(d, { weekday: "short" })}</div>
              <div className={cn("text-[18px] font-semibold leading-tight", d === today ? "text-brand" : "text-ink")}>{formatDay(d, { day: "numeric" })}</div>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-[56px_repeat(7,minmax(0,1fr))] border-b border-line">
          <div className="px-2 py-1.5 text-[11px] text-ink-2">All day</div>
          {days.map((d) => (
            <div key={d} className="flex min-h-9 flex-col gap-1 border-l border-line p-1">
              {events.filter((e) => e.all_day && localParts(e.starts_at).date <= d && localParts(e.ends_at).date >= d).map((e) => (
                <Link key={e.id} href={`/calendar/${e.id}`} className={cn("truncate rounded border-l-[3px] px-1.5 py-0.5 text-[11px] font-medium", KIND_STYLE[e.kind])}>{e.title}</Link>
              ))}
              {deadlines.filter((t) => t.due_date === d).map((t) => <DeadlineChip key={t.id} t={t} />)}
            </div>
          ))}
        </div>
        <div className="relative grid grid-cols-[56px_repeat(7,minmax(0,1fr))]">
          <div>
            {hours.map((h) => (
              <div key={h} className="relative border-b border-line/60 pr-2 text-right text-[11px] text-ink-2" style={{ height: PX }}>
                <span className="relative -top-2">{String(h).padStart(2, "0")}:00</span>
              </div>
            ))}
          </div>
          {days.map((d) => {
            const dayEvents = events.filter((e) => !e.all_day && localParts(e.starts_at).date === d);
            return (
              <div key={d} className={cn("relative border-l border-line", d === today && "bg-brand-tint/30")}>
                {hours.map((h) => <div key={h} className="border-b border-line/60" style={{ height: PX }} />)}
                {dayEvents.map((e) => {
                  const s = localParts(e.starts_at).minutes, en = localParts(e.ends_at).minutes;
                  const top = Math.max(0, ((s - HOUR_FROM * 60) / 60) * PX);
                  const height = Math.max(22, ((Math.min(en, HOUR_TO * 60) - Math.max(s, HOUR_FROM * 60)) / 60) * PX - 2);
                  const short = height < 40;
                  return (
                    <Link key={e.id} href={`/calendar/${e.id}`} title={`${e.title} · ${formatTime(e.starts_at)}–${formatTime(e.ends_at)}`}
                      className={cn("absolute inset-x-1 overflow-hidden rounded border-l-[3px] px-1.5 text-[11px] leading-tight hover:shadow-sm", short ? "flex items-center gap-1.5 py-0" : "py-1", KIND_STYLE[e.kind])}
                      style={{ top, height }}>
                      <span className={cn("truncate font-semibold", !short && "block")}>{e.title}</span>
                      <span className={cn("text-ink-2", short ? "shrink-0" : "block")}>{formatTime(e.starts_at)}{short ? "" : `–${formatTime(e.ends_at)}`}</span>
                    </Link>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function MonthGrid({ days, events, deadlines, today, month }: { days: string[]; events: CalendarEvent[]; deadlines: TaskWithRefs[]; today: string; month: string }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-line">
      <div className="grid min-w-[760px] grid-cols-7">
        {days.slice(0, 7).map((d) => (
          <div key={d} className="border-b border-line bg-bg-subtle px-2 py-1.5 text-xs font-semibold text-ink-2">{formatDay(d, { weekday: "short" })}</div>
        ))}
        {days.map((d, i) => {
          const dayEvents = events.filter((e) => localParts(e.starts_at).date <= d && localParts(e.ends_at).date >= d);
          const dayTasks = deadlines.filter((t) => t.due_date === d);
          const items = dayEvents.length + dayTasks.length;
          return (
            <div key={d} className={cn("flex min-h-[112px] flex-col gap-1 border-b border-line p-1.5", i % 7 !== 0 && "border-l", !d.startsWith(month) && "bg-bg-subtle/60")}>
              <span className={cn("self-start rounded px-1 text-xs font-semibold", d === today ? "bg-brand text-on-brand" : d.startsWith(month) ? "text-ink" : "text-ink-2")}>
                {formatDay(d, { day: "numeric" })}
              </span>
              {dayEvents.slice(0, 3).map((e) => (
                <Link key={e.id} href={`/calendar/${e.id}`} className={cn("truncate rounded border-l-[3px] px-1.5 py-0.5 text-[11px]", KIND_STYLE[e.kind])}>
                  {!e.all_day && <span className="text-ink-2">{formatTime(e.starts_at)} </span>}{e.title}
                </Link>
              ))}
              {dayTasks.slice(0, Math.max(0, 3 - dayEvents.length)).map((t) => <DeadlineChip key={t.id} t={t} />)}
              {items > 3 && <Link href={`/calendar?view=week&date=${d}`} className="px-1 text-[11px] text-ink-2 hover:text-ink">+{items - 3} more</Link>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
