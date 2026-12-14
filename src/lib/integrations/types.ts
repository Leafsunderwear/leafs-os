export type Source = "shopify" | "klaviyo" | "commslayer" | "meta";

export interface MetricRow {
  source: Source;
  metric: string;
  date: string; // YYYY-MM-DD in the store/account time zone
  dimension?: string;
  value: number;
}

export interface SyncResult {
  source: Source;
  status: "ok" | "error" | "not_configured";
  message: string;
  rows: number;
  details?: Record<string, unknown>;
}

/** Inclusive list of dates from `from` to `to` (YYYY-MM-DD). */
export function dateRange(from: string, to: string) {
  const out: string[] = [];
  for (let d = new Date(`${from}T12:00:00Z`); d.toISOString().slice(0, 10) <= to; d.setUTCDate(d.getUTCDate() + 1)) out.push(d.toISOString().slice(0, 10));
  return out;
}

export const num = (v: unknown) => {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : 0;
};

/** fetch with a timeout, so one slow service cannot stall the whole sync. */
export async function fetchJson(url: string, init: RequestInit & { timeoutMs?: number } = {}) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), init.timeoutMs ?? 30_000);
  try {
    const res = await fetch(url, { ...init, signal: ctrl.signal, cache: "no-store" });
    const text = await res.text();
    let body: unknown = null;
    try { body = text ? JSON.parse(text) : null; } catch { body = text; }
    return { ok: res.ok, status: res.status, headers: res.headers, body };
  } finally {
    clearTimeout(t);
  }
}
