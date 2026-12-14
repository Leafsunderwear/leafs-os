import Link from "next/link";
import { getOnboardings } from "@/lib/operations";
import type { Metadata } from "next";
import { GoalStatusBadge, ProgressBar, goalRange } from "@/components/goal-bits";
import { personName } from "@/components/people";
import { TaskList } from "@/components/task-list";
import { Avatar, buttonClass, cn, relativeTime, SectionLabel } from "@/components/ui/primitives";
import { KIND_STYLE } from "@/lib/calendar-style";
import { bucketTasks, getMyOpenTasks, getNotifications, getRecentActivity } from "@/lib/data";
import { getAnnouncements, getEvents, getGoals, getWorkload, goalProgress } from "@/lib/modules";
import { getDepartments, getProjects } from "@/lib/projects";
import { getHeadline } from "@/lib/command-center";
import { change, fmt } from "@/lib/format";
import { sourceVisibility } from "@/lib/visibility";
import { getCreatives } from "@/lib/studio";
import { getSession } from "@/lib/session";
import { addDays, formatDay, formatTime, localDate, zonedToUtc } from "@/lib/time";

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
  const { access, profile } = session;
  const today = localDate();
  const dayStart = zonedToUtc(today).toISOString();
  const dayEnd = zonedToUtc(addDays(today, 1)).toISOString();
  const weekEnd = zonedToUtc(addDays(today, 8)).toISOString();
  const seesCompany = access.canAnywhere("company.read");
  const seesWorkload = access.canAny(["projects.read_all", "goals.write"]);

  const seesCreative = access.canAny(["creative.approve"]);
  const myOnboarding = (await getOnboardings()).find((o) => o.person_id === session.profile.id && !o.completed_at);
  const [tasks, notifications, activity, events, goals, announcements, projects, workload, creatives] = await Promise.all([
    getMyOpenTasks(session), getNotifications(5), getRecentActivity(6),
    getEvents(dayStart, weekEnd),
    seesCompany ? getGoals() : Promise.resolve([]),
    seesCompany ? getAnnouncements(4) : Promise.resolve([]),
    getProjects(),
    seesWorkload ? getWorkload() : Promise.resolve([]),
    seesCreative ? getCreatives() : Promise.resolve([]),
  ]);
  const toReview = creatives.filter((c) => c.stage === "review" && c.latest_review === "pending");

  const b = bucketTasks(tasks);
  const focus = [...b.overdue, ...b.today];
  const firstName = (profile.full_name ?? profile.email).split(" ")[0];
  const unread = notifications.filter((n) => !n.read_at);
  const todayEvents = events.filter((e) => e.starts_at < dayEnd).sort((a, b) => Number(b.all_day) - Number(a.all_day) || a.starts_at.localeCompare(b.starts_at));
  const laterEvents = events.filter((e) => e.starts_at >= dayEnd).sort((a, b) => a.starts_at.localeCompare(b.starts_at)).slice(0, 4);
  const meetings = todayEvents.filter((e) => e.kind === "meeting");
  const topGoals = goals.filter((g) => !g.parent_id && (g.level === "company" || g.owner_id === profile.id)).slice(0, 4);
  const myProjects = projects.filter((p) => p.open > 0).slice(0, 5);
  const maxLoad = Math.max(1, ...workload.map((w) => w.open));
  const headline = await getHeadline(sourceVisibility(access, await getDepartments()));

  const summary = [
    `You have ${plural(b.today.length, "task")} due today`,
    meetings.length ? plural(meetings.length, "meeting") : null,
    b.overdue.length ? plural(b.overdue.length, "overdue task") : null,
    unread.length ? plural(unread.length, "unread notification") : null,
    toReview.length ? plural(toReview.length, "creative") + " waiting for your review" : null,
  ].filter(Boolean) as string[];

  return (
    <div className="flex flex-col gap-11">
      <section className="flex flex-col gap-3.5">
        <p className="text-sm text-ink-2">{formatDay(today, { weekday: "long", day: "numeric", month: "long" })}</p>
        <h1 className="text-[26px] font-semibold tracking-[-0.02em]">{greeting()}, {firstName}.</h1>
        <p className="max-w-2xl text-base leading-relaxed text-ink-2">
          {summary.length > 1 ? `${summary.slice(0, -1).join(", ")} and ${summary.at(-1)}.` : `${summary[0]}.`}
        </p>
        {myOnboarding && (
          <Link href={`/operations/onboardings/${myOnboarding.id}`} className="flex max-w-xl items-center gap-4 rounded-lg border border-brand/40 bg-brand-tint/50 px-4 py-3 hover:border-brand">
            <span className="flex flex-1 flex-col"><span className="text-sm font-medium">Your onboarding · {myOnboarding.template_title}</span>
              <span className="text-xs text-ink-2">{myOnboarding.done} of {myOnboarding.total} steps done. Continue →</span></span>
            <span className="h-1.5 w-28 overflow-hidden rounded-full bg-bg-muted"><span className="block h-full bg-brand" style={{ width: `${myOnboarding.total ? (myOnboarding.done / myOnboarding.total) * 100 : 0}%` }} /></span>
          </Link>
        )}
        <div className="mt-1.5 flex flex-wrap gap-2">
          <Link href="/tasks?new=1" className={buttonClass.secondary}>+ New task</Link>
          <Link href="/calendar/new" className={buttonClass.secondary}>+ New event</Link>
          <Link href="/inbox" className={buttonClass.secondary}>Open inbox</Link>
          {toReview.length > 0 && <Link href="/creative" className={buttonClass.secondary}>Review creatives ({toReview.length})</Link>}
        </div>
      </section>

      {/* Day band: schedule, my tasks, inbox */}
      <section className="grid grid-cols-1 border-y border-line md:grid-cols-3">
        <div className="flex flex-col gap-3.5 py-6 md:pr-7">
          <div className="flex items-baseline justify-between"><SectionLabel>Schedule</SectionLabel><Link href="/calendar" className="text-xs text-ink-2 hover:text-ink">Calendar →</Link></div>
          {todayEvents.length === 0 && <p className="text-sm text-ink-2">Nothing scheduled today.</p>}
          <ul className="flex flex-col gap-2">
            {todayEvents.map((e) => (
              <li key={e.id}>
                <Link href={`/calendar/${e.id}`} className={cn("flex flex-col rounded-md border-l-[3px] px-2.5 py-1.5 hover:brightness-[0.98]", KIND_STYLE[e.kind])}>
                  <span className="text-sm font-medium leading-snug">{e.title}</span>
                  <span className="text-xs text-ink-2">{e.all_day ? "All day" : `${formatTime(e.starts_at)} – ${formatTime(e.ends_at)}`}{e.location ? ` · ${e.location}` : ""}</span>
                </Link>
              </li>
            ))}
          </ul>
          {laterEvents.length > 0 && (
            <div className="flex flex-col gap-1.5 pt-1">
              <span className="text-xs font-medium text-ink-2">Later this week</span>
              {laterEvents.map((e) => (
                <Link key={e.id} href={`/calendar/${e.id}`} className="flex gap-2 text-sm hover:text-brand">
                  <span className="w-[74px] shrink-0 text-xs leading-5 text-ink-2">{formatDay(localDate(e.starts_at))}</span>
                  <span className="truncate">{e.title}</span>
                </Link>
              ))}
            </div>
          )}
        </div>
        <div className="flex flex-col gap-3.5 border-line py-6 md:border-l md:px-7">
          <div className="flex items-baseline justify-between"><SectionLabel>My tasks</SectionLabel><Link href="/tasks" className="text-xs text-ink-2 hover:text-ink">All →</Link></div>
          {focus.length ? (
            <TaskList tasks={focus.slice(0, 5)} overdueIds={b.overdue.map((t) => t.id)} compact />
          ) : (
            <p className="text-sm text-ink-2">Nothing due today.</p>
          )}
          {b.upcoming.length > 0 && (
            <>
              <span className="pt-1 text-xs font-medium text-ink-2">Coming up</span>
              <TaskList tasks={b.upcoming.slice(0, 3)} compact />
            </>
          )}
        </div>
        <div className="flex flex-col gap-3.5 border-line py-6 md:border-l md:pl-7">
          <div className="flex items-baseline justify-between"><SectionLabel>Inbox</SectionLabel><Link href="/inbox" className="text-xs text-ink-2 hover:text-ink">Open →</Link></div>
          {notifications.length === 0 && <p className="text-sm text-ink-2">No notifications yet.</p>}
          <ul className="flex flex-col gap-3.5">
            {notifications.slice(0, 4).map((n) => (
              <li key={n.id}>
                <Link href={n.entity_type ? `/open?n=${n.id}` : "/inbox"} prefetch={false} className="group flex gap-2.5">
                  <span aria-hidden="true" className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.read_at ? "bg-transparent" : "bg-brand"}`} />
                  <span className="flex min-w-0 flex-col gap-0.5 leading-snug">
                    <span className="text-sm group-hover:text-brand">{n.title}</span>
                    {n.body && <span className="line-clamp-2 text-xs text-ink-2">{n.body}</span>}
                    <span className="text-xs text-ink-2">{relativeTime(n.created_at)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {headline && headline.length > 0 && (
        <section className="flex flex-col gap-3.5">
          <div className="flex items-baseline justify-between"><h2 className="text-lg font-medium">Business · last 7 days</h2><Link href="/command-center?range=7" className="text-sm text-ink-2 hover:text-ink">Command Center →</Link></div>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {headline.map((k) => {
              const c = change(k.value, k.previous, k.format);
              return (
                <Link key={k.key} href={`/command-center?range=7&metric=${k.key}`} className="flex flex-col gap-1 rounded-lg border border-line p-4 hover:border-line-strong">
                  <span className="text-xs text-ink-2">{k.label}</span>
                  <span className="text-xl font-semibold tabular-nums">{fmt(k.value, k.format)}</span>
                  {c && <span className={cn("text-xs", c.flat ? "text-ink-2" : c.up === k.goodWhenUp ? "text-positive" : "text-danger")}>{c.text} vs previous 7 days</span>}
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* Company: goals and announcements */}
      {seesCompany && (
        <section className="grid grid-cols-1 gap-12 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <div className="flex flex-col gap-3.5">
            <div className="flex items-baseline justify-between"><h2 className="text-lg font-medium">Goals</h2><Link href="/goals" className="text-sm text-ink-2 hover:text-ink">All goals →</Link></div>
            {topGoals.length === 0 && (
              <p className="text-sm text-ink-2">No goals yet. <Link href="/goals?new=1" className="text-brand">Set the first company goal</Link></p>
            )}
            <ul className="flex flex-col">
              {topGoals.map((g) => {
                const pct = goalProgress(g);
                return (
                  <li key={g.id} className="flex flex-col gap-2 border-t border-line py-3">
                    <div className="flex items-start justify-between gap-3">
                      <Link href={`/goals/${g.id}`} className="min-w-0 font-medium leading-snug hover:text-brand">{g.title}</Link>
                      <GoalStatusBadge status={g.status} />
                    </div>
                    <ProgressBar pct={pct} status={g.status} />
                    <span className="text-xs text-ink-2">{goalRange(g)} · {pct}%{g.owner ? ` · ${personName(g.owner)}` : ""}{g.period ? ` · ${g.period}` : ""}</span>
                  </li>
                );
              })}
            </ul>
          </div>
          <div className="flex flex-col gap-3.5">
            <div className="flex items-baseline justify-between"><h2 className="text-lg font-medium">Announcements</h2><Link href="/announcements" className="text-sm text-ink-2 hover:text-ink">All →</Link></div>
            {announcements.length === 0 && <p className="text-sm text-ink-2">No announcements yet.</p>}
            {announcements.slice(0, 3).map((a) => (
              <Link key={a.id} href="/announcements" className="flex flex-col gap-1 border-t border-line pt-3 hover:text-ink">
                <span className="flex items-center gap-2 text-xs text-ink-2">
                  {a.pinned && <span className="rounded bg-brand-tint px-1.5 py-0.5 font-medium text-brand">Pinned</span>}
                  {a.author ? personName(a.author) : "LEAFS"} · {relativeTime(a.published_at)}
                </span>
                <span className="font-medium leading-snug">{a.title}</span>
                <span className="line-clamp-2 text-sm text-ink-2">{a.body}</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Work: projects, workload, activity */}
      <section className={cn("grid grid-cols-1 gap-12", seesWorkload ? "lg:grid-cols-3" : "md:grid-cols-2")}>
        <div className="flex flex-col gap-3.5">
          <div className="flex items-baseline justify-between"><h2 className="text-lg font-medium">Projects</h2><Link href="/projects" className="text-sm text-ink-2 hover:text-ink">All →</Link></div>
          {myProjects.length === 0 && <p className="text-sm text-ink-2">No active projects.</p>}
          {myProjects.map((p) => {
            const total = p.open + p.done;
            return (
              <Link key={p.id} href={`/projects/${p.key}`} className="flex flex-col gap-1.5 border-t border-line pt-3 group">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="truncate font-medium group-hover:text-brand">{p.name}</span>
                  <span className="shrink-0 font-mono text-[11px] text-ink-2">{p.key}</span>
                </span>
                <span className="h-1 overflow-hidden rounded-full bg-bg-muted"><span className="block h-full rounded-full bg-brand" style={{ width: `${total ? Math.round((p.done / total) * 100) : 0}%` }} /></span>
                <span className="text-xs text-ink-2">{p.open} open · {p.done} done{p.department ? ` · ${p.department}` : ""}</span>
              </Link>
            );
          })}
        </div>

        {seesWorkload && (
          <div className="flex flex-col gap-3.5">
            <h2 className="text-lg font-medium">Workload</h2>
            {workload.length === 0 && <p className="text-sm text-ink-2">No assigned open tasks.</p>}
            {workload.slice(0, 7).map((w) => (
              <div key={w.person.id} className="flex items-center gap-3 border-t border-line pt-3">
                <Avatar name={personName(w.person)} src={w.person.avatar_url} size={24} />
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="flex justify-between gap-2 text-sm">
                    <span className="truncate">{personName(w.person)}</span>
                    <span className="shrink-0 text-xs text-ink-2">{w.open} open{w.overdue ? <span className="text-danger"> · {w.overdue} overdue</span> : null}</span>
                  </span>
                  <span className="h-1 overflow-hidden rounded-full bg-bg-muted"><span className={cn("block h-full rounded-full", w.overdue ? "bg-danger/70" : "bg-ink-2/50")} style={{ width: `${(w.open / maxLoad) * 100}%` }} /></span>
                </div>
              </div>
            ))}
          </div>
        )}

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
      </section>

    </div>
  );
}
