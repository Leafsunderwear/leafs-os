import { requireStudio } from "@/lib/studio/server/page-guard";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AVAILABILITY_LABEL, CATEGORIES, CREATIVE_TYPES } from "@/lib/studio/shared/catalog";

const TITLE: Record<string, string> = { photo: "Photo Editing Studio", website: "Website Image Studio", video: "Video Editing Studio", ads: "Ad Creative Studio", email: "Email Creative Studio", social: "Social Media Studio", design: "Design Studio", generation: "Image Generation" };

const INTRO: Record<string, string> = {
  photo: "Edit existing photos precisely — the product stays untouched — or generate new product images.",
  website: "Hero images, product page and collection imagery, with exact desktop and mobile sizes and web-optimized export.",
  video: "AI-assisted video editing (trim, subtitles, hooks, reframing) is planned for Phase 4.",
  ads: "Edit and resize ad creatives now. Template-based static ads with headline and CTA arrive in Phase 3.",
  email: "Edit and resize email images now. Branded header/banner templates arrive in Phase 3.",
  social: "Posts and stories in the right formats. Carousels and campaigns follow in later phases.",
  design: "Banners, text on designs, resizing and design variations.",
};

export default async function StudioPage({ params }: { params: Promise<{ slug: string }> }) {
  const blocked = await requireStudio();
  if (blocked) return blocked;
  const { slug } = await params;
  const cat = CATEGORIES.find((c) => c.id === slug);
  if (!cat) notFound();
  const cats = slug === "photo" ? ["photo", "generation"] : [slug];
  const types = CREATIVE_TYPES.filter((t) => cats.includes(t.category));
  return (
    <div className="page stack-lg">
      <div className="hero">
        <div className="stack" style={{ gap: 8 }}>
          <h1>{TITLE[slug]}</h1>
          <p className="muted">{INTRO[slug]}</p>
        </div>
        <Link href={`/studio/create?category=${slug}`} className="btn btn-primary btn-lg">+ New in this studio</Link>
      </div>
      <div className="grid grid-3">
        {types.map((t) =>
          t.availability === "available" ? (
            <Link key={t.id} href={`/studio/create?type=${t.id}&category=${slug}`} className="card card-hover stack" style={{ gap: 6 }}>
              <strong>{t.label}</strong>
              <span className="muted small">{t.modes.map((m) => (m === "create_new" ? "Create" : m === "edit_existing" ? "Edit" : "Variations")).join(" · ")}</span>
            </Link>
          ) : (
            <div key={t.id} className="card stack" style={{ gap: 6, opacity: 0.55 }}>
              <strong>{t.label}</strong>
              <span className="badge" style={{ alignSelf: "flex-start" }}>{AVAILABILITY_LABEL[t.availability]}</span>
            </div>
          ),
        )}
      </div>
    </div>
  );
}
