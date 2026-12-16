import { studioPage } from "@/lib/studio/server/guard";
import { requireStudio } from "@/lib/studio/server/page-guard";
import Link from "next/link";
import { read } from "@/lib/studio/server/store";
import { falConfigured } from "@/lib/studio/server/providers/fal";
import { claudeConfigured } from "@/lib/studio/server/providers/claude";
import { ProjectCard, type ProjectSummary } from "@/components/studio/ProjectCard";
import { TaskTiles } from "@/components/studio/TaskTiles";

export const dynamic = "force-dynamic";

async function DashboardInner() {
  const db = read();
  const projects: ProjectSummary[] = Object.values(db.projects)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 8)
    .map((p) => {
      const versions = Object.values(db.versions).filter((v) => v.projectId === p.id).sort((a, b) => b.number - a.number);
      const job = Object.values(db.jobs).filter((j) => j.projectId === p.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
      return { id: p.id, name: p.name, type: p.brief.creative_type, approval: p.approval, updatedAt: p.updatedAt, versionCount: versions.length, thumbnailAssetId: versions[0]?.selectedAssetId ?? p.brief.source_asset_ids[0], lastJobStatus: job?.status };
    });
  const assets = Object.values(db.assets);
  const setup = [
    { ok: assets.some((a) => a.kind === "brand_logo" && !a.archived), label: "Logo files in the Asset Library", href: "/assets?s=brand" },
    { ok: assets.some((a) => a.kind === "brand_font" && !a.archived), label: "Mont font in the Asset Library", href: "/assets?s=brand" },
    { ok: falConfigured(), label: "Connect fal.ai (AI image models)", href: "/studio/settings" },
    { ok: claudeConfigured(), label: "Connect Claude API (planning & checks)", href: "/studio/settings" },
  ];

  return (
    <div className="page stack-lg">
      <div className="hero">
        <div className="stack" style={{ gap: 8 }}>
          <span className="muted small" style={{ letterSpacing: ".06em", textTransform: "uppercase", fontWeight: 600 }}>The Unseen Standard®</span>
          <h1>What do you want to make?</h1>
          <p className="muted">Pick what you want to make. Logos and product photos come from the Asset Library automatically.</p>
        </div>
        <Link href="/studio/create" className="muted small">Advanced options →</Link>
      </div>

      <ol className="grid grid-cols-1 gap-3 sm:grid-cols-3" aria-label="How it works">
        {[
          ["1", "Pick what to make", "An ad, a product photo, a new background — or start from scratch."],
          ["2", "Describe it", "Add a reference or a product. Nano Banana 3 makes the images; Claude checks them against the brand rules."],
          ["3", "Review and send", "Compare versions, ask for changes, then send the best one to Creative Management for approval."],
        ].map(([n, t, d]) => (
          <li key={n} className="card row" style={{ gap: 12, alignItems: "flex-start" }}>
            <span style={{ width: 26, height: 26, borderRadius: 999, background: "var(--color-brand)", color: "var(--color-on-brand)", display: "inline-flex", alignItems: "center", justifyContent: "center", fontWeight: 600, fontSize: 13, flexShrink: 0 }}>{n}</span>
            <span className="stack" style={{ gap: 2 }}><strong style={{ fontSize: 14 }}>{t}</strong><span className="muted small">{d}</span></span>
          </li>
        ))}
      </ol>

      <TaskTiles />

      {setup.some((s) => !s.ok) && (
        <div className="card">
          <div className="row between" style={{ marginBottom: 12 }}>
            <h2>Setup</h2>
            <span className="muted small">{setup.filter((s) => s.ok).length} / {setup.length} done</span>
          </div>
          <div className="grid grid-4">
            {setup.map((s) => (
              <Link key={s.label} href={s.href} className="row" style={{ gap: 8 }}>
                <span className={`dot ${s.ok ? "on" : "off"}`} />
                <span className={s.ok ? "muted" : ""}>{s.label}</span>
              </Link>
            ))}
          </div>
          <p className="muted small" style={{ marginTop: 12 }}>
            Logos and the font come from the Asset Library (mark them &ldquo;Use in AI Studio&rdquo;). Product photos in Assets are used automatically.
          </p>
        </div>
      )}

      <div className="stack">
        <div className="row between">
          <h2>Recent creatives</h2>
          <span className="row" style={{ gap: 12 }}>
            <span className="muted small">Every project, version and image is saved in LEAFS OS.</span>
            <Link href="/studio/history" className="muted small">View all →</Link>
          </span>
        </div>
        {projects.length === 0 ? (
          <div className="card muted">No creatives yet. Pick a task above to start.</div>
        ) : (
          <div className="grid grid-4">{projects.map((p) => <ProjectCard key={p.id} p={p} />)}</div>
        )}
      </div>

    </div>
  );
}

export default async function Dashboard() {
  const blocked = await requireStudio();
  if (blocked) return blocked;
  return studioPage({ allProjects: true }, async () => DashboardInner());
}
