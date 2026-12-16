import {
  BookOpen, Box, CalendarDays, ChartColumn, Clapperboard, FolderClosed, Headset, House, Image as ImageIcon,
  Database, Inbox, ListChecks, Lock, Megaphone, Newspaper, Sparkles, ShieldCheck, Target, Users, type LucideProps,
} from "lucide-react";
import type { IconName } from "@/lib/nav";

const MAP: Record<IconName, React.ComponentType<LucideProps>> = {
  home: House, tasks: ListChecks, inbox: Inbox, calendar: CalendarDays, chart: ChartColumn, folder: FolderClosed,
  film: Clapperboard, megaphone: Megaphone, headset: Headset, box: Box, lock: Lock, book: BookOpen, image: ImageIcon,
  users: Users, shield: ShieldCheck, target: Target, news: Newspaper, sparkles: Sparkles, database: Database,
};

export function Icon({ name, ...props }: { name: IconName } & LucideProps) {
  const C = MAP[name];
  return <C aria-hidden="true" strokeWidth={1.6} {...props} />;
}
