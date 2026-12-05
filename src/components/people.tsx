import { Avatar, cn } from "@/components/ui/primitives";
import type { Person } from "@/lib/types";

export const personName = (p: Pick<Person, "full_name" | "email">) => p.full_name ?? p.email.split("@")[0];

export function AvatarStack({ people, size = 24, max = 3 }: { people: Person[]; size?: number; max?: number }) {
  if (people.length === 0) return <span className="text-xs text-ink-2">Unassigned</span>;
  const shown = people.slice(0, max);
  return (
    <span className="flex items-center" title={people.map(personName).join(", ")}>
      {shown.map((p, i) => (
        <span key={p.id} className={cn("rounded-full ring-2 ring-bg", i > 0 && "-ml-1.5")}>
          <Avatar name={personName(p)} src={p.avatar_url} size={size} />
        </span>
      ))}
      {people.length > max && <span className="ml-1 text-xs text-ink-2">+{people.length - max}</span>}
      <span className="sr-only">{people.map(personName).join(", ")}</span>
    </span>
  );
}

export const PRIORITY = ["None", "Low", "Medium", "High", "Urgent"] as const;

export function PriorityMark({ value }: { value: number }) {
  if (!value) return null;
  const bars = Math.min(value, 3);
  const urgent = value === 4;
  return (
    <span className="inline-flex items-end gap-[2px]" title={`Priority: ${PRIORITY[value]}`} aria-label={`Priority ${PRIORITY[value]}`}>
      {urgent ? (
        <span className="rounded-sm bg-danger px-1 text-[10px] font-semibold leading-4 text-white">!</span>
      ) : (
        [1, 2, 3].map((b) => (
          <span key={b} className={cn("w-[3px] rounded-[1px]", b <= bars ? "bg-ink-body" : "bg-line-strong")} style={{ height: 4 + b * 3 }} />
        ))
      )}
    </span>
  );
}

export function StatusDot({ color, category }: { color: string; category: string }) {
  const done = category === "done";
  return (
    <span
      aria-hidden="true"
      className="inline-block h-3 w-3 shrink-0 rounded-full border-[1.5px]"
      style={{ borderColor: color, background: done ? color : category === "in_progress" || category === "review" ? `linear-gradient(90deg, ${color} 50%, transparent 50%)` : "transparent" }}
    />
  );
}
