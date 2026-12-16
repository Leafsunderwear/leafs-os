"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { CheckCircle2, CircleAlert, Construction, Download, Loader2, Pencil, Plus, Trash2, X } from "lucide-react";
import { addAdPage, deleteTrackedBrand, refreshAdScrape, saveTrackedBrand, startAdScrape, updateAdPage } from "./actions";
import { cn, inputClass } from "@/components/ui/primitives";
import type { BrandKind, ScrapeRun, TrackedBrand } from "@/lib/ad-library";

const PRICE = 0.00075;
const CAP = 5;
const PERIODS = [{ id: "last7d", label: "Last 7 days" }, { id: "last30d", label: "Last 30 days" }, { id: "", label: "All time" }] as const;
const COUNTRIES = [
  { id: "NL", label: "Netherlands" }, { id: "BE", label: "Belgium" }, { id: "DE", label: "Germany" }, { id: "FR", label: "France" },
  { id: "GB", label: "United Kingdom" }, { id: "US", label: "United States" }, { id: "AU", label: "Australia" }, { id: "ALL", label: "All countries" },
];
const KIND: Record<BrandKind, { label: string; cls: string; hint: string }> = {
  competitor: { label: "Competitor", cls: "bg-[#fbeceb] text-danger", hint: "Sells to the same customer" },
  inspiration: { label: "Inspiration", cls: "bg-brand-tint text-brand", hint: "Great ads, other market" },
};
type BrandDraft = Omit<TrackedBrand, "pages">;
const EMPTY: BrandDraft = { merk: "", soort: "competitor", actief: true, landen: ["NL", "BE"], alleen_actief: false, media: "all", notities: null };

/** Number of Ad Library links a fetch scrapes: one per page per country (plain page links: one). */
function urlCount(brands: TrackedBrand[]) {
  return brands.filter((b) => b.actief).reduce((a, b) => a + b.pages.filter((p) => p.actief).reduce((n, p) => n + (p.pagina_id ? Math.max(1, b.landen.length) : 1), 0), 0);
}

/**
 * Competitor ads from the Meta Ad Library. You decide up front exactly which brands are fetched and how
 * (countries, running ads only, video or images). Nothing outside this list is ever fetched, and nothing
 * runs by itself: only "Fetch ads now" starts a paid run. The module is "In progress" until Mitch switches it on.
 */
export function AdScraper({ brands, lastRun, canEdit, inProgress, configured }: {
  brands: TrackedBrand[]; lastRun: ScrapeRun | null; canEdit: boolean; inProgress: boolean; configured: { apify: boolean; databank: boolean };
}) {
  const router = useRouter();
  const [run, setRun] = useState(lastRun);
  const [period, setPeriod] = useState<"" | "last7d" | "last30d">("last30d");
  const [limit, setLimit] = useState(100);
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();
  const [editing, setEditing] = useState<{ draft: BrandDraft; old?: string } | null>(null);
  const urls = urlCount(brands);
  const busy = !!run && ["READY", "RUNNING"].includes(run.status);
  const maxUsd = Math.min(CAP, urls * (limit + 30) * PRICE + 0.01);
  const act = (fn: () => Promise<{ ok: boolean; message: string }>, after?: () => void) => start(async () => {
    const r = await fn(); setMsg(r.ok ? "" : r.message); if (r.ok) { after?.(); router.refresh(); }
  });

  useEffect(() => {
    if (!run || run.imported || ["FAILED", "ABORTED", "TIMED-OUT"].includes(run.status)) return;
    const t = setInterval(async () => { const r = await refreshAdScrape(); if (r) { setRun(r); if (r.imported) router.refresh(); } }, 10_000);
    return () => clearInterval(t);
  }, [run, router]);

  const go = () => {
    if (!window.confirm(`Fetch ads for ${brands.filter((b) => b.actief).length} brands (${urls} Ad Library links) now?\n\nUp to ${limit} ads per link, ${PERIODS.find((p) => p.id === period)?.label.toLowerCase()}.\nMaximum cost: $${maxUsd.toFixed(2)} (Apify stops the run at that amount).`)) return;
    start(async () => {
      const r = await startAdScrape({ limitPerPage: limit, period });
      setMsg(r.message);
      if (r.ok) { const s = await refreshAdScrape(); if (s) setRun(s); router.refresh(); }
    });
  };

  return (
    <section className="flex flex-col gap-5 rounded-2xl border border-line p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="flex items-center gap-2 text-[15px] font-semibold">
            Competitor ads · Meta Ad Library
            {inProgress && <span className="flex items-center gap-1 rounded-full bg-warn-bg px-2 py-0.5 text-[11px] font-medium text-warn-ink"><Construction size={12} />In progress</span>}
          </h2>
          <p className="max-w-3xl text-sm text-ink-2">Only the brands below are fetched — nothing else. Per brand you choose the countries, whether only running ads count, and video or images. Ads are only fetched when someone presses the button.</p>
        </div>
        {run && !inProgress && (
          <span className={cn("flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs", run.imported ? "border-line text-positive" : busy || run.status === "SUCCEEDED" ? "border-line text-ink-body" : "border-danger/40 text-danger")}>
            {busy || (run.status === "SUCCEEDED" && !run.imported && !run.error) ? <><Loader2 size={13} className="animate-spin" />{busy ? "Fetching ads…" : "Importing…"}</>
              : run.imported ? <><CheckCircle2 size={13} />Last fetch: {run.imported.nieuw} new, {run.imported.bijgewerkt} updated{run.costUsd != null ? ` · $${run.costUsd.toFixed(2)}` : ""}</>
              : <><CircleAlert size={13} />Last fetch {run.status.toLowerCase()}{run.error ? `: ${run.error}` : ""}</>}
          </span>
        )}
      </div>

      {inProgress && (
        <p className="rounded-lg border border-warn-line bg-warn-bg px-3 py-2 text-sm text-warn-ink">
          This module is in progress. You can already set up the brands you want to track; fetching is switched off until we need it.
        </p>
      )}
      {!configured.databank && <p className="text-sm text-ink-2">The brand list lives in the databank. Connect it first (DATABANK_URL and DATABANK_SERVICE_KEY in Vercel).</p>}

      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium uppercase tracking-[0.08em] text-ink-2">Brands we track · {brands.length}</span>
          {canEdit && configured.databank && !editing && <button type="button" onClick={() => setEditing({ draft: { ...EMPTY } })} className="flex items-center gap-1 text-sm text-brand hover:underline"><Plus size={14} />Add brand</button>}
        </div>
        {editing && <BrandForm initial={editing.draft} isNew={!editing.old} pending={pending} onCancel={() => setEditing(null)}
          onSave={(d) => act(() => saveTrackedBrand(d, editing.old), () => setEditing(null))} />}
        {brands.length === 0 && !editing && <p className="rounded-xl border border-dashed border-line-strong px-4 py-6 text-center text-sm text-ink-2">No brands yet. Add your competitors and the brands whose ads inspire you.</p>}
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {brands.map((b) => (
            <BrandCard key={b.merk} b={b} canEdit={canEdit} pending={pending}
              onEdit={() => setEditing({ draft: { merk: b.merk, soort: b.soort, actief: b.actief, landen: b.landen, alleen_actief: b.alleen_actief, media: b.media, notities: b.notities }, old: b.merk })}
              onToggle={(actief) => act(() => saveTrackedBrand({ merk: b.merk, soort: b.soort, actief, landen: b.landen, alleen_actief: b.alleen_actief, media: b.media, notities: b.notities }, b.merk))}
              onDelete={() => { if (window.confirm(`Stop tracking ${b.merk}? Its pages are removed from the list; ads already fetched stay in the databank.`)) act(() => deleteTrackedBrand(b.merk)); }}
              onAddPage={(naam, url) => act(() => addAdPage({ naam, merk: b.merk, url }))}
              onPage={(id, actief) => act(() => updateAdPage(id, actief))} />
          ))}
        </div>
      </div>

      {canEdit && (
        <div className="flex flex-wrap items-end gap-3 border-t border-line pt-4">
          <div className="flex flex-col gap-1.5 text-xs font-medium text-ink-2">Period
            <div className="flex rounded-md border border-line p-0.5">
              {PERIODS.map((p) => <button key={p.id} type="button" onClick={() => setPeriod(p.id)} aria-pressed={period === p.id} className={cn("rounded px-2.5 py-1 text-sm font-normal", period === p.id ? "bg-bg-muted font-medium text-ink" : "text-ink-2")}>{p.label}</button>)}
            </div>
          </div>
          <label className="flex flex-col gap-1.5 text-xs font-medium text-ink-2">Ads per link
            <select value={limit} onChange={(e) => setLimit(Number(e.target.value))} className={cn(inputClass, "w-28")}>
              {[50, 100, 250, 500].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
          <span className="pb-2 text-sm text-ink-2">{urls} Ad Library {urls === 1 ? "link" : "links"} · max cost <span className="font-semibold tabular-nums text-ink">${maxUsd.toFixed(2)}</span></span>
          <button type="button" onClick={go} disabled={inProgress || pending || busy || !urls || !configured.apify || !configured.databank}
            title={inProgress ? "The module is in progress: fetching is switched off" : undefined}
            className="ml-auto flex h-10 items-center gap-2 rounded-lg bg-brand px-4 text-sm font-medium text-on-brand hover:bg-brand-hover disabled:opacity-50">
            {busy ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}{inProgress ? "Fetching switched off" : "Fetch ads now"}
          </button>
        </div>
      )}
      {msg && <p role="status" className="text-sm text-danger">{msg}</p>}
    </section>
  );
}

function BrandCard({ b, canEdit, pending, onEdit, onToggle, onDelete, onAddPage, onPage }: {
  b: TrackedBrand; canEdit: boolean; pending: boolean; onEdit: () => void; onToggle: (on: boolean) => void; onDelete: () => void;
  onAddPage: (naam: string, url: string) => void; onPage: (id: number, actief: boolean | null) => void;
}) {
  const [adding, setAdding] = useState(false);
  const [naam, setNaam] = useState("");
  const [url, setUrl] = useState("");
  const k = KIND[b.soort];
  return (
    <article className={cn("flex flex-col gap-3 rounded-xl border border-line p-4", !b.actief && "opacity-60")}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-col gap-1">
          <span className="flex items-center gap-2"><span className="font-semibold">{b.merk}</span><span className={cn("rounded px-1.5 py-0.5 text-[11px] font-medium", k.cls)}>{k.label}</span></span>
          <span className="text-xs text-ink-2">
            {b.landen.map((c) => (c === "ALL" ? "All countries" : c)).join(", ")} · {b.alleen_actief ? "running ads only" : "running and stopped ads"} · {b.media === "all" ? "video and images" : b.media === "video" ? "video only" : "images only"}
          </span>
          {b.notities && <span className="text-xs text-ink-body">{b.notities}</span>}
        </div>
        {canEdit && (
          <span className="flex items-center gap-1">
            <label className="mr-1 flex items-center gap-1.5 text-xs text-ink-2"><input type="checkbox" checked={b.actief} disabled={pending} onChange={(e) => onToggle(e.target.checked)} className="h-4 w-4 accent-brand" />Fetch</label>
            <button type="button" onClick={onEdit} aria-label={`Edit ${b.merk}`} className="rounded p-1 text-ink-2 hover:bg-bg-muted hover:text-ink"><Pencil size={14} /></button>
            <button type="button" onClick={onDelete} aria-label={`Remove ${b.merk}`} className="rounded p-1 text-ink-2 hover:bg-bg-muted hover:text-danger"><Trash2 size={14} /></button>
          </span>
        )}
      </div>
      <ul className="flex flex-col gap-1">
        {b.pages.length === 0 && <li className="text-xs text-ink-2">No Facebook page yet — without one, nothing is fetched for this brand.</li>}
        {b.pages.map((p) => (
          <li key={p.id} className="flex items-center gap-2 rounded-lg bg-bg-subtle px-2.5 py-1.5 text-xs">
            {canEdit && <input type="checkbox" checked={p.actief} disabled={pending} aria-label={`Include ${p.naam}`} onChange={(e) => onPage(p.id, e.target.checked)} className="h-3.5 w-3.5 accent-brand" />}
            <a href={p.url} target="_blank" rel="noreferrer noopener" className="min-w-0 flex-1 truncate hover:text-brand">{p.naam}</a>
            {p.pagina_id ? <span className="shrink-0 text-ink-2">filters apply</span> : <span className="shrink-0 text-warn-ink" title="Use the page's Ad Library link (it contains view_all_page_id) so the country and media filters can be applied.">no page ID: all countries</span>}
            {canEdit && <button type="button" aria-label={`Remove ${p.naam}`} onClick={() => onPage(p.id, null)} className="shrink-0 rounded p-0.5 text-ink-2 hover:text-danger"><X size={13} /></button>}
          </li>
        ))}
      </ul>
      {canEdit && (adding ? (
        <form className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); if (naam.trim() && url.trim()) { onAddPage(naam.trim(), url.trim()); setNaam(""); setUrl(""); setAdding(false); } }}>
          <input value={naam} onChange={(e) => setNaam(e.target.value)} placeholder="Page name, e.g. OddBalls UK" aria-label="Page name" className={inputClass} />
          <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="Ad Library link with view_all_page_id=…, or the page ID" aria-label="Ad Library link or page ID" className={inputClass} />
          <span className="flex justify-end gap-1">
            <button type="button" onClick={() => setAdding(false)} className="h-8 px-2 text-sm text-ink-2">Cancel</button>
            <button type="submit" className="h-8 rounded-md bg-brand px-3 text-sm font-medium text-on-brand">Add page</button>
          </span>
        </form>
      ) : (
        <button type="button" onClick={() => setAdding(true)} className="flex w-fit items-center gap-1 text-xs text-brand hover:underline"><Plus size={12} />Add Facebook page</button>
      ))}
    </article>
  );
}

function BrandForm({ initial, isNew, pending, onCancel, onSave }: { initial: BrandDraft; isNew: boolean; pending: boolean; onCancel: () => void; onSave: (d: BrandDraft) => void }) {
  const [d, setD] = useState(initial);
  const toggleCountry = (c: string) => setD((x) => {
    if (c === "ALL") return { ...x, landen: x.landen.includes("ALL") ? [] : ["ALL"] };
    const list = x.landen.filter((l) => l !== "ALL");
    return { ...x, landen: list.includes(c) ? list.filter((l) => l !== c) : [...list, c] };
  });
  return (
    <form onSubmit={(e) => { e.preventDefault(); onSave(d); }} className="flex flex-col gap-4 rounded-xl border border-line-strong bg-bg-subtle p-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1.5 text-xs font-medium text-ink-2">Brand
          <input value={d.merk} onChange={(e) => setD({ ...d, merk: e.target.value })} maxLength={80} placeholder="e.g. OddBalls" autoFocus={isNew} className={inputClass} />
        </label>
        <div className="flex flex-col gap-1.5 text-xs font-medium text-ink-2">Why we track it
          <div className="flex gap-2">
            {(Object.keys(KIND) as BrandKind[]).map((k) => (
              <button key={k} type="button" onClick={() => setD({ ...d, soort: k })} aria-pressed={d.soort === k}
                className={cn("flex flex-1 flex-col rounded-lg border px-3 py-1.5 text-left", d.soort === k ? "border-brand bg-brand-tint" : "border-line bg-bg")}>
                <span className="text-sm font-medium text-ink">{KIND[k].label}</span><span className="text-[11px] font-normal text-ink-2">{KIND[k].hint}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="flex flex-col gap-1.5 text-xs font-medium text-ink-2">Countries (ads shown in)
        <div className="flex flex-wrap gap-1.5">
          {COUNTRIES.map((c) => (
            <button key={c.id} type="button" onClick={() => toggleCountry(c.id)} aria-pressed={d.landen.includes(c.id)}
              className={cn("rounded-full border px-2.5 py-1 text-xs font-normal", d.landen.includes(c.id) ? "border-brand bg-brand-tint text-brand" : "border-line bg-bg text-ink-body")}>{c.label}</button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1.5 text-xs font-medium text-ink-2">Which ads
          <select value={d.alleen_actief ? "active" : "all"} onChange={(e) => setD({ ...d, alleen_actief: e.target.value === "active" })} className={inputClass}>
            <option value="all">Running and stopped ads</option>
            <option value="active">Only ads that are running now</option>
          </select>
        </label>
        <label className="flex flex-col gap-1.5 text-xs font-medium text-ink-2">Format
          <select value={d.media} onChange={(e) => setD({ ...d, media: e.target.value as BrandDraft["media"] })} className={inputClass}>
            <option value="all">Video and images</option>
            <option value="video">Video only</option>
            <option value="image">Images only</option>
          </select>
        </label>
      </div>
      <label className="flex flex-col gap-1.5 text-xs font-medium text-ink-2">Notes <span className="font-normal">(optional, e.g. why this brand matters)</span>
        <input value={d.notities ?? ""} onChange={(e) => setD({ ...d, notities: e.target.value || null })} maxLength={1000} className={inputClass} />
      </label>
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCancel} className="h-9 px-3 text-sm text-ink-2">Cancel</button>
        <button type="submit" disabled={pending || !d.merk.trim() || !d.landen.length} className="h-9 rounded-md bg-brand px-4 text-sm font-medium text-on-brand disabled:opacity-50">{isNew ? "Add brand" : "Save"}</button>
      </div>
    </form>
  );
}
