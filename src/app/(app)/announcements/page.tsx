import type { Metadata } from "next";
import { AnnouncementControls, ComposeAnnouncement } from "./compose";
import { personName } from "@/components/people";
import { Avatar, relativeTime } from "@/components/ui/primitives";
import { getDepartments } from "@/lib/projects";
import { getAnnouncements } from "@/lib/modules";
import { getSession } from "@/lib/session";

export const metadata: Metadata = { title: "Announcements" };

export default async function AnnouncementsPage() {
  const session = await getSession();
  const [items, departments] = await Promise.all([getAnnouncements(50), getDepartments()]);
  const deptName = new Map(departments.map((d) => [d.id, d.name]));
  const canCompany = session.access.can("announcements.write");
  const deptWritable = departments.filter((d) => session.access.can("announcements.write", d.id));

  return (
    <div className="flex max-w-3xl flex-col gap-8">
      <div className="flex flex-col gap-1.5">
        <h1 className="text-[26px] font-semibold tracking-[-0.02em]">Announcements</h1>
        <p className="text-ink-2">Company and department news. Pinned posts stay on everyone&rsquo;s dashboard.</p>
      </div>
      {(canCompany || deptWritable.length > 0) && <ComposeAnnouncement canCompany={canCompany} departments={canCompany ? departments : deptWritable} />}
      {items.length === 0 && <p className="text-ink-2">No announcements yet.</p>}
      <ol className="flex flex-col">
        {items.map((a) => (
          <li key={a.id} className="flex flex-col gap-2 border-t border-line py-5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-ink-2">
              {a.pinned && <span className="rounded bg-brand-tint px-1.5 py-0.5 font-medium text-brand">Pinned</span>}
              <span>{a.audience === "company" ? "Company" : deptName.get(a.department_id ?? "") ?? "Department"}</span>
              <span>· {relativeTime(a.published_at)}</span>
            </div>
            <h2 className="text-[17px] font-semibold">{a.title}</h2>
            <p className="whitespace-pre-wrap leading-relaxed text-ink-body">{a.body}</p>
            <div className="flex items-center justify-between gap-3">
              {a.author && <span className="flex items-center gap-2 text-sm text-ink-2"><Avatar name={personName(a.author)} src={a.author.avatar_url} size={20} />{personName(a.author)}</span>}
              {(session.preview || a.author?.id === session.profile.id || session.access.isSuperAdmin) && <AnnouncementControls id={a.id} pinned={a.pinned} />}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
