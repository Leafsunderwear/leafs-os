"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Upload } from "lucide-react";
import { addVersion } from "../actions";
import { buttonClass, cn, inputClass } from "@/components/ui/primitives";
import { createClient } from "@/lib/supabase/client";

const MAX_BYTES = 50 * 1024 * 1024; // Supabase free plan: 50 MB per file
const ACCEPT = "video/mp4,video/quicktime,video/webm,image/jpeg,image/png,image/webp,image/gif,application/pdf";

/** Upload a new version straight to private storage, or register a link for files above 50 MB. */
export function VersionUpload({ creativeId, number, nextVersion, preview }: { creativeId: string; number: number; nextVersion: number; preview: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"file" | "link">("file");
  const [file, setFile] = useState<File | null>(null);
  const [link, setLink] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<"" | "uploading" | "saving">("");
  const [message, setMessage] = useState("");
  const input = useRef<HTMLInputElement>(null);

  const pick = (f: File | null) => {
    setMessage("");
    if (f && f.size > MAX_BYTES) {
      setFile(null);
      setMessage(`This file is ${(f.size / 1_000_000).toFixed(0)} MB. Uploads are limited to 50 MB for now: export a smaller preview, or paste a Google Drive or Dropbox link instead.`);
      setMode("link");
      return;
    }
    setFile(f);
  };

  const submit = async () => {
    setMessage("");
    if (preview) { setMessage("Preview mode: nothing is uploaded."); return; }
    if (mode === "file") {
      if (!file) { setMessage("Choose a file first."); return; }
      setBusy("uploading");
      const safe = file.name.normalize("NFKD").replace(/[^\w.\-]+/g, "_").slice(-120);
      const path = `${creativeId}/${crypto.randomUUID()}-${safe}`;
      const { error } = await createClient().storage.from("creatives").upload(path, file, { contentType: file.type, upsert: false });
      if (error) { setBusy(""); setMessage(`Upload failed: ${error.message}`); return; }
      setBusy("saving");
      const r = await addVersion(number, { creative_id: creativeId, storage_path: path, external_url: null, file_name: file.name, mime_type: file.type || null, size_bytes: file.size, note });
      setBusy("");
      if (!r.ok) { setMessage(r.message); return; }
    } else {
      setBusy("saving");
      const r = await addVersion(number, { creative_id: creativeId, storage_path: null, external_url: link.trim(), file_name: null, mime_type: null, size_bytes: null, note });
      setBusy("");
      if (!r.ok) { setMessage(r.message); return; }
    }
    setOpen(false); setFile(null); setLink(""); setNote("");
    router.refresh();
  };

  if (!open) {
    return <button type="button" onClick={() => setOpen(true)} className={buttonClass.secondary}><Upload size={14} />Upload v{nextVersion}</button>;
  }
  return (
    <div className="flex w-full flex-col gap-3 rounded-lg border border-line bg-bg-subtle p-4">
      <div className="flex items-center justify-between">
        <span className="text-sm font-semibold">New version · v{nextVersion}</span>
        <div className="flex rounded-md border border-line bg-bg p-0.5 text-xs">
          {(["file", "link"] as const).map((m) => (
            <button key={m} type="button" onClick={() => setMode(m)} aria-pressed={mode === m}
              className={cn("rounded px-2.5 py-1", mode === m ? "bg-bg-muted font-medium" : "text-ink-2")}>{m === "file" ? "Upload file" : "Paste link"}</button>
          ))}
        </div>
      </div>
      {mode === "file" ? (
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => { e.preventDefault(); pick(e.dataTransfer.files[0] ?? null); }}
          className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-line-strong bg-bg px-4 py-6 text-center"
        >
          <input ref={input} type="file" accept={ACCEPT} className="sr-only" onChange={(e) => pick(e.target.files?.[0] ?? null)} />
          {file ? (
            <span className="text-sm"><span className="font-medium">{file.name}</span> · {(file.size / 1_000_000).toFixed(1)} MB</span>
          ) : (
            <span className="text-sm text-ink-2">Drop a video, image or PDF here (max 50 MB)</span>
          )}
          <button type="button" onClick={() => input.current?.click()} className="text-sm font-medium text-brand hover:underline">{file ? "Choose another file" : "Choose file"}</button>
        </div>
      ) : (
        <input value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://drive.google.com/…" className={cn(inputClass, "bg-bg")} aria-label="Link to the file" />
      )}
      <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={2000} placeholder="What changed in this version? (optional)"
        className={cn(inputClass, "h-auto bg-bg py-2")} aria-label="Version note" />
      {message && <p role="alert" className="text-sm text-danger">{message}</p>}
      <div className="flex gap-2">
        <button type="button" onClick={submit} disabled={!!busy} className={buttonClass.primary}>
          {busy === "uploading" ? "Uploading…" : busy === "saving" ? "Saving…" : `Add v${nextVersion} for review`}
        </button>
        <button type="button" onClick={() => setOpen(false)} disabled={!!busy} className={buttonClass.ghost}>Cancel</button>
      </div>
    </div>
  );
}
