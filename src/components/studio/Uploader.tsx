"use client";
import { useRef, useState } from "react";
import type { Asset, AssetKind } from "@/lib/studio/shared/models";
import { createClient } from "@/lib/supabase/client";

/**
 * Uploads straight to the private studio bucket (so large photos are not limited by the server's
 * request size), then asks the server to validate, convert and register the file.
 */
export async function uploadFile(file: File | Blob, kind: AssetKind, extra: Record<string, string> = {}, name?: string): Promise<Asset> {
  const fileName = name ?? (file as File).name ?? "upload.png";
  if (file.size > 50 * 1024 * 1024) throw new Error("File is larger than 50 MB");
  const safe = fileName.normalize("NFKD").replace(/[^\w.\-]+/g, "_").slice(-120) || "upload";
  const path = `uploads/${crypto.randomUUID()}-${safe}`;
  const { error } = await createClient().storage.from("studio").upload(path, file, { contentType: file.type || undefined, upsert: false });
  if (error) throw new Error(`Upload failed: ${error.message}`);
  const r = await fetch("/api/studio/assets", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ path, name: fileName, type: file.type, kind, ...extra }),
  });
  // A server error page is HTML, not JSON: show a readable message instead of a parse error.
  const j = (await r.json().catch(() => ({ error: `The server could not process the upload (${r.status}). Try again.` }))) as Asset & { error?: string };
  if (!r.ok || j.error) throw new Error(j.error || "Upload failed");
  return j as Asset;
}

export function Uploader({
  onUploaded,
  multiple = false,
  kind = "upload",
  accept = "image/jpeg,image/png,image/webp,image/heic,image/heif,image/svg+xml,.heic",
  label = "Drop an image or click to upload",
  hint = "JPG, PNG, WebP, HEIC, SVG · max 50 MB",
  extra,
}: {
  onUploaded: (a: Asset) => void;
  multiple?: boolean;
  kind?: AssetKind;
  accept?: string;
  label?: string;
  hint?: string;
  extra?: Record<string, string>;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string>();

  const handle = async (files: FileList | null) => {
    if (!files?.length) return;
    setErr(undefined);
    setBusy(true);
    try {
      for (const f of Array.from(files).slice(0, multiple ? 10 : 1)) onUploaded(await uploadFile(f, kind, extra));
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };

  return (
    <div>
      <div
        className={`drop ${over ? "over" : ""}`}
        onClick={() => input.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          handle(e.dataTransfer.files);
        }}
      >
        <div style={{ fontWeight: 600 }}>{busy ? "Uploading…" : label}</div>
        <div className="muted small">{hint}</div>
        <input ref={input} type="file" hidden accept={accept} multiple={multiple} onChange={(e) => handle(e.target.files)} />
      </div>
      {err && <div className="field-error" style={{ marginTop: 6 }}>{err}</div>}
    </div>
  );
}
