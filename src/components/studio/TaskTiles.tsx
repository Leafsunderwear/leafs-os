import Link from "next/link";
import { QUICK_TASKS } from "@/lib/studio/shared/tasks";

export function TaskTiles() {
  return (
    <div className="grid grid-4">
      {QUICK_TASKS.map((t) => (
        <Link key={t.id} href={`/studio/new/${t.id}`} className="card card-hover task-tile">
          <span className="task-ico">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={t.icon} /></svg>
          </span>
          <strong>{t.title}</strong>
          <span className="muted small">{t.description}</span>
        </Link>
      ))}
    </div>
  );
}
