import Link from "next/link";
import type { Metadata } from "next";
import { revalidatePath } from "next/cache";
import { buttonClass, relativeTime } from "@/components/ui/primitives";
import { getNotifications } from "@/lib/data";
import { isPreview } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Inbox" };

async function markAllRead() {
  "use server";
  if (isPreview) return;
  const supabase = await createClient();
  await supabase.from("notifications").update({ read_at: new Date().toISOString() }).is("read_at", null);
  revalidatePath("/inbox");
  revalidatePath("/home");
}

export default async function InboxPage() {
  const notifications = await getNotifications(50);
  const unread = notifications.filter((n) => !n.read_at).length;

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-2">
          <h1 className="text-[26px] font-semibold tracking-[-0.02em]">Inbox</h1>
          <p className="text-sm text-ink-2">Assignments and mentions. {unread} unread.</p>
        </div>
        {unread > 0 && (
          <form action={markAllRead}><button type="submit" className={buttonClass.secondary}>Mark all as read</button></form>
        )}
      </div>
      <ul className="flex flex-col">
        {notifications.length === 0 && <li className="text-sm text-ink-2">No notifications yet.</li>}
        {notifications.map((n) => (
          <li key={n.id} className="border-t border-line">
            <Link href={n.entity_type ? `/open?n=${n.id}` : "/inbox"} prefetch={false} className="-mx-3 flex gap-3 rounded-md px-3 py-4 hover:bg-bg-subtle">
              <span aria-hidden="true" className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.read_at ? "bg-transparent" : "bg-brand"}`} />
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <span className={n.read_at ? "text-ink-body" : "font-medium"}>{n.title}</span>
                {n.body && <span className="text-sm text-ink-2">{n.body}</span>}
              </div>
              <span className="shrink-0 text-xs text-ink-2">{relativeTime(n.created_at)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
