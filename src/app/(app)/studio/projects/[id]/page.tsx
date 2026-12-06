import { notFound } from "next/navigation";
import { Workspace } from "@/components/studio/Workspace";
import { studioPage } from "@/lib/studio/server/guard";
import { requireStudio } from "@/lib/studio/server/page-guard";
import { read } from "@/lib/studio/server/store";

export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const blocked = await requireStudio();
  if (blocked) return blocked;
  const exists = await studioPage({ projectId: id }, async () => !!read().projects[id]);
  if (!exists) notFound();
  return <Workspace key={id} projectId={id} />;
}
