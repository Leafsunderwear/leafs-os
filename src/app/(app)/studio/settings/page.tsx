import { falConfigured } from "@/lib/studio/server/providers/fal";
import { claudeConfigured } from "@/lib/studio/server/providers/claude";
import { FAL_MODELS, CLAUDE_MODEL } from "@/lib/studio/server/providers/models";
import { requireStudio } from "@/lib/studio/server/page-guard";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const blocked = await requireStudio();
  if (blocked) return blocked;
  const rows = [
    { name: "fal.ai — image models", ok: falConfigured(), env: "FAL_KEY", use: "Background removal, inpainting (add/remove/replace), outpainting, relight, upscale, generation" },
    { name: "Claude API — creative director", ok: claudeConfigured(), env: "ANTHROPIC_API_KEY", use: `Image analysis, model prompts, copy/brand checks (${CLAUDE_MODEL})` },
  ];
  return (
    <div className="page stack-lg">
      <div className="hero">
        <div className="stack" style={{ gap: 8 }}>
          <h1>Settings</h1>
          <p className="muted">Connections and production engines.</p>
        </div>
      </div>
      <div className="stack">
        <h2>Connections</h2>
        <table className="table">
          <thead><tr><th>Service</th><th>Status</th><th>Used for</th><th>Variable</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.env}>
                <td style={{ fontWeight: 600 }}>{r.name}</td>
                <td>{r.ok ? <span className="badge badge-green">Connected</span> : <span className="badge badge-fail">Not connected</span>}</td>
                <td className="muted">{r.use}</td>
                <td><code>{r.env}</code></td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="card small" style={{ lineHeight: 1.7 }}>
          <strong>How to connect</strong>
          <ol style={{ margin: "6px 0 0", paddingLeft: 18 }}>
            <li>Open Vercel → project <code>leafs-os</code> → Settings → Environment Variables.</li>
            <li>Add <code>FAL_KEY</code> and <code>ANTHROPIC_API_KEY</code> (Production and Preview).</li>
            <li>Redeploy (Deployments → ⋯ → Redeploy). The status here turns green.</li>
          </ol>
          <p className="muted" style={{ marginTop: 8 }}>Keys are only used on the server and never reach the browser. Without them, exact operations still work; AI steps stop with a clear message and generate nothing.</p>
        </div>
      </div>
      <div className="stack">
        <h2>Model routing</h2>
        <table className="table">
          <thead><tr><th>Task</th><th>Model</th></tr></thead>
          <tbody>
            <tr><td>Background removal / product cutout</td><td><code>{FAL_MODELS.backgroundRemoval.id}</code></td></tr>
            <tr><td>Masked edits &amp; outpainting</td><td><code>{FAL_MODELS.inpaint.id}</code></td></tr>
            <tr><td>Instruction edits &amp; new backgrounds (Nano Banana 3)</td><td><code>{FAL_MODELS.edit.id}</code> → fallback <code>{FAL_MODELS.previousEdit.id}</code></td></tr>
            <tr><td>Generate new images (Nano Banana 3)</td><td><code>{FAL_MODELS.generate.id}</code> → fallback <code>{FAL_MODELS.previousGenerate.id}</code></td></tr>
            <tr><td>Upscale</td><td><code>{FAL_MODELS.upscale.id}</code></td></tr>
            <tr><td>Resize, crop, colors, text, logo, export, QA</td><td>Built-in (sharp) — exact, no API</td></tr>
          </tbody>
        </table>
        <p className="muted small">Models are set in <code>src/lib/studio/server/providers/models.ts</code>.</p>
      </div>
      <div className="stack">
        <h2>Storage</h2>
        <p className="muted small">Files are stored in the private Supabase bucket <code>studio</code> (max 50 MB per file); projects, versions and history in the LEAFS OS database. Nothing is ever deleted.</p>
      </div>
    </div>
  );
}
