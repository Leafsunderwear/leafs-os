import { studioPage } from "@/lib/studio/server/guard";
import { requireStudio } from "@/lib/studio/server/page-guard";
import Link from "next/link";
import { read } from "@/lib/studio/server/store";
import { getCreativeType, getOperation } from "@/lib/studio/shared/catalog";
import { ApprovalBadge } from "@/components/studio/ProjectCard";

export const dynamic = "force-dynamic";

async function HistoryPageInner() {
  const db = read();
  const projects = Object.values(db.projects).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return (
    <div className="page stack-lg">
      <div className="hero">
        <div className="stack" style={{ gap: 8 }}>
          <h1>Creative History</h1>
          <p className="muted">All creatives, versions and approval status.</p>
        </div>
        <Link href="/studio/create" className="btn btn-primary">+ Create New Creative</Link>
      </div>
      {projects.length === 0 ? (
        <div className="card muted">No creatives yet.</div>
      ) : (
        <table className="table">
          <thead><tr><th style={{ width: 72 }}></th><th>Creative</th><th>Type</th><th>Versions</th><th>Status</th><th>Updated</th></tr></thead>
          <tbody>
            {projects.map((p) => {
              const versions = Object.values(db.versions).filter((v) => v.projectId === p.id).sort((a, b) => b.number - a.number);
              const jobs = Object.values(db.jobs).filter((j) => j.projectId === p.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
              const thumb = versions[0]?.selectedAssetId ?? p.brief.source_asset_ids[0];
              return (
                <tr key={p.id}>
                  <td>{thumb && <div className="thumb" style={{ width: 56, height: 56 }}><img src={`/api/studio/assets/${thumb}?w=120`} alt="" /></div>}</td>
                  <td><Link href={`/studio/projects/${p.id}`} style={{ fontWeight: 600 }}>{p.name}</Link><div className="muted small">{jobs.map((j) => getOperation(j.brief.editing_operation).label).reverse().join(" → ")}</div></td>
                  <td className="muted">{getCreativeType(p.brief.creative_type)?.label}</td>
                  <td>{versions.length}</td>
                  <td><div className="row" style={{ gap: 6 }}><ApprovalBadge a={p.approval} />{jobs[0]?.status === "failed" && <span className="badge badge-fail">Last run failed</span>}</div></td>
                  <td className="muted small">{new Date(p.updatedAt).toLocaleString("nl-NL")}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
}

export default async function HistoryPage() {
  const blocked = await requireStudio();
  if (blocked) return blocked;
  return studioPage({ allProjects: true }, async () => HistoryPageInner());
}
