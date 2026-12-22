import Link from "next/link";
import { QUICK_TASKS } from "@/lib/studio/shared/tasks";

/**
 * The AI Studio makes two things (Mitch, 22 Dec): ads and website images. Background swaps, edits, resizing
 * and the other tools are gone from the start screen; small changes happen as a revision of a result.
 */
const MAIN = ["ad", "product"];

export function TaskTiles() {
  const main = MAIN.map((id) => QUICK_TASKS.find((t) => t.id === id)!).filter(Boolean);
  const icon = (d: string, size = 26) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>
  );
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {main.map((t) => (
        <Link key={t.id} href={`/studio/new/${t.id}`} className="card card-hover task-tile" style={{ padding: 24, minHeight: 150 }}>
          <span className="task-ico">{icon(t.icon)}</span>
          <strong style={{ fontSize: 17 }}>{t.title}</strong>
          <span className="muted small">{t.description}</span>
        </Link>
      ))}
    </div>
  );
}
