import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export const cn = (...v: Parameters<typeof clsx>) => twMerge(clsx(...v));

export const buttonClass = {
  primary:
    "inline-flex items-center justify-center gap-2 rounded-full bg-brand px-4 h-10 text-sm font-semibold text-on-brand transition-colors hover:bg-brand-hover disabled:opacity-50",
  secondary:
    "inline-flex items-center justify-center gap-2 rounded-full border border-line-strong bg-bg px-4 h-10 text-sm text-ink transition-colors hover:border-brand hover:text-brand disabled:opacity-50",
  ghost:
    "inline-flex items-center justify-center gap-2 rounded-lg px-3 h-9 text-sm text-ink-2 transition-colors hover:bg-bg-muted hover:text-ink",
  danger:
    "inline-flex items-center justify-center gap-2 rounded-full border border-line-strong px-3 h-9 text-sm text-danger transition-colors hover:border-danger",
};

export const inputClass =
  "h-10 w-full rounded-lg border border-line-strong bg-bg px-3 text-sm text-ink placeholder:text-ink-2 focus:border-brand focus:outline-none";

export function DemoBadge() {
  return (
    <span className="rounded-full border border-warn-line bg-warn-bg px-2.5 py-0.5 text-xs text-warn-ink">
      Demonstration data
    </span>
  );
}

export function SectionLabel({ children }: { children: React.ReactNode }) {
  return <h2 className="text-xs font-semibold uppercase tracking-[0.08em] text-ink-2">{children}</h2>;
}

export function PhaseNote({ phase, children }: { phase: number; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1 rounded-lg border border-dashed border-line-strong px-4 py-3">
      <span className="text-xs font-medium text-ink-2">Coming in phase {phase}</span>
      <p className="text-sm leading-relaxed text-ink-body">{children}</p>
    </div>
  );
}

export function Avatar({ name, src, size = 32 }: { name: string; src?: string | null; size?: number }) {
  const initial = name.trim().charAt(0).toUpperCase() || "?";
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt="" width={size} height={size} className="rounded-full object-cover" style={{ width: size, height: size }} />;
  }
  return (
    <span
      aria-hidden="true"
      className="inline-flex shrink-0 items-center justify-center rounded-full bg-brand font-semibold text-on-brand"
      style={{ width: size, height: size, fontSize: size * 0.4 }}
    >
      {initial}
    </span>
  );
}

export function relativeTime(iso: string, now = Date.now()) {
  const diff = Math.round((now - new Date(iso).getTime()) / 60_000);
  if (diff < 1) return "just now";
  if (diff < 60) return `${diff} min ago`;
  if (diff < 60 * 24) return `${Math.round(diff / 60)} h ago`;
  const days = Math.round(diff / (60 * 24));
  return days === 1 ? "yesterday" : `${days} days ago`;
}

export function formatDue(date: string | null, today = new Date()) {
  if (!date) return "No date";
  const t = today.toISOString().slice(0, 10);
  if (date === t) return "Today";
  const d = new Date(`${date}T12:00:00`);
  const diff = Math.round((d.getTime() - new Date(`${t}T12:00:00`).getTime()) / 86_400_000);
  if (diff === 1) return "Tomorrow";
  if (diff === -1) return "Yesterday";
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}
