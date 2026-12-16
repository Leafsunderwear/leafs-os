"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { CheckCircle2, CircleAlert, Download, Loader2, Plus, Trash2 } from "lucide-react";
import { addAdPage, refreshAdScrape, startAdScrape, updateAdPage } from "./actions";
import { cn, inputClass } from "@/components/ui/primitives";
import type { FollowedPage, ScrapeRun } from "@/lib/ad-library";

const PRICE = 0.00075;
const CAP = 5;
const PERIODS = [{ id: "last7d", label: "Last 7 days" }, { id: "last30d", label: "Last 30 days" }, { id: "", label: "All time" }] as const;

/**
 * Competitor ads from the Meta Ad Library. Nothing runs by itself: ads are fetched only when someone
 * presses "Fetch ads now", after seeing the maximum cost. The run's spend is capped by Apify.
 */
export function AdScraper({ pages, lastRun, canRun, configured }: { pages: FollowedPage[]; lastRun: ScrapeRun | null; canRun: boolean; configured: { apify: boolean; databank: boolean } }) {
  const router = useRouter();
  const [run, setRun] = useState(lastRun);
  const [period, setPeriod] = useState<"" | "last7d" | "last30d">("last30d");
  const [limit, setLimit] = useState(100);
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();
  const [form, setForm] = useState({ naam: "", merk: "", url: "" });
  const [adding, setAdding] = useState(false);
  const active = pages.filter((p) => p.actief);
  const busy = !!run && ["READY", "RUNNING"].includes(run.status);
  const maxUsd = Math.min(CAP, active.length * (limit + 30) * PRICE + 0.01);

  // While a run is busy (or finished but not imported yet), check every 10 seconds.
  useEffect(() => {
    if (!run || run.imported || ["FAILED", "ABORTED", "TIMED-OUT"].includes(run.status)) return;
    const t = setInterval(async () => {
      const r = await refreshAdScrape();
      if (r) { setRun(r); if (r.imported) router.refresh(); }
    }, 10_000);
    return () => clearInterval(t);
  }, [run, router]);

  const go = () => {
    if (!window.confirm(`Fetch ads for ${active.length} page${active.length === 1 ? "" : "s"} now?\n\nUp to ${limit} ads per page, ${PERIODS.find((p) => p.id === period)?.label.toLowerCase()}.\nMaximum cost: $${maxUsd.toFixed(2)} (Apify stops the run at that amount).`)) return;
    start(async () => {
      const r = await startAdScrape({ limitPerPage: limit, period });
      setMsg(r.message);
      if (r.ok) { const s = await refreshAdScrape(); if (s) setRun(s); router.refresh(); }
    });
  };

  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-line p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <h2 className="text-[15px] font-semibold">Competitor ads · Meta Ad Library</h2>
          <p className="text-sm text-ink-2">Ads are only fetched when you press the button. Nothing runs automatically.</p>
        </div>
        {run && (
          <span className={cn("flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs",
            busy || (run.status === "SUCCEEDED" && !run.imported && !run.error) ? "border-line text-ink-body" : run.imported ? "border-line text-positive" : "border-danger/40 text-danger")}>
            {busy || (run.status === "SUCCEEDED" && !run.imported && !run.error) ? <><Loader2 size={13} className="animate-spin" />{busy ? "Fetching ads…" : "Importing…"}</>
              : run.imported ? <><CheckCircle2 size={13} />Last fetch {new Date(run.imported.at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}: {run.imported.nieuw} new, {run.imported.bijgewerkt} updated{run.costUsd != null ? ` · $${run.costUsd.toFixed(2)}` : ""}</>
              : <><CircleAlert size={13} />Last fetch {run.status.toLowerCase()}{run.error ? `: ${run.error}` : ""}</>}
          </span>
        )}
      </div>

      {(!configured.apify || !configured.databank) && (
        <p className="rounded-lg border border-warn-line bg-warn-bg px-3 py-2 text-sm text-warn-ink">
          To fetch ads, add {[!configured.apify && <code key="a">APIFY_TOKEN</code>, !configured.databank && <code key="d">DATABANK_URL + DATABANK_SERVICE_KEY</code>].filter(Boolean).reduce<React.ReactNode[]>((a, x, i) => (i ? [...a, " and ", x] : [x]), [])} in Vercel → Environment Variables and redeploy.
        </p>
      )}

      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium uppercase tracking-[0.08em] text-ink-2">Pages we follow · {active.length}</span>
          {canRun && !adding && <button type="button" onClick={() => setAdding(true)} className="flex items-center gap-1 text-sm text-brand hover:underline"><Plus size={14} />Add page</button>}
        </div>
        {pages.length === 0 && !adding && <p className="text-sm text-ink-2">No pages yet. Add the Facebook pages of the brands you want to follow.</p>}
        {pages.length > 0 && (
          <ul className="flex flex-col divide-y divide-line rounded-lg border border-line">
            {pages.map((p) => (
              <li key={p.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                <input type="checkbox" checked={p.actief} disabled={!canRun} aria-label={`Include ${p.naam}`} onChange={(e) => start(async () => { await updateAdPage(p.id, e.target.checked); router.refresh(); })} className="h-4 w-4 accent-brand" />
                <span className="flex min-w-0 flex-1 flex-col"><span className="truncate font-medium">{p.merk ?? p.naam}</span><a href={p.url} target="_blank" rel="noreferrer noopener" className="truncate text-xs text-ink-2 hover:text-brand">{p.naam} · {p.url.replace(/^https:\/\/(www\.)?/, "")}</a></span>
                {p.laatst_bijgewerkt && <span className="hidden text-xs text-ink-2 sm:inline">updated {new Date(p.laatst_bijgewerkt).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</span>}
                {canRun && <button type="button" aria-label={`Stop following ${p.naam}`} onClick={() => { if (window.confirm(`Stop following ${p.naam}? Ads already fetched stay in the databank.`)) start(async () => { await updateAdPage(p.id, null); router.refresh(); }); }} className="rounded p-1 text-ink-2 hover:text-danger"><Trash2 size={14} /></button>}
              </li>
            ))}
          </ul>
        )}
        {adding && (
          <form className="grid grid-cols-1 gap-2 rounded-lg border border-line-strong p-3 sm:grid-cols-[1fr_1fr_2fr_auto]"
            onSubmit={(e) => { e.preventDefault(); start(async () => { const r = await addAdPage(form); setMsg(r.message); if (r.ok) { setForm({ naam: "", merk: "", url: "" }); setAdding(false); router.refresh(); } }); }}>
            <input value={form.merk} onChange={(e) => setForm({ ...form, merk: e.target.value })} placeholder="Brand, e.g. OddBalls" aria-label="Brand" className={inputClass} />
            <input value={form.naam} onChange={(e) => setForm({ ...form, naam: e.target.value })} placeholder="Page name" aria-label="Page name" className={inputClass} />
            <input value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} placeholder="https://www.facebook.com/… or the Ad Library link" aria-label="Page link" className={inputClass} />
            <span className="flex gap-1">
              <button type="submit" disabled={pending} className="h-9 rounded-md bg-brand px-3 text-sm font-medium text-on-brand">Add</button>
              <button type="button" onClick={() => setAdding(false)} className="h-9 px-2 text-sm text-ink-2">Cancel</button>
            </span>
          </form>
        )}
      </div>

      {canRun && (
        <div className="flex flex-wrap items-end gap-3 border-t border-line pt-4">
          <div className="flex flex-col gap-1.5 text-xs font-medium text-ink-2">Period
            <div className="flex rounded-md border border-line p-0.5">
              {PERIODS.map((p) => <button key={p.id} type="button" onClick={() => setPeriod(p.id)} aria-pressed={period === p.id} className={cn("rounded px-2.5 py-1 text-sm font-normal", period === p.id ? "bg-bg-muted font-medium text-ink" : "text-ink-2")}>{p.label}</button>)}
            </div>
          </div>
          <label className="flex flex-col gap-1.5 text-xs font-medium text-ink-2">Ads per page
            <select value={limit} onChange={(e) => setLimit(Number(e.target.value))} className={cn(inputClass, "w-28")}>
              {[50, 100, 250, 500].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
          <span className="pb-2 text-sm text-ink-2">Max cost <span className="font-semibold tabular-nums text-ink">${maxUsd.toFixed(2)}</span> <span className="text-xs">($0.75 per 1,000 ads, capped at ${CAP})</span></span>
          <button type="button" onClick={go} disabled={pending || busy || !active.length || !configured.apify || !configured.databank}
            className="ml-auto flex h-10 items-center gap-2 rounded-lg bg-brand px-4 text-sm font-medium text-on-brand hover:bg-brand-hover disabled:opacity-50">
            {pending || busy ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}Fetch ads now
          </button>
        </div>
      )}
      {msg && <p role="status" className="text-sm text-ink-2">{msg}</p>}
    </section>
  );
}
