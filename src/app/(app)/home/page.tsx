import Link from "next/link";
import type { Metadata } from "next";
import { TaskList } from "@/components/task-list";
import { buttonClass, PhaseNote, relativeTime, SectionLabel } from "@/components/ui/primitives";
import { bucketTasks, getMyOpenTasks, getNotifications, getRecentActivity } from "@/lib/data";
import { getSession } from "@/lib/session";

export const metadata: Metadata = { title: "Home" };

function greeting(now = new Date()) {
  const h = Number(now.toLocaleString("en-GB", { hour: "numeric", hour12: false, timeZone: "Europe/Amsterdam" }));
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

function plural(n: number, word: string) {
  const words = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
  return `${words[n] ?? n} ${word}${n === 1 ? "" : "s"}`;
}

export default async function HomePage() {
  const session = await getSession();
  const [tasks, notifications, activity] = await Promise.all([getMyOpenTasks(session), getNotifications(5), getRecentActivity(6)]);
  const b = bucketTasks(tasks);
  const focus = [...b.overdue, ...b.today];
  const firstName = (session.profile.full_name ?? session.profile.email).split(" ")[0];
  const unread = notifications.filter((n) => !n.read_at);
  const canCommand = session.access.canAny(["commandcenter.read", "commandcenter.read_marketing"]);

  const summary = [
    `You have ${plural(b.today.length, "task")} due today`,
    b.overdue.length ? plural(b.overdue.length, "overdue task") : null,
    unread.length ? plural(unread.length, "unread notification") : null,
  ].filter(Boolean) as string[];

  return (
    <div className="flex flex-col gap-11">
      <section className="flex flex-col gap-3.5">
        <h1 className="text-[26px] font-semibold tracking-[-0.02em]">{greeting()}, {firstName}.</h1>
        <p className="max-w-2xl text-base leading-relaxed text-ink-2">
          {summary.length > 1 ? `${summary.slice(0, -1).join(", ")} and ${summary.at(-1)}.` : `${summary[0]}.`}
        </p>
        <div className="mt-1.5 flex flex-wrap gap-2">
          <Link href="/tasks?new=1" className={buttonClass.secondary}>+ New task</Link>
          <Link href="/inbox" className={buttonClass.secondary}>Open inbox</Link>
          <Link href="/profile" className={buttonClass.secondary}>Edit profile</Link>
        </div>
      </section>

      <section className="grid grid-cols-1 border-y border-line md:grid-cols-3">
        <div className="flex flex-col gap-3.5 py-6 md:pr-7">
          <SectionLabel>Today</SectionLabel>
          {focus.length ? (
            <TaskList tasks={focus.slice(0, 6)} overdueIds={b.overdue.map((t) => t.id)} compact />
          ) : (
            <p className="text-sm text-ink-2">Nothing due today. <Link href="/tasks" className="text-brand">See all tasks</Link></p>
          )}
          {focus.length > 6 && <Link href="/tasks" className="text-sm font-medium text-brand">All {focus.length} tasks →</Link>}
        </div>
        <div className="flex flex-col gap-3.5 border-line py-6 md:border-l md:px-7">
          <SectionLabel>Coming up this week</SectionLabel>
          <TaskList tasks={b.upcoming.slice(0, 5)} />
        </div>
        <div className="flex flex-col gap-3.5 border-line py-6 md:border-l md:pl-7">
          <SectionLabel>Inbox</SectionLabel>
          {notifications.length === 0 && <p className="text-sm text-ink-2">No notifications yet.</p>}
          <ul className="flex flex-col gap-3.5">
            {notifications.slice(0, 4).map((n) => (
              <li key={n.id} className="flex gap-2.5">
                <span aria-hidden="true" className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.read_at ? "bg-transparent" : "bg-brand"}`} />
                <span className="flex min-w-0 flex-col gap-0.5 leading-snug">
                  <span className="text-sm">{n.title}</span>
                  {n.body && <span className="line-clamp-2 text-xs text-ink-2">{n.body}</span>}
                  <span className="text-xs text-ink-2">{relativeTime(n.created_at)}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-12 md:grid-cols-2">
        <div className="flex flex-col gap-3.5">
          <h2 className="text-lg font-medium">Activity</h2>
          {activity.length === 0 && <p className="text-sm text-ink-2">No activity yet.</p>}
          {activity.map((a) => (
            <div key={a.id} className="flex gap-3 border-t border-line pt-3">
              <span aria-hidden="true" className="flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full bg-bg-muted text-[11px] font-semibold">{a.actor.charAt(0)}</span>
              <span className="flex flex-col gap-0.5 text-sm leading-snug">
                <span><span className="font-medium">{a.actor}</span> {a.text}</span>
                <span className="text-xs text-ink-2">{relativeTime(a.at)}</span>
              </span>
            </div>
          ))}
        </div>
        <div className="flex flex-col gap-3.5">
          <h2 className="text-lg font-medium">Company</h2>
          <PhaseNote phase={2}>Meetings and your schedule appear here once the calendar is connected to Google Calendar.</PhaseNote>
          {canCommand && (
            <PhaseNote phase={5}>Revenue, orders, MER and stock appear here once Shopify and Meta Ads are connected. No numbers are shown until they are real.</PhaseNote>
          )}
        </div>
      </section>
    </div>
  );
}
