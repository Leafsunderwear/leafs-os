"use client";

import { useTransition } from "react";
import { deleteEvent, respond } from "../actions";
import { buttonClass, cn } from "@/components/ui/primitives";

export function RespondButtons({ eventId, current, deleteOnly }: { eventId: string; current: "pending" | "accepted" | "declined" | null; deleteOnly?: boolean }) {
  const [pending, start] = useTransition();
  if (deleteOnly) {
    return (
      <button type="button" disabled={pending} className={cn(buttonClass.ghost, "self-start px-0 hover:bg-transparent hover:text-danger")}
        onClick={() => { if (confirm("Delete this event for everyone?")) start(async () => { await deleteEvent(eventId); }); }}>
        Delete event
      </button>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      <span className="text-xs font-medium text-ink-2">Your response</span>
      <div className="flex gap-2">
        {(["accepted", "declined"] as const).map((r) => (
          <button key={r} type="button" disabled={pending} aria-pressed={current === r}
            onClick={() => start(async () => { await respond(eventId, r); })}
            className={cn(buttonClass.secondary, "flex-1", current === r && "border-brand bg-brand-tint text-brand")}>
            {r === "accepted" ? "Going" : "Not going"}
          </button>
        ))}
      </div>
    </div>
  );
}
