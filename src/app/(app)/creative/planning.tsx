"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { CalendarX2, ChevronLeft, ChevronRight, GripVertical, Inbox } from "lucide-react";
import { updateCreativeField } from "./actions";
import { personName } from "@/components/people";
import { Avatar, cn } from "@/components/ui/primitives";
import { CHANNEL_LABEL, FORMAT_LABEL, STAGES, STAGE_DOT, creativeId } from "@/lib/creative-meta";
import { addDays } from "@/lib/time";
import type { Creative } from "@/lib/types";

const startOfWeek = (d: string) => {
  const wd = (new Date(`${d}T12:00:00Z`).getUTCDay() + 6) % 7; // Monday = 0
  return addDays(d, -wd);
};
const fmtDay = (d: string, opts: Intl.DateTimeFormatOptions) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { ...opts, timeZone: "UTC" });
const UNSCHEDULED = "none";

/**
 * Planning: four weeks of creatives by due date. Drag a card to another day to reschedule it,
 * or onto "No date yet" to unschedule it. The change is saved straight away and undone if saving fails.
 */
export function Planning({ creatives, week, nav, campaigns, canWrite }: {
  creatives: Creative[];
  week: string;
  nav: { prev: string; next: string; today: string };
  campaigns: Record<string, { name: string; color: string }>;
  canWrite: boolean;
}) {
  const today = new Date().toISOString().slice(0, 10);
  const start = startOfWeek(week);
  const weeks = Array.from({ length: 4 }, (_, i) => addDays(start, i * 7));
  const [dates, setDates] = useState<Record<string, string | null>>({});
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [, startTransition] = useTransition();

  const items = useMemo(() => creatives.map((c) => (c.id in dates ? { ...c, due_date: dates[c.id] } : c)), [creatives, dates]);
  const open = items.filter((c) => !["live", "archived"].includes(c.stage));
  const overdue = open.filter((c) => c.due_date && c.due_date < today && c.stage !== "approved");
  const unscheduled = open.filter((c) => !c.due_date);
  const byDay = new Map<string, Creative[]>();
  for (const c of items) if (c.due_date) byDay.set(c.due_date, [...(byDay.get(c.due_date) ?? []), c]);
  const inView = items.filter((c) => c.due_date && c.due_date >= weeks[0] && c.due_date <= addDays(weeks[3], 6));

  function move(id: string, to: string) {
    const c = items.find((x) => x.id === id);
    if (!c) return;
    const next = to === UNSCHEDULED ? null : to;
    if (c.due_date === next) return;
    const before = c.due_date;
    setDates((d) => ({ ...d, [id]: next }));
    setError("");
    startTransition(async () => {
      const res = await updateCreativeField(id, c.number, { field: "due_date", value: next });
      if (!res.ok) {
        setDates((d) => ({ ...d, [id]: before }));
        setError(`${c.title}: ${res.message || "could not be moved"}`);
      }
    });
  }

  const dropProps = (target: string) => canWrite ? {
    onDragOver: (e: React.DragEvent) => { if (dragging) { e.preventDefault(); e.dataTransfer.dropEffect = "move"; if (over !== target) setOver(target); } },
    onDragLeave: (e: React.DragEvent) => { if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node)) setOver((o) => (o === target ? null : o)); },
    onDrop: (e: React.DragEvent) => { e.preventDefault(); const id = e.dataTransfer.getData("text/plain") || dragging; setOver(null); setDragging(null); if (id) move(id, target); },
  } : {};

  const card = (c: Creative, compact = false) => {
    const camp = c.campaign_id ? campaigns[c.campaign_id] : undefined;
    const stage = STAGES.find((s) => s.id === c.stage);
    return (
      <Link key={c.id} href={`/creative/${c.number}`} draggable={canWrite}
        onDragStart={(e) => { e.dataTransfer.setData("text/plain", c.id); e.dataTransfer.effectAllowed = "move"; setDragging(c.id); }}
        onDragEnd={() => { setDragging(null); setOver(null); }}
        title={`${c.title} · ${creativeId(c.number)}${c.product ? ` · ${c.product}` : ""} · ${stage?.label} · ${CHANNEL_LABEL[c.channel]}${camp ? ` · ${camp.name}` : ""}${canWrite ? " · drag to reschedule" : ""}`}
        className={cn(
          "group relative flex flex-col gap-1 overflow-hidden rounded-md border border-line bg-bg py-1.5 pl-2.5 pr-2 text-xs shadow-[0_1px_0_rgba(0,0,0,0.03)] transition hover:border-line-strong hover:shadow-sm",
          canWrite && "cursor-grab active:cursor-grabbing",
          dragging === c.id && "opacity-40",
        )}>
        <span aria-hidden="true" className="absolute inset-y-0 left-0 w-[3px]" style={{ background: camp?.color ?? "transparent" }} />
        <span className="flex items-start gap-1.5">
          <span className={cn("mt-1 h-1.5 w-1.5 shrink-0 rounded-full", STAGE_DOT[c.stage])} />
          <span className={cn("font-mono font-medium leading-snug", compact ? "line-clamp-1" : "line-clamp-2")}>{c.title}</span>
          {canWrite && <GripVertical size={12} className="ml-auto mt-0.5 shrink-0 text-ink-2/60 opacity-0 group-hover:opacity-100" aria-hidden="true" />}
        </span>
        <span className="flex items-center justify-between gap-1 text-[11px] text-ink-2">
          <span className="truncate">{stage?.label} · {FORMAT_LABEL[c.format]}</span>
          {c.assignee && <Avatar name={personName(c.assignee)} src={c.assignee.avatar_url} size={16} />}
        </span>
      </Link>
    );
  };

  const stageCounts = STAGES.filter((s) => s.id !== "archived").map((s) => ({ ...s, n: inView.filter((c) => c.stage === s.id).length })).filter((s) => s.n > 0);

  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-lg border border-line px-4 py-3">
          <div className="text-xs text-ink-2">Planned in these 4 weeks</div>
          <div className="mt-1 text-2xl font-semibold tabular-nums">{inView.length}</div>
          {stageCounts.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-ink-2">
              {stageCounts.map((s) => <span key={s.id} className="flex items-center gap-1"><span className={cn("h-1.5 w-1.5 rounded-full", STAGE_DOT[s.id])} />{s.label} {s.n}</span>)}
            </div>
          )}
        </div>
        <div className={cn("rounded-lg border px-4 py-3", overdue.length ? "border-danger/40 bg-danger/5" : "border-line")}>
          <div className="text-xs text-ink-2">Overdue</div>
          <div className={cn("mt-1 text-2xl font-semibold tabular-nums", overdue.length > 0 && "text-danger")}>{overdue.length}</div>
          <div className="mt-2 text-[11px] text-ink-2">Past the due date and not approved yet</div>
        </div>
        <div className="rounded-lg border border-line px-4 py-3">
          <div className="text-xs text-ink-2">No date yet</div>
          <div className="mt-1 text-2xl font-semibold tabular-nums">{unscheduled.length}</div>
          <div className="mt-2 text-[11px] text-ink-2">{canWrite ? "Drag them onto a day to plan them" : "Not planned yet"}</div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_240px]">
        <div className="flex min-w-0 flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[15px] font-semibold">{fmtDay(weeks[0], { day: "numeric", month: "long" })} – {fmtDay(addDays(weeks[3], 6), { day: "numeric", month: "long", year: "numeric" })}</h2>
            <div className="flex items-center gap-1">
              <Link href={nav.prev} className="rounded p-1.5 text-ink-2 hover:bg-bg-muted" aria-label="Previous four weeks"><ChevronLeft size={16} /></Link>
              <Link href={nav.today} className="rounded border border-line px-2.5 py-1 text-sm text-ink-2 hover:bg-bg-muted">Today</Link>
              <Link href={nav.next} className="rounded p-1.5 text-ink-2 hover:bg-bg-muted" aria-label="Next four weeks"><ChevronRight size={16} /></Link>
            </div>
          </div>
          {error && <p role="alert" className="rounded-md border border-danger/40 bg-danger/5 px-3 py-2 text-sm text-danger">{error}</p>}
          <div className="overflow-x-auto rounded-xl border border-line">
            <div className="grid min-w-[860px] grid-cols-7">
              {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d, i) => (
                <div key={d} className={cn("border-b border-line bg-bg-subtle px-2.5 py-2 text-[11px] font-semibold uppercase tracking-wide text-ink-2", i >= 5 && "text-ink-2/60")}>{d}</div>
              ))}
              {weeks.flatMap((w) => Array.from({ length: 7 }, (_, i) => addDays(w, i))).map((d, i) => {
                const dayItems = byDay.get(d) ?? [];
                const past = d < today;
                return (
                  <div key={d} {...dropProps(d)}
                    className={cn(
                      "flex min-h-32 flex-col gap-1.5 border-b border-r border-line p-1.5 transition-colors [&:nth-child(7n)]:border-r-0",
                      i % 7 >= 5 && "bg-bg-subtle/50",
                      past && "bg-bg-subtle/70",
                      d === today && "bg-brand-tint/40",
                      over === d && "bg-brand-tint ring-2 ring-inset ring-brand",
                    )}>
                    <span className="flex items-center justify-between px-0.5">
                      <span className={cn("text-xs tabular-nums", d === today ? "flex h-5 min-w-5 items-center justify-center rounded-full bg-brand px-1 font-semibold text-on-brand" : past ? "text-ink-2/60" : "text-ink-2")}>
                        {fmtDay(d, { day: "numeric" })}
                      </span>
                      {d.endsWith("-01") && <span className="text-[11px] font-medium text-ink-2">{fmtDay(d, { month: "short" })}</span>}
                    </span>
                    {dayItems.map((c) => card(c))}
                  </div>
                );
              })}
            </div>
          </div>
          <p className="text-xs text-ink-2">{canWrite ? "Drag a card to another day to reschedule it. " : ""}The colored edge shows the campaign; the dot shows the stage.</p>
        </div>

        <aside className="flex flex-col gap-3">
          <section {...dropProps(UNSCHEDULED)}
            className={cn("flex flex-col gap-2 rounded-xl border border-dashed border-line-strong p-3 transition-colors", over === UNSCHEDULED && "border-brand bg-brand-tint")}>
            <h2 className="flex items-center gap-1.5 text-[13px] font-semibold"><Inbox size={14} className="text-ink-2" />No date yet <span className="font-normal text-ink-2">{unscheduled.length}</span></h2>
            {unscheduled.length === 0 ? <p className="text-xs text-ink-2">Everything open has a date.</p> : unscheduled.map((c) => card(c, true))}
          </section>
          {overdue.length > 0 && (
            <section className="flex flex-col gap-2 rounded-xl border border-danger/40 p-3">
              <h2 className="flex items-center gap-1.5 text-[13px] font-semibold text-danger"><CalendarX2 size={14} />Overdue <span className="font-normal">{overdue.length}</span></h2>
              {overdue.map((c) => card(c, true))}
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
