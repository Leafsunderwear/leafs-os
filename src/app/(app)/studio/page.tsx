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
    { ok: assets.some((a) => a.kind === "brand_logo"), label: "Upload official logo files", href: "/brandbook" },
    { ok: assets.some((a) => a.kind === "brand_font"), label: "Upload Mont font", href: "/brandbook" },
    { ok: falConfigured(), label: "Connect fal.ai (AI image models)", href: "/settings" },
    { ok: claudeConfigured(), label: "Connect Claude API (planning & checks)", href: "/settings" },
  ];

  return (
    <div className="page stack-lg">
      <div className="hero">
        <div className="stack" style={{ gap: 8 }}>
          <span className="muted small" style={{ letterSpacing: ".06em", textTransform: "uppercase", fontWeight: 600 }}>The Unseen Standard®</span>
          <h1>What do you want to make?</h1>
          <p className="muted">Pick a task, upload or choose a product, describe it — done.</p>
        </div>
        <Link href="/studio/create" className="btn">All options</Link>
      </div>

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
            Exact operations (resize, reframe, color/light sliders, text, logo, export) work now. AI edits need the fal.ai key.
          </p>
        </div>
      )}

      <div className="stack">
        <div className="row between">
          <h2>Recent creatives</h2>
          <Link href="/studio/history" className="muted small">View all →</Link>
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
