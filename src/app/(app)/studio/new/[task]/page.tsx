import { requireStudio } from "@/lib/studio/server/page-guard";
import { notFound } from "next/navigation";
import { Workspace } from "@/components/studio/Workspace";
import { getTask } from "@/lib/studio/shared/tasks";

export default async function NewTaskPage({ params }: { params: Promise<{ task: string }> }) {
  const blocked = await requireStudio();
  if (blocked) return blocked;
  const { task } = await params;
  if (!getTask(task)) notFound();
  return <Workspace key={task} taskId={task} />;
}
