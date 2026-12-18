import Link from "next/link";
import { redirect } from "next/navigation";
import { CommandPalette } from "@/components/shell/command-palette";
import { Rail } from "@/components/shell/rail";
import { Topbar } from "@/components/shell/topbar";
import { Icon } from "@/components/ui/icon";
import { MobileSearch } from "@/components/shell/mobile-search";
import { getUnreadCount } from "@/lib/data";
import { visibleNav } from "@/lib/nav";
import { getSession } from "@/lib/session";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const [session, unread] = await Promise.all([getSession(), getUnreadCount()]);
  // Admin rights need two-step sign-in (the database refuses access changes without it, too).
  if (session.needsTwoStep) redirect("/two-step");
  const items = visibleNav(session.access);
  const name = session.profile.full_name ?? session.profile.email;

  return (
    <div className="flex min-h-dvh">
      <Rail items={items} unread={unread} />
      <div className="flex min-w-0 flex-1 flex-col pb-16 md:pb-0">
        <Topbar
          name={name}
          avatarUrl={session.profile.avatar_url}
          roleLabel={session.roleNames.join(", ") || "No role yet"}
          preview={session.preview}
        />
        <main className="mx-auto w-full max-w-[1120px] flex-1 px-5 pb-14 pt-8 md:px-8">{children}</main>
      </div>
      <CommandPalette items={items} />
      <nav aria-label="Mobile" className="fixed inset-x-0 bottom-0 z-30 flex justify-around border-t border-line bg-bg py-2 md:hidden">
        {items.filter((i) => ["/home", "/tasks", "/inbox"].includes(i.href)).map((i) => (
          <Link key={i.href} href={i.href} className="flex flex-col items-center gap-0.5 px-4 text-[11px] text-ink-2">
            <Icon name={i.icon} size={20} />
            {i.label}
          </Link>
        ))}
        <MobileSearch />
      </nav>
    </div>
  );
}
