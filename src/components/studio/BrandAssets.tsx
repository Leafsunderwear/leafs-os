"use client";
import { useRouter } from "next/navigation";
import { Uploader } from "./Uploader";
import type { Asset } from "@/lib/studio/shared/models";

export function BrandAssets({ onLight, onDark, font }: { onLight?: Asset; onDark?: Asset; font?: Asset }) {
  const router = useRouter();
  const refresh = () => router.refresh();
  return (
    <div className="grid grid-3">
      <div className="card stack">
        <strong>Logo — black (for light backgrounds)</strong>
        <div className="proj-thumb" style={{ background: "#fff", border: "1px solid var(--grey-100)", borderRadius: 8, aspectRatio: "3/1" }}>
          {onLight ? <img src={`/api/studio/assets/${onLight.id}?w=600`} alt="" style={{ objectFit: "contain", padding: 16 }} /> : <span className="muted small">Not uploaded</span>}
        </div>
        <Uploader kind="brand_logo" extra={{ logoVariant: "on_light" }} accept="image/svg+xml,image/png" label={onLight ? "Replace" : "Upload SVG or transparent PNG"} hint="Official file only" onUploaded={refresh} />
      </div>
      <div className="card stack">
        <strong>Logo — white (for dark / green backgrounds)</strong>
        <div className="proj-thumb" style={{ background: "#005c28", borderRadius: 8, aspectRatio: "3/1" }}>
          {onDark ? <img src={`/api/studio/assets/${onDark.id}?w=600`} alt="" style={{ objectFit: "contain", padding: 16 }} /> : <span className="small" style={{ color: "#fff", opacity: 0.7 }}>Not uploaded</span>}
        </div>
        <Uploader kind="brand_logo" extra={{ logoVariant: "on_dark" }} accept="image/svg+xml,image/png" label={onDark ? "Replace" : "Upload SVG or transparent PNG"} hint="Official file only" onUploaded={refresh} />
      </div>
      <div className="card stack">
        <strong>Typography — Mont</strong>
        <div className="proj-thumb" style={{ borderRadius: 8, aspectRatio: "3/1", fontFamily: "Mont", fontSize: 28, fontWeight: 700 }}>
          {font ? "The Unseen Standard" : <span className="muted small" style={{ fontFamily: "inherit" }}>Manrope is built in (default for images). Upload Mont for images in the website font — until then Montserrat stands in</span>}
        </div>
        <Uploader kind="brand_font" accept=".ttf,.otf" label={font ? "Replace font" : "Upload Mont (.ttf / .otf)"} hint="Used for headlines & CTA in images" onUploaded={refresh} />
      </div>
    </div>
  );
}
