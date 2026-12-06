import { studioPage } from "@/lib/studio/server/guard";
import { requireStudio } from "@/lib/studio/server/page-guard";
import { read } from "@/lib/studio/server/store";
import { PRODUCTS } from "@/lib/studio/shared/catalog";
import { ProductRefs } from "@/components/studio/ProductRefs";

export const dynamic = "force-dynamic";

async function ProductsPageInner() {
  const assets = Object.values(read().assets).filter((a) => a.kind === "product_ref" && !a.archived);
  return (
    <div className="page stack-lg">
      <div className="hero">
        <div className="stack" style={{ gap: 8 }}>
          <h1>Products</h1>
          <p className="muted">Approved reference photos per product. When you select a product in a creative, the newest 3 photos are sent to the AI model so the boxer stays accurate.</p>
        </div>
      </div>
      {PRODUCTS.map((p) => {
        const refs = assets.filter((a) => a.productIds?.includes(p.id)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        return (
          <div key={p.id} className="stack">
            <div className="row between">
              <h2>{p.label}</h2>
              <span className="muted small">{p.note}</span>
            </div>
            <ProductRefs productId={p.id} refs={refs} />
          </div>
        );
      })}
    </div>
  );
}

export default async function ProductsPage() {
  const blocked = await requireStudio();
  if (blocked) return blocked;
  return studioPage({}, async () => ProductsPageInner());
}
