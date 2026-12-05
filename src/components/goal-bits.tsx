import { cn } from "@/components/ui/primitives";
import type { Goal, GoalStatus } from "@/lib/types";

export const STATUS_LABEL: Record<GoalStatus, string> = { on_track: "On track", at_risk: "At risk", off_track: "Off track", done: "Done" };
const STATUS_STYLE: Record<GoalStatus, string> = {
  on_track: "bg-brand-tint text-brand",
  at_risk: "bg-warn-bg text-warn-ink",
  off_track: "bg-[#fbeceb] text-danger [[data-theme=dark]_&]:bg-[#2c1716]",
  done: "bg-bg-muted text-ink-body",
};
const BAR: Record<GoalStatus, string> = { on_track: "bg-brand", at_risk: "bg-[#c98a00]", off_track: "bg-danger", done: "bg-ink-2" };

export function GoalStatusBadge({ status }: { status: GoalStatus }) {
  return <span className={cn("whitespace-nowrap rounded px-1.5 py-0.5 text-[11px] font-medium", STATUS_STYLE[status])}>{STATUS_LABEL[status]}</span>;
}

export function ProgressBar({ pct, status, className }: { pct: number; status: GoalStatus; className?: string }) {
  return (
    <div className={cn("h-1.5 overflow-hidden rounded-full bg-bg-muted", className)} role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
      <div className={cn("h-full rounded-full", BAR[status])} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function formatValue(v: number, unit: string) {
  const n = Math.abs(v) >= 1000 ? v.toLocaleString("en-GB", { maximumFractionDigits: 0 }) : v.toLocaleString("en-GB", { maximumFractionDigits: 2 });
  if (unit === "€") return `€${n}`;
  if (unit === "%") return `${n}%`;
  if (unit === "#") return n;
  return unit ? `${n} ${unit}` : n;
}

export function goalRange(g: Pick<Goal, "current_value" | "target_value" | "unit">) {
  return `${formatValue(g.current_value, g.unit)} of ${formatValue(g.target_value, g.unit)}`;
}
