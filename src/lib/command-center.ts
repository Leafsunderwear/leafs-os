import "server-only";
import { isPreview } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { addDays, localDate } from "@/lib/time";
import type { Source } from "@/lib/integrations/types";

export type Row = { source: Source; metric: string; date: string; dimension: string; value: number };
export type { Fmt } from "@/lib/format";
import type { Fmt } from "@/lib/format";

export interface IntegrationState {
  source: Source;
  status: "ok" | "error" | "not_configured" | "never";
  message: string | null;
  last_ok_at: string | null;
  last_run_at: string | null;
}

export interface Series { date: string; value: number | null }

export interface Kpi {
  key: string;
  label: string;
  source: Source;
  format: Fmt;
  /** What the number means and where it comes from — shown next to every figure. */
  definition: string;
  value: number | null;
  previous: number | null;
  /** Higher is better (green arrow when up)? */
  goodWhenUp: boolean;
  series: Series[];
  previousSeries: Series[];
}

/** Sum of one metric on one day (dimension '' = total). */
class Data {
  private by = new Map<string, number>();
  private dims = new Map<string, Map<string, number>>();
  constructor(rows: Row[]) {
    for (const r of rows) {
      const k = `${r.source}|${r.metric}|${r.date}`;
      if (r.dimension === "") this.by.set(k, (this.by.get(k) ?? 0) + Number(r.value));
      else {
        const m = this.dims.get(k) ?? new Map<string, number>();
        m.set(r.dimension, (m.get(r.dimension) ?? 0) + Number(r.value));
        this.dims.set(k, m);
      }
    }
  }
  has(s: Source, metric: string, dates: string[]) {
    return dates.some((d) => this.by.has(`${s}|${metric}|${d}`) || this.dims.has(`${s}|${metric}|${d}`));
  }
  day(s: Source, metric: string, d: string, dim?: string) {
    const k = `${s}|${metric}|${d}`;
    if (dim === undefined) return this.by.get(k) ?? 0;
    return this.dims.get(k)?.get(dim) ?? 0;
  }
  sum(s: Source, metric: string, dates: string[], dim?: string) {
    return dates.reduce((a, d) => a + this.day(s, metric, d, dim), 0);
  }
  /** Totals per dimension over the dates, largest first. */
  breakdown(s: Source, metric: string, dates: string[]) {
    const out = new Map<string, number>();
    for (const d of dates) for (const [k, v] of this.dims.get(`${s}|${metric}|${d}`) ?? []) out.set(k, (out.get(k) ?? 0) + v);
    return [...out.entries()].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
  }
  latestDims(s: Source, metric: string, dates: string[]) {
    for (const d of [...dates].reverse()) {
      const m = this.dims.get(`${s}|${metric}|${d}`);
      if (m?.size) return [...m.entries()].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
    }
    return [];
  }
}

const span = (to: string, days: number) => Array.from({ length: days }, (_, i) => addDays(to, i - days + 1));
const ratio = (a: number, b: number) => (b ? a / b : null);

export interface Dashboard {
  range: number;
  dates: string[];
  kpis: Kpi[];
  topProducts: { name: string; value: number; units: number }[];
  newVsReturning: { new: number; returning: number } | null;
  flows: { name: string; value: number }[];
  emailShare: number | null;
  reasons: { name: string; value: number }[];
  lists: { name: string; value: number }[];
  stock: { variant_id: string; product: string; variant: string | null; sku: string | null; available: number; sold30: number; daysCover: number | null }[];
  integrations: IntegrationState[];
  canSee: Record<Source, boolean>;
}

type InventoryRow = { variant_id: string; product: string; variant: string | null; sku: string | null; available: number };

async function load(from: string, to: string): Promise<{ rows: Row[]; inventory: InventoryRow[]; integrations: IntegrationState[] }> {
  if (isPreview) {
    const { demoMetrics, demoInventory, demoIntegrations } = await import("@/lib/demo-metrics");
    return { rows: demoMetrics(from, to), inventory: demoInventory, integrations: demoIntegrations };
  }
  const supabase = await createClient();
  const rows: Row[] = [];
  // Page through the range (PostgREST returns at most 1,000 rows per request).
  for (let offset = 0; offset < 50_000; offset += 1000) {
    const { data } = await supabase.from("metrics_daily").select("source, metric, date, dimension, value")
      .gte("date", from).lte("date", to).order("date").order("source").order("metric").order("dimension").range(offset, offset + 999);
    rows.push(...((data ?? []) as Row[]));
    if (!data || data.length < 1000) break;
  }
  const [{ data: inv }, { data: st }] = await Promise.all([
    supabase.from("inventory_levels").select("variant_id, product_title, variant_title, sku, available").order("product_title").order("variant_title"),
    supabase.from("integration_status").select("source, status, message, last_ok_at, last_run_at"),
  ]);
  return {
    rows,
    inventory: (inv ?? []).map((v) => ({ variant_id: v.variant_id, product: v.product_title, variant: v.variant_title, sku: v.sku, available: v.available })),
    integrations: (st ?? []) as IntegrationState[],
  };
}

export async function getDashboard(range: number, canSee: Record<Source, boolean>): Promise<Dashboard> {
  const to = localDate();
  const cur = span(to, range);
  const prev = span(addDays(cur[0], -1), range);
  const { rows, inventory, integrations } = await load(prev[0], to);
  const d = new Data(rows);

  const series = (dates: string[], f: (day: string) => number | null) => dates.map((date) => ({ date, value: f(date) }));
  const kpi = (k: Omit<Kpi, "value" | "previous" | "series" | "previousSeries">, total: (dates: string[]) => number | null, daily: (day: string) => number | null, needs: string): Kpi | null => {
    if (!canSee[k.source] || !d.has(k.source, needs, [...cur, ...prev])) return null;
    return { ...k, value: total(cur), previous: d.has(k.source, needs, prev) ? total(prev) : null, series: series(cur, daily), previousSeries: series(prev, daily) };
  };
  const S = (m: string, dates: string[]) => d.sum("shopify", m, dates);
  const K = (m: string, dates: string[], dim?: string) => d.sum("klaviyo", m, dates, dim);
  const C = (m: string, dates: string[]) => d.sum("commslayer", m, dates);
  // Conversion: daily rates weighted by sessions = converted sessions / sessions.
  const conv = (dates: string[]) => ratio(dates.reduce((a, x) => a + d.day("shopify", "conversion_rate", x) * d.day("shopify", "sessions", x), 0), S("sessions", dates));

  const kpis = [
    kpi({ key: "revenue", label: "Revenue", source: "shopify", format: "eur", goodWhenUp: true, definition: "Total sales in Shopify: gross sales − discounts − returns + shipping + taxes, per order date. Source: Shopify reports (ShopifyQL, sales)." },
      (x) => S("total_sales", x), (x) => d.day("shopify", "total_sales", x), "total_sales"),
    kpi({ key: "orders", label: "Orders", source: "shopify", format: "int", goodWhenUp: true, definition: "Number of orders placed. Source: Shopify reports (sales.orders)." },
      (x) => S("orders", x), (x) => d.day("shopify", "orders", x), "orders"),
    kpi({ key: "aov", label: "Average order value", source: "shopify", format: "eur", goodWhenUp: true, definition: "Total sales ÷ orders in the period. Source: Shopify reports." },
      (x) => ratio(S("total_sales", x), S("orders", x)), (x) => ratio(d.day("shopify", "total_sales", x), d.day("shopify", "orders", x)), "orders"),
    kpi({ key: "sessions", label: "Sessions", source: "shopify", format: "int", goodWhenUp: true, definition: "Online store sessions. Source: Shopify reports (sessions)." },
      (x) => S("sessions", x), (x) => d.day("shopify", "sessions", x), "sessions"),
    kpi({ key: "conversion", label: "Conversion rate", source: "shopify", format: "pct", goodWhenUp: true, definition: "Sessions that ended in an order ÷ all sessions (Shopify's daily rate, weighted by sessions). Source: Shopify reports." },
      conv, (x) => (d.day("shopify", "sessions", x) ? d.day("shopify", "conversion_rate", x) : null), "conversion_rate"),
    kpi({ key: "email", label: "Email revenue", source: "klaviyo", format: "eur", goodWhenUp: true, definition: "Placed Order value that Klaviyo attributes to email (flows and campaigns), using Klaviyo's attribution window. Can differ slightly from Klaviyo's own dashboard. Source: Klaviyo metric aggregates." },
      (x) => K("attributed_value", x, "email"), (x) => d.day("klaviyo", "attributed_value", x, "email"), "attributed_value"),
    kpi({ key: "tickets", label: "Support conversations", source: "commslayer", format: "int", goodWhenUp: false, definition: "New conversations in Commslayer (all channels). Source: Commslayer daily report." },
      (x) => C("conversations", x), (x) => d.day("commslayer", "conversations", x), "conversations"),
    kpi({ key: "frt", label: "First response time", source: "commslayer", format: "duration", goodWhenUp: false, definition: "Mean time from the customer's first message to the first reply (AI agent included), around the clock. Source: Commslayer daily report." },
      (x) => ratio(C("first_response_seconds", x), C("first_response_count", x)), (x) => ratio(d.day("commslayer", "first_response_seconds", x), d.day("commslayer", "first_response_count", x)), "first_response_count"),
    kpi({ key: "resolution", label: "Resolution time", source: "commslayer", format: "duration", goodWhenUp: false, definition: "Mean time from a conversation's start to being resolved, for conversations resolved in the period. Source: Commslayer daily report." },
      (x) => ratio(C("resolution_seconds", x), C("resolution_count", x)), (x) => ratio(d.day("commslayer", "resolution_seconds", x), d.day("commslayer", "resolution_count", x)), "resolution_count"),
    kpi({ key: "ai_share", label: "Handled fully by AI", source: "commslayer", format: "pct", goodWhenUp: true, definition: "Conversations the AI agent resolved without a human ÷ conversations the AI agent worked on (automated + handed over + manual). Source: Commslayer daily report." },
      (x) => ratio(C("ai_automated", x), C("ai_automated", x) + C("ai_handovers", x) + C("ai_manual", x)), (x) => ratio(d.day("commslayer", "ai_automated", x), d.day("commslayer", "ai_automated", x) + d.day("commslayer", "ai_handovers", x) + d.day("commslayer", "ai_manual", x)), "ai_automated"),
    kpi({ key: "csat", label: "Customer satisfaction", source: "commslayer", format: "pct", goodWhenUp: true, definition: "Share of CSAT survey answers that were satisfied. Source: Commslayer daily report." },
      (x) => ratio(C("csat_satisfied", x), C("csat_responses", x)), (x) => ratio(d.day("commslayer", "csat_satisfied", x), d.day("commslayer", "csat_responses", x)), "csat_responses"),
  ].filter((k): k is Kpi => !!k);

  const units = new Map(d.breakdown("shopify", "product_units", cur).map((p) => [p.name, p.value]));
  const nrRaw = canSee.shopify && d.has("shopify", "new_customer_orders", cur) ? { new: S("new_customer_orders", cur), returning: S("returning_customer_orders", cur) } : null;
  // No orders in the period → no split to show (a 0/0 bar would read as "100% returning").
  const nr = nrRaw && nrRaw.new + nrRaw.returning > 0 ? nrRaw : null;
  const sold = new Map(d.latestDims("shopify", "variant_units_30d", span(to, 7)).map((x) => [x.name, x.value]));
  const placed = K("placed_order_value", cur);

  return {
    range,
    dates: cur,
    kpis,
    topProducts: canSee.shopify ? d.breakdown("shopify", "product_sales", cur).slice(0, 6).map((p) => ({ ...p, units: units.get(p.name) ?? 0 })) : [],
    newVsReturning: nr,
    flows: canSee.klaviyo ? d.breakdown("klaviyo", "flow_value", cur).slice(0, 6) : [],
    emailShare: canSee.klaviyo && placed ? K("attributed_value", cur, "email") / placed : null,
    reasons: canSee.commslayer ? d.breakdown("commslayer", "reason_conversations", cur).slice(0, 8) : [],
    lists: canSee.klaviyo ? d.latestDims("klaviyo", "list_profiles", cur).slice(0, 6) : [],
    stock: inventory.map((v) => {
      const s30 = sold.get(`${v.product} — ${v.variant ?? "Default Title"}`) ?? 0;
      return { ...v, sold30: s30, daysCover: s30 > 0 ? Math.floor(v.available / (s30 / 30)) : null };
    }).sort((a, b) => (a.daysCover ?? 1e9) - (b.daysCover ?? 1e9)),
    integrations,
    canSee,
  };
}

/** One-line summary for the home dashboard: yesterday's revenue and orders, today's open support. */
export async function getHeadline(canSee: Record<Source, boolean>) {
  if (!canSee.shopify && !canSee.commslayer) return null;
  const dash = await getDashboard(7, canSee);
  return dash.kpis.filter((k) => ["revenue", "orders", "conversion", "tickets"].includes(k.key));
}
