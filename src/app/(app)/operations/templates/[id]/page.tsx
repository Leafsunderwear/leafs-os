import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { TemplateEditor } from "./editor";
import { isPreview } from "@/lib/env";
import { getTemplate, sections } from "@/lib/operations";
import { getSession } from "@/lib/session";

export const metadata: Metadata = { title: "Onboarding template" };

export default async function TemplatePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  if (!session.access.canAny(["ops.read", "ops.write"])) redirect("/home");
  const data = await getTemplate(id);
  if (!data) notFound();
  const canWrite = session.access.canAnywhere("ops.write") && !isPreview;
  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <Link href="/operations" className="text-sm text-ink-2 hover:text-ink">← Operations</Link>
      <TemplateEditor template={data.template} sections={sections(data.steps)} canWrite={canWrite} />
    </div>
  );
}
