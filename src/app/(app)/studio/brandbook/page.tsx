import { studioPage } from "@/lib/studio/server/guard";
import { requireStudio } from "@/lib/studio/server/page-guard";
import { brandSettings, read } from "@/lib/studio/server/store";
import { ClaimsEditor } from "@/components/studio/ClaimsEditor";
import { BRAND_COLORS, BRAND_RULES, BRAND_TYPOGRAPHY } from "@/lib/studio/shared/brand";
import { BRANDBOOK_VERSION } from "@/lib/studio/shared/brief";
import { BrandAssets } from "@/components/studio/BrandAssets";

export const dynamic = "force-dynamic";

async function BrandbookPageInner() {
  const assets = Object.values(read().assets).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const onLight = assets.find((a) => a.kind === "brand_logo" && a.logoVariant === "on_light");
  const onDark = assets.find((a) => a.kind === "brand_logo" && a.logoVariant === "on_dark");
  const font = assets.find((a) => a.kind === "brand_font");
  const groups = [...new Set(BRAND_RULES.map((r) => r.group))];
  const confirmed = BRAND_RULES.filter((r) => r.status === "confirmed").length;
  const missing = BRAND_RULES.filter((r) => r.status === "missing").length;
  return (
    <div className="page stack-lg">
      <div className="hero">
        <div className="stack" style={{ gap: 8 }}>
          <h1>Brandbook</h1>
          <p className="muted">Source: LEAFS Underwear Brand Book 2026 · version {BRANDBOOK_VERSION} · {confirmed} confirmed rules · {missing} not yet defined</p>
        </div>
      </div>

      <div className="stack">
        <h2>Brand assets</h2>
        <p className="muted small">The studio places these files exactly as uploaded — the logo is never redrawn, stretched or recolored.</p>
        <BrandAssets onLight={onLight} onDark={onDark} font={font} />
      </div>

      <div className="stack">
        <h2>Approved claims</h2>
        <ClaimsEditor initial={brandSettings().approvedClaims} />
      </div>

      <div className="stack">
        <h2>Colors</h2>
        <div className="grid grid-3">
          {Object.values(BRAND_COLORS).map((c) => (
            <div key={c.hex} className="stack" style={{ gap: 6 }}>
              <div className="swatch" style={{ background: c.hex }} />
              <strong>{c.name}</strong>
              <span className="muted small">{c.hex.toUpperCase()} · {c.role}</span>
            </div>
          ))}
        </div>
        <p className="muted small">Typography: {BRAND_TYPOGRAPHY.family} — {BRAND_TYPOGRAPHY.weights.join(", ")}</p>
      </div>

      <div className="stack">
        <h2>Rules</h2>
        <table className="table">
          <thead><tr><th style={{ width: 140 }}>Group</th><th>Rule</th><th style={{ width: 120 }}>Status</th><th style={{ width: 120 }}>Source</th></tr></thead>
          <tbody>
            {groups.flatMap((g) =>
              BRAND_RULES.filter((r) => r.group === g).map((r, i) => (
                <tr key={r.id}>
                  <td className="muted">{i === 0 ? g : ""}</td>
                  <td>{r.rule}</td>
                  <td>{r.status === "confirmed" ? <span className="badge badge-green">Confirmed</span> : <span className="badge badge-warn">Not defined yet</span>}</td>
                  <td className="muted small">{r.source}</td>
                </tr>
              )),
            )}
          </tbody>
        </table>
        <p className="muted small">“Not defined yet” items are never invented by the studio. Update the brandbook and these rules when they are decided.</p>
      </div>
    </div>
  );
}

export default async function BrandbookPage() {
  const blocked = await requireStudio();
  if (blocked) return blocked;
  return studioPage({}, async () => BrandbookPageInner());
}
