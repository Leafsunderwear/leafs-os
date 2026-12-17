"use client";

import Link from "next/link";
import { useOptimistic, useState, useTransition } from "react";
import { Film, Image as ImageIcon, LayoutGrid, MessageSquare, Smartphone } from "lucide-react";
import { setCreativeStage } from "./actions";
import { personName } from "@/components/people";
import { Avatar, cn, formatDue } from "@/components/ui/primitives";
import { FORMAT_LABEL, STAGES, STAGE_DOT, creativeId, nextStep } from "@/lib/creative-meta";
import type { Creative } from "@/lib/types";

const FORMAT_ICON = { video: Film, static: ImageIcon, ugc: Smartphone, carousel: LayoutGrid, other: MessageSquare };

/** Pipeline: one column per stage. Drag a card, or use its "Move to" menu (keyboard and touch). */
export function CreativeBoard({ creatives }: { creatives: Creative[] }) {
  const [, start] = useTransition();
  const [over, setOver] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [items, move] = useOptimistic(creatives, (list, { id, stage }: { id: string; stage: Creative["stage"] }) =>
    list.map((c) => (c.id === id ? { ...c, stage } : c)));
  const today = new Date().toISOString().slice(0, 10);

  const moveTo = (c: Creative, stage: Creative["stage"]) => start(async () => {
    move({ id: c.id, stage });
    const r = await setCreativeStage(c.id, stage, c.number);
    setError(r.ok ? "" : r.message);
  });

  return (
    <div className="flex flex-col gap-2">
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <div className="overflow-x-auto pb-2">
        <div className="grid auto-cols-[minmax(164px,1fr)] grid-flow-col gap-2.5">
          {STAGES.map((col) => {
            const cards = items.filter((c) => c.stage === col.id);
            return (
              <section key={col.id} aria-label={col.label}
                onDragOver={(e) => { e.preventDefault(); setOver(col.id); }}
                onDragLeave={() => setOver((o) => (o === col.id ? null : o))}
                onDrop={(e) => {
                  e.preventDefault(); setOver(null);
                  const c = items.find((x) => x.id === e.dataTransfer.getData("text/creative-id"));
                  if (c && c.stage !== col.id) moveTo(c, col.id);
                }}
                className={cn("flex min-w-0 flex-col gap-2 rounded-lg border bg-bg-subtle p-2 transition-colors", over === col.id ? "border-brand bg-brand-tint" : "border-line")}>
                <h2 className="flex items-center gap-2 px-1.5 py-1 text-[13px] font-semibold">
                  <span className={cn("h-2 w-2 rounded-full", STAGE_DOT[col.id])} />{col.label}
                  <span className="font-normal text-ink-2">{cards.length}</span>
                </h2>
                <ul className="flex min-h-16 flex-col gap-2">
                  {cards.map((c) => {
                    const Icon = FORMAT_ICON[c.format];
                    const late = c.due_date && c.due_date < today && !["approved", "live"].includes(c.stage);
                    return (
                      <li key={c.id} draggable
                        onDragStart={(e) => { e.dataTransfer.setData("text/creative-id", c.id); e.dataTransfer.effectAllowed = "move"; }}
                        className="flex cursor-grab flex-col gap-2 rounded-md border border-line bg-bg p-3 active:cursor-grabbing">
                        <div className="flex items-center justify-between gap-2 text-ink-2">
                          <span className="font-mono text-[11px]">{creativeId(c.number)}</span>
                          <span className="flex items-center gap-1 text-[11px]"><Icon size={12} />{FORMAT_LABEL[c.format]}</span>
                        </div>
                        <Link href={`/creative/${c.number}`} className="font-mono text-[13px] font-medium leading-snug hover:text-brand">{c.title}</Link>
                        {c.product && <span className="text-[11px] text-ink-2">{c.product}</span>}
                        <span className={cn("text-[11px]", c.latest_review === "changes_requested" && !["approved", "live"].includes(c.stage) ? "text-warn-ink" : "text-ink-body")}>→ {nextStep(c).text}</span>
                        {c.stage === "review" && c.latest_review === "pending" && (
                          <span className="self-start rounded bg-[#f1e9f8] px-1.5 py-0.5 text-[11px] font-medium text-[#6b3a99] [[data-theme=dark]_&]:bg-[#2a1d36] [[data-theme=dark]_&]:text-[#c9a6ea]">v{c.version_count} to review</span>
                        )}
                        <div className="flex items-center justify-between gap-2">
                          {c.assignee ? <span className="flex min-w-0 items-center gap-1.5 text-xs text-ink-2"><Avatar name={personName(c.assignee)} src={c.assignee.avatar_url} size={18} /><span className="truncate">{personName(c.assignee)}</span></span> : <span className="text-xs text-ink-2">No maker</span>}
                          {c.due_date && <span className={cn("shrink-0 text-xs", late ? "font-medium text-danger" : "text-ink-2")}>{formatDue(c.due_date)}</span>}
                        </div>
                        <select aria-label={`Move ${creativeId(c.number)} to`} value={c.stage} onChange={(e) => moveTo(c, e.target.value as Creative["stage"])}
                          className="sr-only focus:not-sr-only focus:h-7 focus:rounded-md focus:border focus:border-line-strong focus:px-2 focus:text-xs">
                          {STAGES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                          <option value="archived">Archive</option>
                        </select>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
