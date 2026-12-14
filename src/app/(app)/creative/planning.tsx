import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { personName } from "@/components/people";
import { Avatar, cn } from "@/components/ui/primitives";
import { CHANNEL_LABEL, STAGES, STAGE_DOT, creativeId } from "@/lib/creative-meta";
import { addDays } from "@/lib/time";
import type { Creative } from "@/lib/types";

const startOfWeek = (d: string) => {
  const wd = (new Date(`${d}T12:00:00Z`).getUTCDay() + 6) % 7; // Monday = 0
  return addDays(d, -wd);
};
const fmtDay = (d: string, opts: Intl.DateTimeFormatOptions) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { ...opts, timeZone: "UTC" });

/**
 * Planning: four weeks of creatives by due date, so you see what goes live when and who makes it.
 * Overdue and unscheduled creatives are listed above, so nothing gets lost.
 */
export function Planning({ creatives, week, href, campaigns }: {
  creatives: Creative[]; week: string; href: (patch: Record<string, string>) => string; campaigns: Map<string, { name: string; color: string }>;
}) {
  const today = new Date().toISOString().slice(0, 10);
  const start = startOfWeek(week);
  const weeks = Array.from({ length: 4 }, (_, i) => addDays(start, i * 7));
  const open = creatives.filter((c) => !["live", "archived"].includes(c.stage));
  const overdue = open.filter((c) => c.due_date && c.due_date < today && c.stage !== "approved");
  const unscheduled = open.filter((c) => !c.due_date);
  const byDay = new Map<string, Creative[]>();
  for (const c of creatives) if (c.due_date) byDay.set(c.due_date, [...(byDay.get(c.due_date) ?? []), c]);

  const card = (c: Creative) => {
    const camp = c.campaign_id ? campaigns.get(c.campaign_id) : undefined;
    return (
      <Link key={c.id} href={`/creative/${c.number}`} title={`${creativeId(c.number)} · ${STAGES.find((s) => s.id === c.stage)?.label} · ${CHANNEL_LABEL[c.channel]}${camp ? ` · ${camp.name}` : ""}`}
        className="flex flex-col gap-1 rounded-md border border-line bg-bg px-2 py-1.5 text-xs hover:border-brand"
        style={camp ? { borderLeft: `3px solid ${camp.color}` } : undefined}>
        <span className="flex items-center gap-1.5"><span className={cn("h-2 w-2 shrink-0 rounded-full", STAGE_DOT[c.stage])} /><span className="line-clamp-2 font-medium">{c.title}</span></span>
        <span className="flex items-center justify-between gap-1 text-[11px] text-ink-2">
          <span>{CHANNEL_LABEL[c.channel]}</span>
          {c.assignee && <Avatar name={personName(c.assignee)} src={c.assignee.avatar_url} size={16} />}
        </span>
      </Link>
    );
  };

  return (
    <div className="flex flex-col gap-5">
      {(overdue.length > 0 || unscheduled.length > 0) && (
        <div className="grid gap-4 md:grid-cols-2">
          {overdue.length > 0 && (
            <section className="flex flex-col gap-2 rounded-lg border border-danger/40 p-3">
              <h2 className="text-[13px] font-semibold text-danger">Overdue · {overdue.length}</h2>
              <div className="grid grid-cols-2 gap-2">{overdue.map(card)}</div>
            </section>
          )}
          {unscheduled.length > 0 && (
            <section className="flex flex-col gap-2 rounded-lg border border-dashed border-line-strong p-3">
              <h2 className="text-[13px] font-semibold">No date yet · {unscheduled.length}</h2>
              <div className="grid grid-cols-2 gap-2">{unscheduled.slice(0, 8).map(card)}</div>
              {unscheduled.length > 8 && <span className="text-xs text-ink-2">+ {unscheduled.length - 8} more in the pipeline</span>}
            </section>
          )}
        </div>
      )}

      <div className="flex items-center justify-between">
        <h2 className="text-[15px] font-semibold">{fmtDay(weeks[0], { day: "numeric", month: "long" })} – {fmtDay(addDays(weeks[3], 6), { day: "numeric", month: "long", year: "numeric" })}</h2>
        <div className="flex items-center gap-1">
          <Link href={href({ week: addDays(start, -28) })} className="rounded p-1.5 text-ink-2 hover:bg-bg-muted" aria-label="Previous four weeks"><ChevronLeft size={16} /></Link>
          <Link href={href({ week: today })} className="rounded px-2 py-1 text-sm text-ink-2 hover:bg-bg-muted">This week</Link>
          <Link href={href({ week: addDays(start, 28) })} className="rounded p-1.5 text-ink-2 hover:bg-bg-muted" aria-label="Next four weeks"><ChevronRight size={16} /></Link>
        </div>
      </div>
      <div className="overflow-x-auto rounded-lg border border-line">
        <div className="grid min-w-[900px] grid-cols-7">
          {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <div key={d} className="border-b border-line bg-bg-subtle px-2 py-1.5 text-xs font-medium text-ink-2">{d}</div>)}
          {weeks.flatMap((w) => Array.from({ length: 7 }, (_, i) => addDays(w, i))).map((d) => {
            const items = byDay.get(d) ?? [];
            return (
              <div key={d} className={cn("flex min-h-28 flex-col gap-1.5 border-b border-r border-line p-1.5 [&:nth-child(7n)]:border-r-0", d === today && "bg-brand-tint/40")}>
                <span className={cn("text-xs", d === today ? "font-semibold text-brand" : "text-ink-2")}>{fmtDay(d, { day: "numeric", ...(d.endsWith("-01") ? { month: "short" } : {}) })}</span>
                {items.map(card)}
              </div>
            );
          })}
        </div>
      </div>
      <p className="text-xs text-ink-2">Creatives sit on their due date. Change the date on the creative itself. A colored left edge shows the campaign.</p>
    </div>
  );
}
