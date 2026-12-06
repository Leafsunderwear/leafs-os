import Link from "next/link";
import { getCreativeType } from "@/lib/studio/shared/catalog";
import type { ApprovalStatus, JobStatus } from "@/lib/studio/shared/models";

export interface ProjectSummary {
  id: string;
  name: string;
  type: string;
  approval: ApprovalStatus;
  updatedAt: string;
  versionCount: number;
  thumbnailAssetId?: string;
  lastJobStatus?: JobStatus;
}

export function ApprovalBadge({ a }: { a: ApprovalStatus }) {
  const map: Record<ApprovalStatus, [string, string]> = {
    draft: ["", "Draft"],
    in_review: ["badge-warn", "In review"],
    approved: ["badge-green", "Approved"],
    rejected: ["badge-fail", "Rejected"],
  };
  return <span className={`badge ${map[a][0]}`}>{map[a][1]}</span>;
}

export function ProjectCard({ p }: { p: ProjectSummary }) {
  return (
    <Link href={`/studio/projects/${p.id}`} className="card card-hover proj-card">
      <div className="proj-thumb">
        {p.thumbnailAssetId ? (
           
          <img src={`/api/studio/assets/${p.thumbnailAssetId}?w=480`} alt="" />
        ) : (
          <span className="muted small">No preview</span>
        )}
      </div>
      <div className="proj-body">
        <strong style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.name}</strong>
        <span className="muted small">{getCreativeType(p.type)?.label}</span>
        <div className="row" style={{ gap: 6 }}>
          <ApprovalBadge a={p.approval} />
          <span className="badge">v{p.versionCount}</span>
          {p.lastJobStatus === "running" && <span className="badge badge-green">Running</span>}
          {p.lastJobStatus === "failed" && <span className="badge badge-fail">Last run failed</span>}
        </div>
      </div>
    </Link>
  );
}
