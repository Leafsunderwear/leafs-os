import Link from "next/link";
import { Activity, BarChart3, BookOpen, CalendarDays, CheckSquare, Clock3, Film, FolderKanban, Inbox, Package, Target, Users } from "lucide-react";
import { getOnboardings } from "@/lib/operations";
import type { Metadata } from "next";
import { GoalStatusBadge, ProgressBar, goalRange } from "@/components/goal-bits";
import { personName } from "@/components/people";
import { TaskList } from "@/components/task-list";
import { Avatar, buttonClass, cn, formatDue, relativeTime } from "@/components/ui/primitives";
import { nextStep } from "@/lib/creative-meta";
import { hubDepartments, hubDocs } from "@/lib/departments";
import type { Creative } from "@/lib/types";
import { KIND_STYLE } from "@/lib/calendar-style";
import { bucketTasks, getMyOpenTasks, getNotifications, getRecentActivity } from "@/lib/data";
import { getEvents, getGoals, getWorkload, goalProgress } from "@/lib/modules";
import { getDepartments, getProjects } from "@/lib/projects";
import { getHeadline } from "@/lib/command-center";
import { change, fmt } from "@/lib/format";
import { sourceVisibility } from "@/lib/visibility";
import { getCreatives } from "@/lib/studio";
import { getSession } from "@/lib/session";
import { isFocusedRole } from "@/lib/nav";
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
  // Role homes: a video editor works on their own creatives; Customer Success on tickets, SOPs and stock.
  const roleFocus = isFocusedRole(access);
  const isEditor = roleFocus === "editor";
  const isCs = roleFocus === "cs";
  // Everything in parallel: one round trip instead of four in a row.
  const [tasks, notifications, activity, events, goals, projects, workload, creatives, onboardings, departments] = await Promise.all([
    getMyOpenTasks(session), getNotifications(isEditor || isCs ? 6 : 5), getRecentActivity(6),
    getEvents(dayStart, weekEnd),
    seesCompany ? getGoals() : Promise.resolve([]),
    getProjects(),
    seesWorkload ? getWorkload() : Promise.resolve([]),
    seesCreative || isEditor ? getCreatives() : Promise.resolve([]),
    getOnboardings(),
    getDepartments(),
  ]);
  const myOnboarding = onboardings.find((o) => o.person_id === session.profile.id && !o.completed_at);
  const csDocs = isCs ? (await hubDocs("customer-success", hubDepartments("customer-success", departments).map((d) => d.id))).docs : [];
  const toReview = seesCreative ? creatives.filter((c) => c.stage === "review" && c.latest_review === "pending") : [];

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
  const headline = isEditor || isCs ? [] : await getHeadline(sourceVisibility(access, departments));
  const mine = isEditor ? creatives.filter((c) => !["archived"].includes(c.stage)) : [];
  const myWork = mine.filter((c) => ["idea", "brief", "production"].includes(c.stage) || c.latest_review === "changes_requested").sort((a, c) => (a.due_date ?? "9999").localeCompare(c.due_date ?? "9999"));
  const waiting = mine.filter((c) => c.stage === "review" && c.latest_review !== "changes_requested");
  const done = mine.filter((c) => ["approved", "live"].includes(c.stage)).slice(0, 4);

  const summary = [
    `You have ${plural(b.today.length, "task")} due today`,
    meetings.length ? plural(meetings.length, "meeting") : null,
    b.overdue.length ? plural(b.overdue.length, "overdue task") : null,
    unread.length ? plural(unread.length, "unread notification") : null,
    toReview.length ? plural(toReview.length, "creative") + " waiting for your review" : null,
    myWork.length ? plural(myWork.length, "creative") + " to work on" : null,
  ].filter(Boolean) as string[];

  return (
    <div className="flex flex-col gap-10">
      <section className="flex flex-col gap-3.5">
        <p className="text-sm text-ink-2">{formatDay(today, { weekday: "long", day: "numeric", month: "long" })}</p>
        <h1 className="text-[28px] font-semibold tracking-[-0.02em]">{greeting()}, {firstName}.</h1>
        <p className="max-w-2xl text-base leading-relaxed text-ink-2">
          {summary.length > 1 ? `${summary.slice(0, -1).join(", ")} and ${summary.at(-1)}.` : `${summary[0]}.`}
        </p>
        {myOnboarding && (
          <Link href={`/operations/onboardings/${myOnboarding.id}`} className="flex max-w-xl items-center gap-4 rounded-xl border border-brand/40 bg-brand-tint/50 px-4 py-3 hover:border-brand">
            <span className="flex flex-1 flex-col"><span className="text-sm font-medium">Your onboarding · {myOnboarding.template_title}</span>
              <span className="text-xs text-ink-2">{myOnboarding.done} of {myOnboarding.total} steps done. Continue →</span></span>
            <span className="h-1.5 w-28 overflow-hidden rounded-full bg-bg-muted"><span className="block h-full bg-brand" style={{ width: `${myOnboarding.total ? (myOnboarding.done / myOnboarding.total) * 100 : 0}%` }} /></span>
          </Link>
        )}
        <div className="mt-1 flex flex-wrap gap-2">
          <Link href="/tasks?new=1" className={buttonClass.secondary}>+ New task</Link>
          <Link href="/calendar/new" className={buttonClass.secondary}>+ New event</Link>
          {toReview.length > 0 && <Link href="/creative" className={buttonClass.secondary}>Review creatives ({toReview.length})</Link>}
        </div>
      </section>

      <Band title="Today" note="Your day: meetings, what is due and what needs your attention.">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <Panel icon={<CalendarDays size={16} />} title="Schedule" href="/calendar" link="Calendar">
            {todayEvents.length === 0 && <Empty>Nothing scheduled today.</Empty>}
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
              <div className="flex flex-col gap-1.5 border-t border-line pt-3">
                <span className="text-xs font-medium text-ink-2">Later this week</span>
                {laterEvents.map((e) => (
                  <Link key={e.id} href={`/calendar/${e.id}`} className="flex gap-2 text-sm hover:text-brand">
                    <span className="w-[74px] shrink-0 text-xs leading-5 text-ink-2">{formatDay(localDate(e.starts_at))}</span>
                    <span className="truncate">{e.title}</span>
                  </Link>
                ))}
              </div>
            )}
          </Panel>
          <Panel icon={<CheckSquare size={16} />} title="My tasks" href="/tasks" link="All tasks" badge={b.overdue.length ? `${b.overdue.length} overdue` : undefined}>
            {focus.length ? <TaskList tasks={focus.slice(0, 5)} overdueIds={b.overdue.map((t) => t.id)} compact /> : <Empty>Nothing due today.</Empty>}
            {b.upcoming.length > 0 && (
              <div className="flex flex-col gap-1.5 border-t border-line pt-3">
                <span className="text-xs font-medium text-ink-2">Coming up</span>
                <TaskList tasks={b.upcoming.slice(0, 3)} compact />
              </div>
            )}
          </Panel>
          <Panel icon={<Inbox size={16} />} title="Notifications" href="/inbox" link="Open" badge={unread.length ? `${unread.length} new` : undefined}>
            {notifications.length === 0 && <Empty>No notifications yet.</Empty>}
            <ul className="flex flex-col gap-3">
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
          </Panel>
        </div>
      </Band>

      {isEditor && (
        <Band title="My creatives" note="What you are making, what is waiting for review and what was approved." href="/creative" link="All my creatives">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <Panel icon={<Film size={16} />} title="To work on" badge={myWork.length ? String(myWork.length) : undefined}>
              {myWork.length === 0 && <Empty>Nothing waiting for you.</Empty>}
              <CreativeRows items={myWork} today={today} />
            </Panel>
            <Panel icon={<Clock3 size={16} />} title="Waiting for review">
              {waiting.length === 0 && <Empty>Nothing in review.</Empty>}
              <CreativeRows items={waiting} today={today} />
            </Panel>
            <Panel icon={<CheckSquare size={16} />} title="Approved & live">
              {done.length === 0 && <Empty>Nothing approved yet.</Empty>}
              <CreativeRows items={done} today={today} />
            </Panel>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/operations/creative" className={buttonClass.secondary}>Editor handbook (Wiki)</Link>
            <Link href="/assets" className={buttonClass.secondary}>Logos & product photos</Link>
            <Link href="/studio" className={buttonClass.secondary}>AI Studio</Link>
          </div>
        </Band>
      )}

      {isCs && (
        <Band title="Customer Success" note="Your SOPs and the knowledge you answer customers with." href="/operations/customer-success" link="Open the hub">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Panel icon={<BookOpen size={16} />} title="SOPs & knowledge" href="/operations/customer-success" link="All">
              {csDocs.length === 0 && <Empty>No documents yet.</Empty>}
              <ul className="flex flex-col gap-1.5">
                {csDocs.slice(0, 8).map((d) => (
                  <li key={d.key}><Link href={`/operations/customer-success?doc=${encodeURIComponent(d.key)}`} className="text-sm hover:text-brand">{d.title}</Link></li>
                ))}
              </ul>
            </Panel>
            <Panel icon={<Package size={16} />} title="Quick links">
              <ul className="flex flex-col gap-1.5 text-sm">
                <li><Link href="/operations/customer-success" className="hover:text-brand">Customer Success hub</Link></li>
                <li><Link href="/tasks" className="hover:text-brand">My tasks</Link></li>
                <li><Link href="/calendar" className="hover:text-brand">Calendar</Link></li>
              </ul>
            </Panel>
          </div>
        </Band>
      )}

      {headline && headline.length > 0 && (
        <Band title="Business" note="Last 7 days compared with the 7 days before." href="/command-center?range=7" link="Open Data">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {headline.map((k) => {
              const c = change(k.value, k.previous, k.format);
              return (
                <Link key={k.key} href={`/command-center?range=7&metric=${k.key}`} className="flex flex-col gap-1 rounded-xl border border-line p-4 transition hover:border-line-strong hover:shadow-sm">
                  <span className="flex items-center gap-1.5 text-xs text-ink-2"><BarChart3 size={13} />{k.label}</span>
                  <span className="text-[22px] font-semibold tabular-nums">{fmt(k.value, k.format)}</span>
                  {c && <span className={cn("text-xs", c.flat ? "text-ink-2" : c.up === k.goodWhenUp ? "text-positive" : "text-danger")}>{c.text}</span>}
                </Link>
              );
            })}
          </div>
        </Band>
      )}

      {!isEditor && !isCs && <Band title="Company & work" note="Where the company is heading and what the team is working on.">
        <div className={cn("grid grid-cols-1 gap-4", seesCompany ? "lg:grid-cols-2" : "")}>
          {seesCompany && (
            <Panel icon={<Target size={16} />} title="Goals" href="/goals" link="All goals">
              {topGoals.length === 0 && <Empty>No goals yet. <Link href="/goals?new=1" className="text-brand">Set the first company goal</Link></Empty>}
              <ul className="flex flex-col gap-4">
                {topGoals.map((g) => {
                  const pct = goalProgress(g);
                  return (
                    <li key={g.id} className="flex flex-col gap-1.5">
                      <div className="flex items-start justify-between gap-3">
                        <Link href={`/goals/${g.id}`} className="min-w-0 text-sm font-medium leading-snug hover:text-brand">{g.title}</Link>
                        <GoalStatusBadge status={g.status} />
                      </div>
                      <ProgressBar pct={pct} status={g.status} />
                      <span className="text-xs text-ink-2">{goalRange(g)} · {pct}%{g.owner ? ` · ${personName(g.owner)}` : ""}</span>
                    </li>
                  );
                })}
              </ul>
            </Panel>
          )}
          <Panel icon={<FolderKanban size={16} />} title="Active projects" href="/projects" link="All projects">
            {myProjects.length === 0 && <Empty>No active projects.</Empty>}
            <ul className="flex flex-col gap-3.5">
              {myProjects.map((p) => {
                const total = p.open + p.done;
                return (
                  <li key={p.id}>
                    <Link href={`/projects/${p.key}`} className="group flex flex-col gap-1.5">
                      <span className="flex items-center justify-between gap-2 text-sm">
                        <span className="flex min-w-0 items-center gap-2"><span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: p.color ?? "#005c28" }} /><span className="truncate font-medium group-hover:text-brand">{p.name}</span></span>
                        <span className="shrink-0 text-xs text-ink-2">{p.open} open</span>
                      </span>
                      <span className="h-1 overflow-hidden rounded-full bg-bg-muted"><span className="block h-full rounded-full" style={{ width: `${total ? Math.round((p.done / total) * 100) : 0}%`, background: p.color ?? "#005c28" }} /></span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </Panel>
        </div>
        <div className={cn("grid grid-cols-1 gap-4", seesWorkload ? "lg:grid-cols-2" : "")}>
          {seesWorkload && (
            <Panel icon={<Users size={16} />} title="Workload" note="Open tasks per person">
              {workload.length === 0 && <Empty>No assigned open tasks.</Empty>}
              {workload.slice(0, 7).map((w) => (
                <div key={w.person.id} className="flex items-center gap-3">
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
            </Panel>
          )}
          <Panel icon={<Activity size={16} />} title="Recent activity">
            {activity.length === 0 && <Empty>No activity yet.</Empty>}
            {activity.map((a) => (
              <div key={a.id} className="flex gap-3">
                <span aria-hidden="true" className="flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full bg-bg-muted text-[11px] font-semibold">{a.actor.charAt(0)}</span>
                <span className="flex flex-col gap-0.5 text-sm leading-snug">
                  <span><span className="font-medium">{a.actor}</span> {a.text}</span>
                  <span className="text-xs text-ink-2">{relativeTime(a.at)}</span>
                </span>
              </div>
            ))}
          </Panel>
        </div>
      </Band>}
    </div>
  );
}

function CreativeRows({ items, today }: { items: Creative[]; today: string }) {
  return (
    <ul className="flex flex-col gap-2.5">
      {items.slice(0, 6).map((c) => {
        const late = c.due_date && c.due_date < today && !["approved", "live"].includes(c.stage);
        return (
          <li key={c.id}>
            <Link href={`/creative/${c.number}`} className="group flex flex-col gap-0.5">
              <span className="flex items-center justify-between gap-2 text-sm">
                <span className="truncate font-mono font-medium group-hover:text-brand">{c.title}</span>
                {c.due_date && <span className={cn("shrink-0 text-xs", late ? "font-medium text-danger" : "text-ink-2")}>{formatDue(c.due_date)}</span>}
              </span>
              <span className={cn("text-xs", c.latest_review === "changes_requested" ? "text-warn-ink" : "text-ink-2")}>{nextStep(c).text}{c.product ? ` · ${c.product}` : ""}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** A labelled band of the page (Today, Business, Company & work), so it is clear what is what. */
function Band({ title, note, href, link, children }: { title: string; note?: string; href?: string; link?: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-2 border-b border-line pb-2.5">
        <div className="flex flex-col gap-0.5">
          <h2 className="text-[13px] font-semibold uppercase tracking-[0.09em] text-ink-2">{title}</h2>
          {note && <p className="text-sm text-ink-2">{note}</p>}
        </div>
        {href && <Link href={href} className="text-sm text-ink-2 hover:text-ink">{link} →</Link>}
      </div>
      {children}
    </section>
  );
}

function Panel({ icon, title, note, href, link, badge, children }: { icon: React.ReactNode; title: string; note?: string; href?: string; link?: string; badge?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3.5 rounded-2xl border border-line p-5">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-bg-muted text-ink-body">{icon}</span>
          <span className="flex flex-col"><span className="text-[15px] font-semibold">{title}</span>{note && <span className="text-xs text-ink-2">{note}</span>}</span>
          {badge && <span className="rounded-full bg-brand-tint px-2 py-0.5 text-[11px] font-medium text-brand">{badge}</span>}
        </span>
        {href && <Link href={href} className="text-xs text-ink-2 hover:text-ink">{link} →</Link>}
      </div>
      {children}
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="text-sm text-ink-2">{children}</p>;
}
