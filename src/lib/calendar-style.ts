import type { CalendarEvent } from "@/lib/types";

export const KIND_STYLE: Record<CalendarEvent["kind"], string> = {
  meeting: "border-l-brand bg-brand-tint text-ink",
  event: "border-l-[#3b6fb6] bg-[#e8eff8] text-ink [[data-theme=dark]_&]:bg-[#16212f]",
  deadline: "border-l-danger bg-[#fbeceb] text-ink [[data-theme=dark]_&]:bg-[#2c1716]",
  launch: "border-l-[#b37a00] bg-warn-bg text-ink",
  leave: "border-l-ink-2 bg-bg-muted text-ink-body",
};

