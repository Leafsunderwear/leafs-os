"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { fmt, type Fmt } from "@/lib/format";
import { cn } from "@/components/ui/primitives";

export interface Point { date: string; value: number | null }

const dayLabel = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setW(Math.floor(e.contentRect.width)));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

/** Rounds the axis maximum up to a readable number. */
function niceMax(v: number) {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / p;
  const step = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((s) => n <= s) ?? 10;
  return step * p;
}

/**
 * One measure over time, with the previous period as a dashed comparison line.
 * Bars for counts and amounts, a line for rates and averages. One axis; hover shows both values.
 */
export function TrendChart({ series, previous, format, kind, height = 240, label }: {
  series: Point[]; previous?: Point[]; format: Fmt; kind: "bar" | "line"; height?: number; label: string;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const pad = { l: 56, r: 12, t: 12, b: 26 };
  const W = Math.max(width, 200);
  const H = height;
  const n = series.length;
  const vals = [...series, ...(previous ?? [])].map((p) => p.value).filter((v): v is number => v !== null);
  const max = niceMax(Math.max(...vals, 0));
  // Bars start at zero; a line of rates/averages may zoom in on its range (the axis labels say where).
  const rawMin = kind === "line" && vals.length ? Math.min(...vals) : 0;
  const min = rawMin > max * 0.3 ? Math.floor((rawMin * 0.9) / (max / 10)) * (max / 10) : 0;
  const x = (i: number) => pad.l + ((W - pad.l - pad.r) * (i + 0.5)) / n;
  const y = (v: number) => pad.t + (H - pad.t - pad.b) * (1 - (v - min) / (max - min || 1));
  const band = (W - pad.l - pad.r) / n;
  const barW = Math.max(2, Math.min(24, band - 2));
  const ticks = [min, (min + max) / 2, max];

  const path = (pts: Point[]) => {
    let d = "";
    pts.forEach((p, i) => {
      if (p.value === null) return;
      d += `${d && pts[i - 1]?.value !== null ? "L" : "M"}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`;
    });
    return d;
  };

  const tip = hover !== null ? { cur: series[hover], prev: previous?.[hover] } : null;
  const xLabels = n <= 1 ? [0] : [0, Math.floor((n - 1) / 2), n - 1];

  return (
    <figure className="flex flex-col gap-2">
      <div className="flex items-center gap-4 text-xs text-ink-2" aria-hidden="true">
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[var(--chart-1)]" />This period</span>
        {previous && <span className="flex items-center gap-1.5"><span className="h-0 w-4 border-t-2 border-dashed border-[var(--chart-prev)]" />Previous period</span>}
      </div>
      <div ref={ref} className="relative w-full" style={{ height: H }}>
        {width > 0 && (
          <svg width={W} height={H} role="img" aria-label={`${label} per day`} onMouseLeave={() => setHover(null)}>
            {ticks.map((t) => (
              <g key={t}>
                <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="var(--border)" strokeWidth={1} />
                <text x={pad.l - 8} y={y(t) + 4} textAnchor="end" fontSize={11} fill="var(--text-secondary)">{fmt(t, format, true)}</text>
              </g>
            ))}
            {kind === "bar"
              ? series.map((p, i) => {
                  if (!p.value) return null;
                  const h = H - pad.b - y(p.value);
                  if (h <= 0) return null;
                  const r = Math.min(4, h, barW / 2);
                  const x0 = x(i) - barW / 2, y0 = y(p.value), yb = H - pad.b;
                  return (
                    <path key={p.date} fill="var(--chart-1)" opacity={hover === null || hover === i ? 1 : 0.55}
                      d={`M${x0},${yb}V${y0 + r}Q${x0},${y0} ${x0 + r},${y0}H${x0 + barW - r}Q${x0 + barW},${y0} ${x0 + barW},${y0 + r}V${yb}Z`} />
                  );
                })
              : <path d={path(series)} fill="none" stroke="var(--chart-1)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />}
            {previous && <path d={path(previous)} fill="none" stroke="var(--chart-prev)" strokeWidth={2} strokeDasharray="4 4" strokeLinejoin="round" />}
            {hover !== null && (
              <>
                <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={H - pad.b} stroke="var(--border-strong)" strokeWidth={1} />
                {kind === "line" && series[hover].value !== null && <circle cx={x(hover)} cy={y(series[hover].value!)} r={4} fill="var(--chart-1)" stroke="var(--bg)" strokeWidth={2} />}
              </>
            )}
            <line x1={pad.l} x2={W - pad.r} y1={H - pad.b} y2={H - pad.b} stroke="var(--border-strong)" strokeWidth={1} />
            {xLabels.map((i) => (
              <text key={i} x={x(i)} y={H - 8} textAnchor={i === 0 ? "start" : i === n - 1 ? "end" : "middle"} fontSize={11} fill="var(--text-secondary)">{dayLabel(series[i].date)}</text>
            ))}
            {series.map((p, i) => (
              <rect key={p.date} x={x(i) - band / 2} y={pad.t} width={band} height={H - pad.t - pad.b} fill="transparent"
                onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} />
            ))}
          </svg>
        )}
        {tip && width > 0 && (
          <div className="pointer-events-none absolute top-1 z-10 flex min-w-36 flex-col gap-1 rounded-md border border-line bg-bg px-3 py-2 text-xs shadow-lg"
            style={{ left: Math.min(Math.max(x(hover!) - 72, 0), W - 160) }}>
            <span className="font-medium text-ink">{dayLabel(tip.cur.date)}</span>
            <span className="flex justify-between gap-4 text-ink-body"><span>This period</span><span className="font-medium tabular-nums text-ink">{fmt(tip.cur.value, format)}</span></span>
            {tip.prev && <span className="flex justify-between gap-4 text-ink-2"><span>{dayLabel(tip.prev.date)}</span><span className="tabular-nums">{fmt(tip.prev.value, format)}</span></span>}
          </div>
        )}
      </div>
    </figure>
  );
}

/** Tiny trend line for a stat tile; no axes, the tile's number carries the reading. */
export function Sparkline({ series, className }: { series: Point[]; className?: string }) {
  const pts = series.map((p) => p.value);
  const max = Math.max(...pts.map((v) => v ?? 0), 0) || 1;
  const min = Math.min(...pts.map((v) => v ?? max));
  const d = useMemo(() => {
    let s = "";
    pts.forEach((v, i) => {
      if (v === null) return;
      const X = (i / Math.max(1, pts.length - 1)) * 100;
      const Y = 22 - ((v - min) / (max - min || 1)) * 20;
      s += `${s ? "L" : "M"}${X.toFixed(2)},${Y.toFixed(2)}`;
    });
    return s;
  }, [pts, max, min]);
  return (
    <svg viewBox="0 0 100 24" preserveAspectRatio="none" className={cn("h-6 w-full", className)} aria-hidden="true">
      <path d={d} fill="none" stroke="var(--chart-1)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>
  );
}

/** Ranked horizontal bars with the value written at the end (one series, one color). */
export function BarList({ items, format, empty = "No data yet." }: { items: { name: string; value: number; note?: string }[]; format: Fmt; empty?: string }) {
  const max = Math.max(...items.map((i) => i.value), 0) || 1;
  if (!items.length) return <p className="text-sm text-ink-2">{empty}</p>;
  return (
    <ul className="flex flex-col gap-2.5">
      {items.map((i) => (
        <li key={i.name} className="flex flex-col gap-1">
          <span className="flex items-baseline justify-between gap-3 text-sm">
            <span className="truncate">{i.name}</span>
            <span className="shrink-0 tabular-nums text-ink">{fmt(i.value, format)}{i.note && <span className="ml-1.5 text-xs text-ink-2">{i.note}</span>}</span>
          </span>
          <span className="h-2 overflow-hidden rounded-full bg-bg-muted"><span className="block h-full rounded-full bg-[var(--chart-1)]" style={{ width: `${(i.value / max) * 100}%` }} /></span>
        </li>
      ))}
    </ul>
  );
}

/** Two-part share as one segmented bar with both parts labelled (identity never by color alone). */
export function ShareBar({ a, b }: { a: { label: string; value: number }; b: { label: string; value: number } }) {
  const total = a.value + b.value || 1;
  const pa = a.value / total;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex h-7 gap-0.5 overflow-hidden rounded-md">
        <div className="bg-[var(--chart-1)]" style={{ width: `${pa * 100}%` }} />
        <div className="bg-[var(--chart-2)]" style={{ width: `${(1 - pa) * 100}%` }} />
      </div>
      <div className="flex justify-between gap-4 text-sm">
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[var(--chart-1)]" />{a.label} <span className="font-medium tabular-nums">{Math.round(pa * 100)}%</span> <span className="text-xs text-ink-2">({a.value})</span></span>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[var(--chart-2)]" />{b.label} <span className="font-medium tabular-nums">{Math.round((1 - pa) * 100)}%</span> <span className="text-xs text-ink-2">({b.value})</span></span>
      </div>
    </div>
  );
}
