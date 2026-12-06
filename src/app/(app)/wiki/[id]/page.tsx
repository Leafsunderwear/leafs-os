import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { NewPageButton } from "../new-page-button";
import { History } from "./history";
import { PageEditor } from "./editor";
import { PageMenu } from "./page-menu";
import { Markdown } from "@/components/markdown";
import { personName } from "@/components/people";
import { buttonClass, relativeTime } from "@/components/ui/primitives";
import { getDepartments } from "@/lib/projects";
import { getSession } from "@/lib/session";
import { getWikiPage, getWikiTree, getWikiVersions } from "@/lib/studio";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const page = await getWikiPage((await params).id).catch(() => null);
  return { title: page?.title ?? "Wiki" };
}

export default async function WikiPageView({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ edit?: string; history?: string }>;
}) {
  const [{ id }, { edit, history }] = await Promise.all([params, searchParams]);
  if (!/^[0-9a-f-]{36}$/i.test(id) && !id.startsWith("w")) notFound();
  const [session, page, tree, departments] = await Promise.all([getSession(), getWikiPage(id), getWikiTree(), getDepartments()]);
  if (!page) notFound();

  const canEdit = session.preview || page.created_by === session.profile.id || session.access.can("wiki.write", page.department_id);
  const byId = new Map(tree.map((p) => [p.id, p]));
  const crumbs: { id: string; title: string }[] = [];
  for (let cur = page.parent_id ? byId.get(page.parent_id) : undefined; cur; cur = cur.parent_id ? byId.get(cur.parent_id) : undefined) crumbs.unshift(cur);
  const kids = tree.filter((p) => p.parent_id === page.id);
  const spaceName = page.department_id ? departments.find((d) => d.id === page.department_id)?.name ?? "Department" : "Company";
  const spaces = [{ id: null, name: "Company" }, ...departments.map((d) => ({ id: d.id, name: d.name }))]
    .filter((s) => session.access.can("wiki.write", s.id));
  const versions = history ? await getWikiVersions(page.id) : [];

  if (edit && canEdit) {
    return <PageEditor id={page.id} initialTitle={page.title} initialBody={page.body} preview={session.preview} />;
  }

  return (
    <article className="flex max-w-3xl flex-col gap-6">
      <div className="flex flex-col gap-3">
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-sm text-ink-2">
          <Link href="/wiki" className="hover:text-ink">{spaceName}</Link>
          {crumbs.map((c) => (
            <span key={c.id} className="flex items-center gap-1.5"><span aria-hidden="true">/</span><Link href={`/wiki/${c.id}`} className="hover:text-ink">{c.title}</Link></span>
          ))}
        </nav>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <h1 className="text-[28px] font-semibold leading-tight tracking-[-0.02em]">{page.title}</h1>
          <div className="flex items-center gap-2">
            {canEdit && <Link href={`/wiki/${page.id}?edit=1`} className={buttonClass.primary}>Edit</Link>}
            <Link href={history ? `/wiki/${page.id}` : `/wiki/${page.id}?history=1`} className={buttonClass.secondary}>{history ? "Close history" : "History"}</Link>
            {canEdit && <PageMenu id={page.id} departmentId={page.department_id} spaces={spaces} isTop={!page.parent_id} />}
          </div>
        </div>
        <p className="text-xs text-ink-2">
          {page.editor ? `Edited by ${personName(page.editor)} · ` : ""}{relativeTime(page.updated_at)}
        </p>
      </div>

      {history && <History pageId={page.id} versions={versions} canRestore={canEdit} />}

      {page.body.trim() ? (
        <Markdown>{page.body}</Markdown>
      ) : (
        <p className="text-ink-2">This page is empty.{canEdit && <> <Link href={`/wiki/${page.id}?edit=1`} className="text-brand">Start writing</Link></>}</p>
      )}

      {(kids.length > 0 || canEdit) && (
        <section className="flex flex-col gap-3 border-t border-line pt-6">
          <div className="flex items-center justify-between">
            <h2 className="text-[13px] font-semibold">Pages inside</h2>
            {canEdit && <NewPageButton spaces={[]} parentId={page.id} label="Add subpage" />}
          </div>
          {kids.length === 0 ? <p className="text-sm text-ink-2">None yet.</p> : (
            <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {kids.map((k) => (
                <li key={k.id}><Link href={`/wiki/${k.id}`} className="flex flex-col rounded-lg border border-line px-4 py-3 hover:border-line-strong">
                  <span className="font-medium">{k.title}</span><span className="text-xs text-ink-2">{relativeTime(k.updated_at)}</span>
                </Link></li>
              ))}
            </ul>
          )}
        </section>
      )}
    </article>
  );
}
