import Link from "next/link";
import type { Metadata } from "next";
import { OpsNav } from "../operations/ops-nav";
import { AssetBrowser } from "./browser";
import { getApprovedDesigns, getLibrary, SECTIONS, type SectionId } from "@/lib/assets";
import { isPreview } from "@/lib/env";
import { shopifyConfigured } from "@/lib/integrations/shopify";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { BRAND_COLORS, BRAND_RULES } from "@/lib/studio/shared/brand";

export const metadata: Metadata = { title: "Asset Library" };
export const maxDuration = 300;

export default async function AssetsPage({ searchParams }: { searchParams: Promise<{ s?: string }> }) {
  const session = await getSession();
  // Full library, or media only (video editors: brand, product photos, designs — no documents).
  const full = session.access.canAnywhere("assets.read");
  if (!full && !session.access.canAnywhere("assets.read_media")) redirect("/home");
  const sections = full ? SECTIONS : SECTIONS.filter((x) => x.id !== "documents");
  const sp = await searchParams;
  const section = (["all", ...sections.map((s) => s.id)] as string[]).includes(sp.s ?? "") ? (sp.s as SectionId) : "all";
  const [assets, designs] = await Promise.all([getLibrary(), getApprovedDesigns()]);
  const canWrite = session.access.canAnywhere("assets.write");
  const canAi = session.access.canAnywhere("studio.use");

  const counts: Record<string, number> = { all: assets.length + designs.length };
  for (const s of sections) counts[s.id] = assets.filter((a) => (s.kinds as string[]).includes(a.kind)).length + (s.id === "designs" ? designs.length : 0);

  return (
    <div className="flex flex-col gap-6">
      <OpsNav active="assets" access={session.access} />
      <div className="flex flex-col gap-1.5">
        <h1 className="text-[26px] font-semibold tracking-[-0.02em]">Asset Library</h1>
        <p className="text-ink-2">
          Every approved LEAFS file in one place: logos, fonts, the brand book, product photos and approved designs.
          Files marked <span className="font-medium text-ink">AI Studio</span> are what the AI uses for logos and product accuracy.
        </p>
      </div>

      <nav aria-label="Sections" className="flex flex-wrap gap-1 border-b border-line">
        {[{ id: "all", label: "All" }, ...sections].map((s) => (
          <Link key={s.id} href={s.id === "all" ? "/assets" : `/assets?s=${s.id}`} scroll={false} aria-current={section === s.id ? "page" : undefined}
            className={`-mb-px border-b-2 px-3 py-2 text-sm ${section === s.id ? "border-brand font-medium text-ink" : "border-transparent text-ink-2 hover:text-ink"}`}>
            {s.label} <span className="text-xs text-ink-2 tabular-nums">{counts[s.id]}</span>
          </Link>
        ))}
      </nav>

      <AssetBrowser
        section={section}
        assets={assets}
        designs={designs}
        canWrite={canWrite && !isPreview}
        canAi={canAi}
        shopify={shopifyConfigured()}
      />

      {(section === "brand" || section === "all") && (
        <section className="flex flex-col gap-4 rounded-lg border border-line p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-[15px] font-semibold">Brand rules</h2>
            <span className="text-xs text-ink-2">From the LEAFS Brand Book 2026 · the AI Studio follows these</span>
          </div>
          <div className="flex flex-wrap gap-3">
            {Object.values(BRAND_COLORS).map((c) => (
              <div key={c.hex} className="flex items-center gap-2.5 rounded-md border border-line px-3 py-2">
                <span className="h-7 w-7 rounded border border-line" style={{ background: c.hex }} />
                <span className="flex flex-col text-xs"><span className="font-medium text-ink">{c.name}</span><span className="text-ink-2">{c.hex} · {c.role}</span></span>
              </div>
            ))}
          </div>
          <div className="grid gap-x-8 gap-y-4 md:grid-cols-2">
            {[...new Set(BRAND_RULES.map((r) => r.group))].map((g) => (
              <div key={g} className="flex flex-col gap-1.5">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-2">{g}</h3>
                <ul className="flex flex-col gap-1 text-sm">
                  {BRAND_RULES.filter((r) => r.group === g).map((r) => (
                    <li key={r.id} className={r.status === "missing" ? "text-ink-2" : "text-ink-body"}>
                      {r.status === "missing" ? <><span className="rounded bg-warn-bg px-1.5 py-0.5 text-[11px] font-medium text-warn-ink">Not in brand book yet</span> {r.rule}</> : r.rule}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
