import Link from "next/link";
import { QUICK_TASKS } from "@/lib/studio/shared/tasks";

/** The four things LEAFS makes most, large; the rest as small quick tools underneath. */
const MAIN = ["ad", "product", "background", "edit"];

export function TaskTiles() {
  const main = MAIN.map((id) => QUICK_TASKS.find((t) => t.id === id)!).filter(Boolean);
  const tools = QUICK_TASKS.filter((t) => !MAIN.includes(t.id));
  const icon = (d: string, size = 22) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>
  );
  return (
    <div className="stack" style={{ gap: 16 }}>
      <div className="grid grid-4">
        {main.map((t) => (
          <Link key={t.id} href={`/studio/new/${t.id}`} className="card card-hover task-tile">
            <span className="task-ico">{icon(t.icon)}</span>
            <strong>{t.title}</strong>
            <span className="muted small">{t.description}</span>
          </Link>
        ))}
      </div>
      <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
        <span className="muted small" style={{ marginRight: 4 }}>Quick tools</span>
        {tools.map((t) => (
          <Link key={t.id} href={`/studio/new/${t.id}`} className="chip-link" title={t.description}>
            {icon(t.icon, 15)}{t.title}
          </Link>
        ))}
      </div>
    </div>
  );
}
