"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

/**
 * "Send to review": puts the chosen image(s) into the Creative Management as a new version of an
 * existing creative, or as a new creative in Review. Approval then happens in the Creative Management.
 */
export function SendToReview({ assetIds, defaultTitle }: { assetIds: string[]; defaultTitle: string }) {
  const [open, setOpen] = useState(false);
  const [list, setList] = useState<{ number: number; title: string; stage: string }[]>([]);
  const [target, setTarget] = useState<string>("new");
  const [title, setTitle] = useState(defaultTitle);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string; number?: number } | null>(null);

  useEffect(() => {
    if (!open) return;
    let client;
    try { client = createClient(); } catch { return; } // preview mode has no database
    client.from("creatives").select("number, title, stage").neq("stage", "archived").order("updated_at", { ascending: false }).limit(50)
      .then(({ data }) => setList(data ?? []));
  }, [open]);

  const send = async () => {
    setBusy(true); setMsg(null);
    const r = await fetch("/api/studio/send", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(target === "new" ? { assetIds, newTitle: title } : { assetIds, creativeNumber: Number(target) }),
    });
    const j = await r.json();
    setBusy(false);
    setMsg(r.ok ? { ok: true, text: `Added to CR-${j.number} for review.`, number: j.number } : { ok: false, text: j.error ?? "Could not send." });
  };

  return (
    <span style={{ position: "relative" }}>
      <button type="button" className="btn btn-primary btn-sm" onClick={() => { setOpen((o) => !o); setMsg(null); }}>Send to review</button>
      {open && (
        <div className="card" style={{ position: "absolute", right: 0, top: "calc(100% + 6px)", width: 320, zIndex: 40, display: "flex", flexDirection: "column", gap: 10, boxShadow: "0 12px 32px rgba(0,0,0,.14)" }}>
          <strong style={{ fontSize: 13 }}>Send {assetIds.length > 1 ? `${assetIds.length} images` : "this image"} to the Creative Management</strong>
          <label className="label" style={{ flexDirection: "column", gap: 4 }}>
            Creative
            <select className="select" value={target} onChange={(e) => setTarget(e.target.value)}>
              <option value="new">+ New creative</option>
              {list.map((c) => <option key={c.number} value={c.number}>CR-{c.number} · {c.title}</option>)}
            </select>
          </label>
          {target === "new" && (
            <label className="label" style={{ flexDirection: "column", gap: 4 }}>
              Title
              <input className="input" value={title} maxLength={300} onChange={(e) => setTitle(e.target.value)} />
            </label>
          )}
          <p className="small muted">It arrives as a new version, waiting for review. Approving happens in the Creative Management.</p>
          {msg && (msg.ok
            ? <div className="alert alert-info">{msg.text} <a href={`/creative/${msg.number}`} style={{ textDecoration: "underline" }}>Open</a></div>
            : <div className="alert alert-fail">{msg.text}</div>)}
          <div style={{ display: "flex", gap: 8 }}>
            <button type="button" className="btn btn-primary btn-sm" disabled={busy || (target === "new" && !title.trim())} onClick={send}>{busy ? "Sending…" : "Send"}</button>
            <button type="button" className="btn btn-sm" onClick={() => setOpen(false)}>Close</button>
          </div>
        </div>
      )}
    </span>
  );
}
