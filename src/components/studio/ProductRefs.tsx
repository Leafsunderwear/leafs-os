"use client";
import { useRouter } from "next/navigation";
import { Uploader } from "./Uploader";
import type { Asset } from "@/lib/studio/shared/models";

export function ProductRefs({ productId, refs }: { productId: string; refs: Asset[] }) {
  const router = useRouter();
  const archive = async (id: string) => {
    await fetch(`/api/studio/assets/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ archived: true }) });
    router.refresh();
  };
  return (
    <div className="stack">
      {refs.length > 0 ? (
        <div className="grid grid-4">
          {refs.map((r, i) => (
            <div key={r.id} className="card proj-card">
              <div className="proj-thumb"><img src={`/api/studio/assets/${r.id}?w=480`} alt="" /></div>
              <div className="proj-body">
                <div className="row between">
                  <span className="small muted">{i < 3 ? "Sent as reference" : "Not sent (max 3)"}</span>
                  <button className="btn btn-sm" onClick={() => archive(r.id)}>Remove</button>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="muted small">No reference photos yet.</p>
      )}
      <Uploader kind="product_ref" multiple extra={{ productId }} label="Add product photos" hint="Clear, well-lit photos: front, back, close-up of waistband and panel" onUploaded={() => router.refresh()} />
    </div>
  );
}
