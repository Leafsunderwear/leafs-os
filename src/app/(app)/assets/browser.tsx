"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, useTransition } from "react";
import { Download, FileText, Pencil, Search, Sparkles, Trash2, Type, Upload, X } from "lucide-react";
import { deleteAsset, importFromShopify, registerAsset, seedLibrary, setUseInAi, updateAsset, type Result } from "./actions";
import { buttonClass, cn, inputClass } from "@/components/ui/primitives";
import type { ApprovedDesign, AssetKind, LibraryAsset, SectionId } from "@/lib/assets";
import { createClient } from "@/lib/supabase/client";

// Mirrors of the server constants (this file runs in the browser).
const KIND_LABEL: Record<AssetKind, string> = {
  logo: "Logo", font: "Font", brandbook: "Brand book", product_photo: "Product photo",
  lifestyle: "Lifestyle photo", design: "Design", document: "Document", other: "Other",
};
const SECTION_KINDS: Record<Exclude<SectionId, "all">, AssetKind[]> = {
  brand: ["logo", "font", "brandbook"], products: ["product_photo", "lifestyle"], designs: ["design"], documents: ["document", "other"],
};
const PRODUCTS = [{ id: "boxer_black", label: "Boxer — Black" }, { id: "boxer_green", label: "Boxer — Green" }];
const AI_KINDS: AssetKind[] = ["logo", "font", "product_photo"];
const MAX_BYTES = 50 * 1024 * 1024;

const size = (b: number) => (b >= 1_000_000 ? `${(b / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1000))} KB`);
const isImage = (mime: string | null) => !!mime && mime.startsWith("image/");
const isVideo = (mime: string | null) => !!mime && mime.startsWith("video/");

function guessKind(file: File, section: SectionId): AssetKind {
  const n = file.name.toLowerCase();
  if (/\.(ttf|otf|woff2?)$/.test(n)) return "font";
  if (/logo/.test(n)) return "logo";
  if (/brand.?book/.test(n)) return "brandbook";
  if (section === "products") return "product_photo";
  if (section === "designs") return "design";
  if (file.type.startsWith("image/")) return section === "brand" ? "logo" : "product_photo";
  return "document";
}

export function AssetBrowser({ section, assets, designs, canWrite, canAi, shopify }: {
  section: SectionId; assets: LibraryAsset[]; designs: ApprovedDesign[]; canWrite: boolean; canAi: boolean; shopify: boolean;
}) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [msg, setMsg] = useState<Result | null>(null);
  const [pending, start] = useTransition();
  const [editing, setEditing] = useState<LibraryAsset | null>(null);
  const [uploading, setUploading] = useState(false);

  const run = (fn: () => Promise<Result>) => start(async () => { const r = await fn(); setMsg(r); router.refresh(); });

  const visible = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return assets.filter((a) => (section === "all" || SECTION_KINDS[section].includes(a.kind))
      && (!needle || `${a.title} ${a.tags.join(" ")} ${a.note ?? ""} ${KIND_LABEL[a.kind]}`.toLowerCase().includes(needle)));
  }, [assets, section, q]);
  const shownDesigns = section === "all" || section === "designs"
    ? designs.filter((d) => !q.trim() || d.title.toLowerCase().includes(q.trim().toLowerCase())) : [];

  // Products: one row per product, so it is clear which photos the AI uses for which boxer.
  const groups: { key: string; title: string; items: LibraryAsset[] }[] = section === "products"
    ? [...PRODUCTS.map((p) => ({ key: p.id, title: p.label, items: visible.filter((a) => a.product_key === p.id) })),
       { key: "none", title: "Not linked to a product", items: visible.filter((a) => !a.product_key) }].filter((g) => g.items.length)
    : [{ key: "all", title: "", items: visible }];

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-3">
        <label className="relative min-w-60 flex-1 sm:max-w-sm">
          <span className="sr-only">Search files</span>
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-2" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or tag…" className={cn(inputClass, "pl-9")} />
        </label>
        <div className="flex-1" />
        {canWrite && shopify && (section === "products" || section === "all") && (
          <button type="button" disabled={pending} onClick={() => run(importFromShopify)} className={buttonClass.secondary}>
            {pending ? "Importing…" : "Import product photos from Shopify"}
          </button>
        )}
        {canWrite && <button type="button" onClick={() => setUploading(true)} className={buttonClass.primary}><Upload size={15} />Upload</button>}
      </div>

      {msg && <p role="status" className={cn("text-sm", msg.ok ? "text-ink-2" : "text-danger")}>{msg.message}</p>}
      {uploading && <UploadPanel section={section} onClose={() => setUploading(false)} onDone={(r) => { setMsg(r); setUploading(false); router.refresh(); }} />}

      {assets.length === 0 && canWrite && (
        <div className="flex flex-col items-start gap-3 rounded-lg border border-dashed border-line-strong p-5">
          <p className="text-sm text-ink-body">The library is empty. Start with the LEAFS logos and product photos that LEAFS OS already has, then upload the rest.</p>
          <button type="button" disabled={pending} onClick={() => run(seedLibrary)} className={buttonClass.secondary}>Add LEAFS brand files</button>
        </div>
      )}

      {groups.map((g) => (
        <section key={g.key} className="flex flex-col gap-3">
          {g.title && <h2 className="text-[15px] font-semibold">{g.title} <span className="text-xs font-normal text-ink-2">{g.items.length}</span></h2>}
          <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
            {g.items.map((a) => (
              <li key={a.id} className="flex flex-col overflow-hidden rounded-lg border border-line">
                <Thumb url={a.url} mime={a.mime} kind={a.kind} title={a.title} />
                <div className="flex flex-1 flex-col gap-2 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <span className="line-clamp-2 text-sm font-medium" title={a.title}>{a.title}</span>
                    {a.use_in_ai && <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-brand-tint px-2 py-0.5 text-[11px] font-medium text-brand"><Sparkles size={11} />AI Studio</span>}
                  </div>
                  <span className="text-xs text-ink-2">
                    {KIND_LABEL[a.kind]}{a.width && a.height ? ` · ${a.width} × ${a.height}` : ""} · {size(a.bytes)}{a.source === "shopify" ? " · Shopify" : ""}
                  </span>
                  <div className="mt-auto flex items-center gap-1 pt-1">
                    {a.url && <a href={a.url} download className={buttonClass.ghost} title="Download"><Download size={15} /><span className="sr-only">Download {a.title}</span></a>}
                    {canWrite && <button type="button" onClick={() => setEditing(a)} className={buttonClass.ghost} title="Edit"><Pencil size={15} /><span className="sr-only">Edit {a.title}</span></button>}
                    {canWrite && canAi && AI_KINDS.includes(a.kind) && (
                      <button type="button" disabled={pending} onClick={() => run(() => setUseInAi(a.id, !a.use_in_ai))}
                        className={cn(buttonClass.ghost, "ml-auto text-xs")} aria-pressed={a.use_in_ai}>
                        <Sparkles size={14} />{a.use_in_ai ? "Stop using in AI" : "Use in AI Studio"}
                      </button>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}

      {shownDesigns.length > 0 && (
        <section className="flex flex-col gap-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-[15px] font-semibold">From the Creative Management <span className="text-xs font-normal text-ink-2">{shownDesigns.length}</span></h2>
            <span className="text-xs text-ink-2">Approved and live creatives appear here automatically</span>
          </div>
          <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
            {shownDesigns.map((d) => (
              <li key={d.number} className="flex flex-col overflow-hidden rounded-lg border border-line">
                <Thumb url={d.url} mime={d.mime} kind="design" title={d.title} />
                <div className="flex flex-col gap-1 p-3">
                  <Link href={`/creative/${d.number}`} className="line-clamp-2 text-sm font-medium hover:text-brand">{d.title}</Link>
                  <span className="text-xs text-ink-2">CR-{d.number} · {d.stage === "live" ? "Live" : "Approved"} · {d.format}</span>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {visible.length === 0 && shownDesigns.length === 0 && assets.length > 0 && (
        <p className="rounded-lg border border-dashed border-line-strong px-4 py-10 text-center text-sm text-ink-2">
          {q ? "Nothing matches this search." : section === "designs" ? "No approved designs yet. Creatives appear here once they are approved in the Creative Management." : "Nothing here yet."}
        </p>
      )}

      {editing && <EditDialog asset={editing} onClose={() => setEditing(null)} onDone={(r) => { setMsg(r); setEditing(null); router.refresh(); }} />}
    </div>
  );
}

function Thumb({ url, mime, kind, title }: { url: string | null; mime: string | null; kind: AssetKind; title: string }) {
  const box = "flex aspect-[4/3] items-center justify-center overflow-hidden bg-[repeating-conic-gradient(var(--bg-muted)_0%_25%,var(--bg)_0%_50%)] bg-[length:16px_16px]";
  if (url && isImage(mime)) {
    // eslint-disable-next-line @next/next/no-img-element
    return <div className={box}><img src={url} alt={title} loading="lazy" className="h-full w-full object-contain" /></div>;
  }
  if (url && isVideo(mime)) return <div className={box}><video src={url} muted playsInline preload="metadata" className="h-full w-full object-contain" /></div>;
  const Icon = kind === "font" ? Type : FileText;
  return <div className={cn(box, "text-ink-2")}><Icon size={30} strokeWidth={1.4} aria-hidden="true" /></div>;
}

function Fields({ kind, setKind, product, setProduct, logoDark, setLogoDark }: {
  kind: AssetKind; setKind: (k: AssetKind) => void; product: string; setProduct: (p: string) => void; logoDark: boolean; setLogoDark: (v: boolean) => void;
}) {
  return (
    <>
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium">Type</span>
        <select value={kind} onChange={(e) => setKind(e.target.value as AssetKind)} className={inputClass}>
          {(Object.keys(KIND_LABEL) as AssetKind[]).map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
        </select>
      </label>
      {(kind === "product_photo" || kind === "lifestyle") && (
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium">Product</span>
          <select value={product} onChange={(e) => setProduct(e.target.value)} className={inputClass}>
            <option value="">Not one product</option>
            {PRODUCTS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
          {kind === "product_photo" && <span className="text-xs text-ink-2">With a product chosen, the AI Studio uses this photo to keep that boxer accurate.</span>}
        </label>
      )}
      {kind === "logo" && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={logoDark} onChange={(e) => setLogoDark(e.target.checked)} />
          Meant for dark backgrounds (white logo)
        </label>
      )}
    </>
  );
}

function UploadPanel({ section, onClose, onDone }: { section: SectionId; onClose: () => void; onDone: (r: Result) => void }) {
  const [files, setFiles] = useState<File[]>([]);
  const [kind, setKind] = useState<AssetKind>(section === "products" ? "product_photo" : section === "designs" ? "design" : section === "documents" ? "document" : "logo");
  const [product, setProduct] = useState("");
  const [logoDark, setLogoDark] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);

  const pick = (list: FileList | null) => {
    const all = [...(list ?? [])];
    const big = all.filter((f) => f.size > MAX_BYTES);
    setError(big.length ? `${big.map((f) => f.name).join(", ")} is larger than 50 MB and was left out.` : "");
    const ok = all.filter((f) => f.size <= MAX_BYTES);
    setFiles(ok);
    if (ok[0]) setKind(guessKind(ok[0], section));
  };

  const submit = async () => {
    if (!files.length) { setError("Choose one or more files first."); return; }
    let saved = 0;
    for (const [i, f] of files.entries()) {
      setBusy(`Uploading ${i + 1} of ${files.length}…`);
      const safe = f.name.normalize("NFKD").replace(/[^\w.\-]+/g, "_").slice(-100);
      const path = `uploads/${crypto.randomUUID()}-${safe}`;
      const { error: upErr } = await createClient().storage.from("library").upload(path, f, { contentType: f.type || "application/octet-stream", upsert: false });
      if (upErr) { setError(`${f.name}: ${upErr.message}`); continue; }
      const r = await registerAsset({
        storage_path: path, title: f.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim() || f.name, kind,
        product_key: product || null, tags: kind === "logo" ? [logoDark ? "on_dark" : "on_light"] : [], mime: f.type || "application/octet-stream", bytes: f.size,
      });
      if (!r.ok) { setError(`${f.name}: ${r.message}`); continue; }
      saved++;
    }
    setBusy("");
    if (saved) onDone({ ok: true, message: `${saved} file${saved === 1 ? "" : "s"} added.` });
  };

  return (
    <div className="flex flex-col gap-4 rounded-lg border border-line bg-bg-subtle p-4">
      <div className="flex items-center justify-between">
        <span className="text-sm font-semibold">Add files</span>
        <button type="button" onClick={onClose} className={buttonClass.ghost} aria-label="Close"><X size={16} /></button>
      </div>
      <div onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); pick(e.dataTransfer.files); }}
        className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-line-strong bg-bg px-4 py-6 text-center">
        <input ref={input} type="file" multiple className="sr-only" onChange={(e) => pick(e.target.files)} />
        <button type="button" onClick={() => input.current?.click()} className={buttonClass.secondary}><Upload size={15} />Choose files</button>
        <span className="text-xs text-ink-2">{files.length ? files.map((f) => f.name).join(", ") : "or drop them here · up to 50 MB each"}</span>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Fields kind={kind} setKind={setKind} product={product} setProduct={setProduct} logoDark={logoDark} setLogoDark={setLogoDark} />
      </div>
      {error && <p className="text-sm text-danger">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onClose} className={buttonClass.ghost}>Cancel</button>
        <button type="button" disabled={!!busy || !files.length} onClick={submit} className={buttonClass.primary}>{busy || "Add to library"}</button>
      </div>
    </div>
  );
}

function EditDialog({ asset, onClose, onDone }: { asset: LibraryAsset; onClose: () => void; onDone: (r: Result) => void }) {
  const [title, setTitle] = useState(asset.title);
  const [kind, setKind] = useState<AssetKind>(asset.kind);
  const [product, setProduct] = useState(asset.product_key ?? "");
  const [logoDark, setLogoDark] = useState(asset.tags.includes("on_dark"));
  const [note, setNote] = useState(asset.note ?? "");
  const [pending, start] = useTransition();
  const [error, setError] = useState("");

  const save = () => start(async () => {
    const tags = asset.tags.filter((t) => t !== "on_dark" && t !== "on_light").concat(kind === "logo" ? [logoDark ? "on_dark" : "on_light"] : []);
    const r = await updateAsset({ id: asset.id, title, kind, product_key: product || null, tags, note: note || null });
    if (r.ok) onDone(r); else setError(r.message);
  });
  const remove = () => start(async () => {
    if (!window.confirm(`Remove "${asset.title}" from the library? The file is deleted.`)) return;
    const r = await deleteAsset(asset.id);
    if (r.ok) onDone(r); else setError(r.message);
  });

  return (
    <div role="dialog" aria-modal="true" aria-label={`Edit ${asset.title}`} className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="flex w-full max-w-md flex-col gap-4 rounded-lg border border-line bg-bg p-5 shadow-lg" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h2 className="text-[15px] font-semibold">Edit file</h2>
          <button type="button" onClick={onClose} className={buttonClass.ghost} aria-label="Close"><X size={16} /></button>
        </div>
        <label className="flex flex-col gap-1.5 text-sm"><span className="font-medium">Name</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} className={inputClass} maxLength={200} />
        </label>
        <Fields kind={kind} setKind={setKind} product={product} setProduct={setProduct} logoDark={logoDark} setLogoDark={setLogoDark} />
        <label className="flex flex-col gap-1.5 text-sm"><span className="font-medium">Note</span>
          <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} className={cn(inputClass, "h-auto py-2")} maxLength={1000} />
        </label>
        {error && <p className="text-sm text-danger">{error}</p>}
        <div className="flex items-center gap-2">
          <button type="button" disabled={pending} onClick={remove} className={buttonClass.danger}><Trash2 size={14} />Remove</button>
          <div className="flex-1" />
          <button type="button" onClick={onClose} className={buttonClass.ghost}>Cancel</button>
          <button type="button" disabled={pending} onClick={save} className={buttonClass.primary}>Save</button>
        </div>
      </div>
    </div>
  );
}
