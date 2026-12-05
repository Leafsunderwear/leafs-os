import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { CommentForm } from "./comment-form";
import { TaskEditor } from "./task-editor";
import { personName } from "@/components/people";
import { Avatar, relativeTime } from "@/components/ui/primitives";
import { getPeople, getStatuses, getTask } from "@/lib/projects";
import { getSession } from "@/lib/session";

export async function generateMetadata({ params }: { params: Promise<{ identifier: string }> }): Promise<Metadata> {
  return { title: (await params).identifier.toUpperCase() };
}

export default async function TaskPage({ params }: { params: Promise<{ identifier: string }> }) {
  const { identifier } = await params;
  const session = await getSession();
  const detail = await getTask(identifier);
  if (!detail) notFound();
  const [statuses, people] = await Promise.all([getStatuses(), getPeople()]);
  const { task, comments, activity } = detail;
  // RLS decides; an unsuccessful write simply changes nothing. The editor is shown to people who are likely allowed.
  const canEdit = session.preview || task.created_by === session.profile.id || task.assignees.some((a) => a.id === session.profile.id) ||
    session.access.canAnywhere("projects.write");

  const timeline = [
    ...comments.map((c) => ({ kind: "comment" as const, at: c.created_at, c })),
    ...activity.map((a) => ({ kind: "event" as const, at: a.at, a })),
  ].sort((x, y) => x.at.localeCompare(y.at));

  return (
    <div className="grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_280px]">
      <div className="flex min-w-0 flex-col gap-6">
        <div className="flex items-center gap-2 text-sm text-ink-2">
          {task.project ? (
            <>
              <Link href="/projects" className="hover:text-ink">Projects</Link>
              <span aria-hidden="true">/</span>
              <Link href={`/projects/${task.project.key}`} className="hover:text-ink">{task.project.name}</Link>
            </>
          ) : (
            <Link href="/tasks" className="hover:text-ink">My tasks</Link>
          )}
          <span aria-hidden="true">/</span>
          <span className="font-mono text-xs">{task.identifier}</span>
        </div>

        <TaskEditor task={task} statuses={statuses} people={people} canEdit={canEdit} part="main" />

        <section aria-labelledby="discussion" className="flex flex-col gap-4 border-t border-line pt-6">
          <h2 id="discussion" className="text-[13px] font-semibold">Activity</h2>
          <ol className="flex flex-col gap-4">
            {timeline.map((item) =>
              item.kind === "comment" ? (
                <li key={`c-${item.c.id}`} className="flex gap-3">
                  <Avatar name={item.c.author ? personName(item.c.author) : "?"} src={item.c.author?.avatar_url} size={28} />
                  <div className="flex min-w-0 flex-1 flex-col gap-1 rounded-lg border border-line px-3.5 py-2.5">
                    <div className="flex items-baseline gap-2 text-xs">
                      <span className="font-semibold text-ink">{item.c.author ? personName(item.c.author) : "Someone"}</span>
                      <span className="text-ink-2">{relativeTime(item.c.created_at)}</span>
                    </div>
                    <p className="whitespace-pre-wrap leading-relaxed text-ink-body">{item.c.body}</p>
                  </div>
                </li>
              ) : (
                <li key={`a-${item.a.id}`} className="flex items-center gap-3 pl-2 text-xs text-ink-2">
                  <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-line-strong" />
                  <span><span className="font-medium text-ink-body">{item.a.actor}</span> {item.a.text} · {relativeTime(item.a.at)}</span>
                </li>
              ),
            )}
          </ol>
          <CommentForm taskId={task.id} identifier={task.identifier} name={session.profile.full_name ?? session.profile.email} />
        </section>
      </div>

      <aside className="flex flex-col gap-5 lg:border-l lg:border-line lg:pl-8">
        <TaskEditor task={task} statuses={statuses} people={people} canEdit={canEdit} part="side" />
      </aside>
    </div>
  );
}
