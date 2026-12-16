import { OpsNav } from "../operations/ops-nav";
import { NewPageButton } from "./new-page-button";
import { WikiTree } from "./tree";
import { getDepartments } from "@/lib/projects";
import { getSession } from "@/lib/session";
import { getWikiTree } from "@/lib/studio";

export default async function WikiLayout({ children }: { children: React.ReactNode }) {
  const [session, pages, departments] = await Promise.all([getSession(), getWikiTree(), getDepartments()]);
  const spaces = [{ id: null, name: "Company" }, ...departments.map((d) => ({ id: d.id, name: d.name }))];
  const writable = spaces.filter((s) => session.access.can("wiki.write", s.id));

  return (
    <div className="flex flex-col gap-6">
    <OpsNav active="wiki" access={session.access} />
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-[232px_minmax(0,1fr)]">
      <aside className="flex flex-col gap-4 lg:sticky lg:top-24 lg:max-h-[calc(100dvh-8rem)] lg:self-start lg:overflow-y-auto">
        <div className="flex items-center justify-between gap-2 px-2">
          <span className="text-[13px] font-semibold">Wiki</span>
          {writable.length > 0 && <NewPageButton spaces={writable} compact />}
        </div>
        {pages.length === 0 ? <p className="px-2 text-sm text-ink-2">No pages yet.</p> : <WikiTree pages={pages} spaces={spaces} />}
      </aside>
      <div className="min-w-0">{children}</div>
    </div>
    </div>
  );
}
