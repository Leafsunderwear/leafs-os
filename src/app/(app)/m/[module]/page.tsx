import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { MODULE_INFO } from "@/lib/nav";

export async function generateMetadata({ params }: { params: Promise<{ module: string }> }): Promise<Metadata> {
  const { module } = await params;
  return { title: MODULE_INFO[module]?.title ?? "Module" };
}

/** Honest placeholder for modules that do not exist yet: no mock screens that look like working features. */
export default async function ModulePlaceholder({ params }: { params: Promise<{ module: string }> }) {
  const { module } = await params;
  const info = MODULE_INFO[module];
  if (!info) notFound();
  return (
    <div className="flex max-w-xl flex-col gap-4 pt-10">
      <span className="text-xs font-semibold uppercase tracking-[0.08em] text-ink-2">Coming in phase {info.phase}</span>
      <h1 className="text-[26px] font-semibold tracking-[-0.02em]">{info.title}</h1>
      <p className="text-base leading-relaxed text-ink-body">{info.summary}</p>
      <p className="text-sm text-ink-2">This module is not built yet. Nothing on this page is live.</p>
    </div>
  );
}
