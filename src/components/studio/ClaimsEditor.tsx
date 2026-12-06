"use client";
import { useState } from "react";

export function ClaimsEditor({ initial }: { initial: string[] }) {
  const [text, setText] = useState(initial.join("\n"));
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const save = async () => {
    setState("saving");
    const approvedClaims = text.split("\n").map((l) => l.trim()).filter(Boolean);
    const r = await fetch("/api/studio/brand/settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ approvedClaims }) });
    setState(r.ok ? "saved" : "error");
  };
  return (
    <div className="card stack">
      <p className="muted small">One claim per line. AI copy may only use these facts — no other offers, numbers, guarantees or reviews. Check that every line is true for LEAFS.</p>
      <textarea className="textarea" style={{ minHeight: 150 }} value={text} onChange={(e) => { setText(e.target.value); setState("idle"); }} />
      <div className="row">
        <button className="btn btn-primary btn-sm" onClick={save} disabled={state === "saving"}>{state === "saving" ? "Saving…" : "Save claims"}</button>
        {state === "saved" && <span className="small" style={{ color: "var(--green)" }}>Saved</span>}
        {state === "error" && <span className="field-error">Could not save</span>}
      </div>
    </div>
  );
}
