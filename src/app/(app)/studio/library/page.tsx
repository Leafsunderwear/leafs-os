import { studioPage } from "@/lib/studio/server/guard";
import { requireStudio } from "@/lib/studio/server/page-guard";
import Link from "next/link";
import { read } from "@/lib/studio/server/store";
import type { AssetKind } from "@/lib/studio/shared/models";

export const dynamic = "force-dynamic";

const FILTERS: { id: AssetKind | "all"; label: string }[] = [
  { id: "all", label: "All" },
  { id: "upload", label: "Originals" },
  { id: "output", label: "Generated" },
  { id: "brand_logo", label: "Brand" },
];

async function LibraryPageInner({ searchParams }: { searchParams: Promise<{ kind?: string; q?: string }> }) {
  const { kind = "all", q = "" } = await searchParams;
  const db = read();
  const assets = Object.values(db.assets)
    .filter((a) => ["upload", "output", "brand_logo"].includes(a.kind))
    .filter((a) => kind === "all" || a.kind === kind)
    .filter((a) => !q || a.filename.toLowerCase().includes(q.toLowerCase()) || (a.projectId && db.projects[a.projectId]?.name.toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return (
    <div className="page stack-lg">
      <div className="hero">
        <div className="stack" style={{ gap: 8 }}>
          <h1>Asset Library</h1>
          <p className="muted">Originals are never modified. Every generated file keeps a link to its source.</p>
        </div>
      </div>
      <form className="row wrap">
        <div className="seg" style={{ width: 360 }}>
          {FILTERS.map((f) => (
            <Link key={f.id} href={`/studio/library?kind=${f.id}${q ? `&q=${encodeURIComponent(q)}` : ""}`} style={{ textAlign: "center" }}>
              <button type="button" className={kind === f.id ? "on" : ""} style={{ width: "100%" }}>{f.label}</button>
            </Link>
          ))}
        </div>
        <input type="hidden" name="kind" value={kind} />
        <input className="input" name="q" defaultValue={q} placeholder="Search file or project…" style={{ maxWidth: 280 }} />
      </form>
      {assets.length === 0 ? (
        <div className="card muted">Nothing here yet.</div>
      ) : (
        <div className="grid grid-4">
          {assets.map((a) => {
            const p = a.projectId ? db.projects[a.projectId] : undefined;
            return (
              <div key={a.id} className="card proj-card">
                <div className="proj-thumb"><img src={`/api/studio/assets/${a.id}?w=480`} alt="" style={{ objectFit: "contain" }} /></div>
                <div className="proj-body">
                  <strong className="small" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{a.filename}</strong>
                  <span className="muted small">{a.width} × {a.height} · {(a.bytes / 1024).toFixed(0)} KB</span>
                  <div className="row between">
                    <span className={`badge ${a.kind === "output" ? "badge-green" : ""}`}>{a.kind === "upload" ? "Original" : a.kind === "output" ? "Generated" : "Brand"}</span>
                    <div className="row" style={{ gap: 6 }}>
                      {p && <Link className="small" href={`/studio/projects/${p.id}`} style={{ color: "var(--green)", fontWeight: 600 }}>Project</Link>}
                      <a className="small" href={`/api/studio/assets/${a.id}?download=1`} style={{ fontWeight: 600 }}>Download</a>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default async function LibraryPage(props: { searchParams: Promise<{ kind?: string; q?: string }> }) {
  const blocked = await requireStudio();
  if (blocked) return blocked;
  return studioPage({ library: true, allProjects: true }, async () => LibraryPageInner(props));
}
