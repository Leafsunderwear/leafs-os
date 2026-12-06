"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { Check, ExternalLink, MapPin, RotateCcw } from "lucide-react";
import { addCreativeComment, resolveCreativeComment, reviewVersion } from "../actions";
import { VersionUpload } from "./upload";
import { personName } from "@/components/people";
import { Avatar, buttonClass, cn, relativeTime } from "@/components/ui/primitives";
import { REVIEW_LABEL, fileSize, timecode } from "@/lib/creative-meta";
import type { CreativeComment, CreativeVersion } from "@/lib/types";

const REVIEW_STYLE = {
  pending: "bg-[#f1e9f8] text-[#6b3a99] [[data-theme=dark]_&]:bg-[#2a1d36] [[data-theme=dark]_&]:text-[#c9a6ea]",
  approved: "bg-brand-tint text-brand",
  changes_requested: "bg-warn-bg text-warn-ink",
};

/**
 * Frame.io-style review: pick a version, play it, pause and comment at that moment (videos)
 * or click to pin a comment on the image (stills). Comments seek the player when clicked.
 */
export function Review({ creativeId, number, versions, comments, canWrite, canApprove, preview }: {
  creativeId: string; number: number; versions: CreativeVersion[]; comments: CreativeComment[];
  canWrite: boolean; canApprove: boolean; preview: boolean;
}) {
  const router = useRouter();
  const [versionId, setVersionId] = useState(versions[0]?.id ?? null);
  const v = versions.find((x) => x.id === versionId) ?? null;
  const video = useRef<HTMLVideoElement>(null);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(v?.id === "v2" && preview ? 20 : 0);
  const [body, setBody] = useState("");
  const [atTime, setAtTime] = useState(true);
  const [pin, setPin] = useState<{ x: number; y: number } | null>(null);
  const [showResolved, setShowResolved] = useState(false);
  const [active, setActive] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [pending, start] = useTransition();

  useEffect(() => { setPin(null); setTime(0); setActive(null); }, [versionId]);

  const kind: "video" | "image" | "pdf" | "link" | "none" = !v ? "none"
    : v.mime_type?.startsWith("video/") ? "video" : v.mime_type?.startsWith("image/") ? "image"
    : v.mime_type === "application/pdf" ? "pdf" : "link";

  const mine = useMemo(() => comments
    .filter((c) => c.version_id === versionId)
    .sort((a, b) => (a.timecode ?? 1e9) - (b.timecode ?? 1e9) || a.created_at.localeCompare(b.created_at)), [comments, versionId]);
  const shown = mine.filter((c) => showResolved || !c.resolved_at);
  const open = mine.filter((c) => !c.resolved_at).length;

  const seek = (c: CreativeComment) => {
    setActive(c.id);
    if (c.timecode !== null && video.current) { video.current.currentTime = c.timecode; video.current.pause(); }
  };

  const send = () => start(async () => {
    if (!v) return;
    const tc = kind === "video" && atTime ? (video.current?.currentTime ?? time) : null;
    const r = await addCreativeComment(number, {
      creative_id: creativeId, version_id: v.id, body, timecode: tc,
      pos_x: kind === "image" && pin ? pin.x : null, pos_y: kind === "image" && pin ? pin.y : null,
    });
    setMessage(r.ok ? "" : r.message);
    if (r.ok) { setBody(""); setPin(null); router.refresh(); }
  });

  const decide = (d: "approved" | "changes_requested" | "pending") => start(async () => {
    if (!v) return;
    const r = await reviewVersion(v.id, number, d);
    setMessage(r.ok ? "" : r.message);
    if (r.ok) router.refresh();
  });

  return (
    <section aria-label="Review" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {versions.map((x) => (
            <button key={x.id} type="button" onClick={() => setVersionId(x.id)} aria-pressed={x.id === versionId}
              className={cn("flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-sm", x.id === versionId ? "border-ink bg-bg font-medium" : "border-line text-ink-2 hover:text-ink")}>
              v{x.version}
              <span className={cn("h-1.5 w-1.5 rounded-full", x.review_status === "approved" ? "bg-brand" : x.review_status === "changes_requested" ? "bg-[#b37a00]" : "bg-[#8a4fbf]")} aria-hidden="true" />
            </button>
          ))}
        </div>
        {canWrite && <VersionUpload creativeId={creativeId} number={number} nextVersion={(versions[0]?.version ?? 0) + 1} preview={preview} />}
      </div>

      {!v ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-line-strong px-6 py-16 text-center">
          <span className="font-medium">No versions yet</span>
          <span className="max-w-sm text-sm text-ink-2">{canWrite ? "Upload the first cut or design. It moves the creative to Review and notifies the owner." : "The maker has not uploaded anything yet."}</span>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="flex min-w-0 flex-col gap-3">
            <div className="relative flex items-center justify-center overflow-hidden rounded-lg bg-[#111]">
              {kind === "video" && v.url && (
                <video ref={video} src={v.url} controls playsInline preload="metadata" className="max-h-[68vh] w-full"
                  onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)} onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
                  onPause={(e) => setTime(e.currentTarget.currentTime)} />
              )}
              {kind === "image" && v.url && (
                <div className="relative inline-block cursor-crosshair" onClick={(e) => {
                  if (!canWrite && !canApprove) return;
                  const r = e.currentTarget.getBoundingClientRect();
                  setPin({ x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height });
                }}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- signed storage URL, sized by the browser */}
                  <img src={v.url} alt={`Version ${v.version}`} className="block max-h-[68vh] w-auto" />
                  {shown.filter((c) => c.pos_x !== null).map((c, i) => (
                    <button key={c.id} type="button" onClick={(e) => { e.stopPropagation(); setActive(c.id); }}
                      className={cn("absolute flex h-6 w-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white text-[11px] font-semibold text-white shadow", active === c.id ? "bg-brand" : "bg-[#8a4fbf]")}
                      style={{ left: `${c.pos_x! * 100}%`, top: `${c.pos_y! * 100}%` }} aria-label={`Comment ${i + 1}`}>{i + 1}</button>
                  ))}
                  {pin && <span className="absolute h-6 w-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-brand/80" style={{ left: `${pin.x * 100}%`, top: `${pin.y * 100}%` }} aria-hidden="true" />}
                </div>
              )}
              {kind === "pdf" && v.url && <iframe src={v.url} title={`Version ${v.version}`} className="h-[68vh] w-full bg-white" />}
              {(kind === "link" || !v.url) && (
                <div className="flex aspect-video w-full flex-col items-center justify-center gap-3 text-center text-white/80">
                  {preview && !v.url ? (
                    <><span className="rounded-md border border-white/30 px-2 py-0.5 text-xs">Demonstration data</span><span className="text-sm">The uploaded file plays here.</span></>
                  ) : (
                    <><span className="text-sm">This version is a link to an external file.</span>
                      {v.external_url && <a href={v.external_url} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1.5 rounded-md bg-white px-3 py-1.5 text-sm font-medium text-[#111]">Open file <ExternalLink size={14} /></a>}</>
                  )}
                </div>
              )}
            </div>

            {kind === "video" || (preview && !v.url) ? (
              <div className="relative h-5" aria-label="Comment markers">
                <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-bg-muted" />
                {duration > 0 && <div className="absolute top-1/2 h-1 -translate-y-1/2 rounded-full bg-ink-2/40" style={{ width: `${Math.min(100, (time / duration) * 100)}%` }} />}
                {duration > 0 && shown.filter((c) => c.timecode !== null).map((c) => (
                  <button key={c.id} type="button" onClick={() => seek(c)} title={`${timecode(c.timecode!)} · ${c.body}`} aria-label={`Comment at ${timecode(c.timecode!)}`}
                    className={cn("absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-bg", c.resolved_at ? "bg-ink-2/50" : active === c.id ? "bg-brand" : "bg-[#8a4fbf]")}
                    style={{ left: `${Math.min(100, (c.timecode! / duration) * 100)}%` }} />
                ))}
              </div>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line px-4 py-3">
              <div className="flex min-w-0 flex-col gap-0.5">
                <span className="flex items-center gap-2 text-sm">
                  <span className="font-medium">v{v.version}</span>
                  <span className={cn("rounded px-1.5 py-0.5 text-[11px] font-medium", REVIEW_STYLE[v.review_status])}>{REVIEW_LABEL[v.review_status]}</span>
                </span>
                <span className="truncate text-xs text-ink-2">
                  {v.uploader ? personName(v.uploader) : "Someone"} · {relativeTime(v.created_at)}{v.file_name ? ` · ${v.file_name}` : ""}{v.size_bytes ? ` · ${fileSize(v.size_bytes)}` : ""}
                  {v.decider && v.decided_at ? ` · ${v.review_status === "approved" ? "approved" : "reviewed"} by ${personName(v.decider)}` : ""}
                </span>
                {v.note && <span className="text-sm text-ink-body">{v.note}</span>}
              </div>
              {canApprove && (
                <div className="flex gap-2">
                  {v.review_status !== "changes_requested" && (
                    <button type="button" disabled={pending} onClick={() => decide("changes_requested")} className={buttonClass.secondary}><RotateCcw size={14} />Request changes</button>
                  )}
                  {v.review_status !== "approved" ? (
                    <button type="button" disabled={pending} onClick={() => decide("approved")} className={buttonClass.primary}><Check size={14} />Approve v{v.version}</button>
                  ) : (
                    <button type="button" disabled={pending} onClick={() => decide("pending")} className={buttonClass.ghost}>Undo approval</button>
                  )}
                </div>
              )}
            </div>
          </div>

          <aside className="flex min-w-0 flex-col gap-3 lg:max-h-[78vh]">
            <div className="flex items-center justify-between">
              <h2 className="text-[13px] font-semibold">Comments · {open} open</h2>
              {mine.length > open && (
                <button type="button" onClick={() => setShowResolved((s) => !s)} className="text-xs text-ink-2 hover:text-ink">{showResolved ? "Hide resolved" : `Show resolved (${mine.length - open})`}</button>
              )}
            </div>
            <ol className="flex flex-col gap-2 overflow-y-auto lg:flex-1">
              {shown.length === 0 && <li className="text-sm text-ink-2">{kind === "video" ? "Pause the video and write what should change at that moment." : kind === "image" ? "Click on the image to pin a comment to a spot." : "No comments yet."}</li>}
              {shown.map((c) => {
                const pinNo = c.pos_x !== null ? shown.filter((x) => x.pos_x !== null).indexOf(c) + 1 : null;
                return (
                  <li key={c.id}>
                    <div role="button" tabIndex={0} onClick={() => seek(c)} onKeyDown={(e) => { if (e.key === "Enter") seek(c); }}
                      className={cn("flex cursor-pointer flex-col gap-1.5 rounded-lg border p-3 text-left", active === c.id ? "border-brand" : "border-line hover:border-line-strong", c.resolved_at && "opacity-60")}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex min-w-0 items-center gap-2 text-xs">
                          <Avatar name={c.author ? personName(c.author) : "?"} src={c.author?.avatar_url} size={20} />
                          <span className="truncate font-medium">{c.author ? personName(c.author) : "Someone"}</span>
                          {c.timecode !== null && <span className="rounded bg-bg-muted px-1.5 py-0.5 font-mono text-[11px]">{timecode(c.timecode)}</span>}
                          {pinNo && <span className="rounded bg-bg-muted px-1.5 py-0.5 text-[11px]">#{pinNo}</span>}
                        </span>
                        {(canWrite || canApprove) && (
                          <button type="button" disabled={pending} title={c.resolved_at ? "Reopen" : "Mark as done"} aria-label={c.resolved_at ? "Reopen comment" : "Mark comment as done"}
                            onClick={(e) => { e.stopPropagation(); start(async () => { await resolveCreativeComment(c.id, number, !c.resolved_at); router.refresh(); }); }}
                            className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-full border", c.resolved_at ? "border-brand bg-brand text-white" : "border-line-strong text-ink-2 hover:border-brand hover:text-brand")}>
                            <Check size={12} />
                          </button>
                        )}
                      </div>
                      <p className={cn("whitespace-pre-wrap text-sm leading-snug", c.resolved_at && "line-through")}>{c.body}</p>
                      <span className="text-[11px] text-ink-2">{relativeTime(c.created_at)}</span>
                    </div>
                  </li>
                );
              })}
            </ol>
            <form onSubmit={(e) => { e.preventDefault(); send(); }} className="flex flex-col gap-2 rounded-lg border border-line p-2.5">
              <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={3} maxLength={5000}
                onFocus={() => { if (kind === "video") video.current?.pause(); }}
                onKeyDown={(e) => { if ((e.metaKey || e.ctrlKey) && e.key === "Enter") { e.preventDefault(); send(); } }}
                placeholder={kind === "image" ? "Click the image to pin, then write…" : "Write feedback…"} aria-label="Comment"
                className="w-full resize-none bg-transparent text-sm outline-none placeholder:text-ink-2" />
              <div className="flex items-center justify-between gap-2">
                {kind === "video" ? (
                  <label className="flex items-center gap-1.5 text-xs text-ink-2">
                    <input type="checkbox" checked={atTime} onChange={(e) => setAtTime(e.target.checked)} className="accent-brand" />
                    at <span className="font-mono">{timecode(time)}</span>
                  </label>
                ) : kind === "image" ? (
                  <span className="flex items-center gap-1 text-xs text-ink-2"><MapPin size={12} />{pin ? "Pinned to the image" : "No pin"}{pin && <button type="button" onClick={() => setPin(null)} className="ml-1 underline">remove</button>}</span>
                ) : <span />}
                <button type="submit" disabled={pending || !body.trim()} className={cn(buttonClass.primary, "h-8 px-3")}>Comment</button>
              </div>
              {message && <p role="alert" className="text-xs text-danger">{message}</p>}
            </form>
          </aside>
        </div>
      )}
    </section>
  );
}
