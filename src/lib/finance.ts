import "server-only";
import { isPreview } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { addDays, localDate } from "@/lib/time";

/** Unit costs and fees used to turn sales into a daily P&L. All amounts excl. VAT. */
export interface Assumptions {
  cogs_per_unit: number;                 // landed cost per item sold (product + inbound shipping + duties)
  cogs_overrides: { product: string; cost: number }[];
  fulfilment_per_order: number;          // pick, pack, packaging, outbound shipping paid to DayOne
  payment_fee_pct: number;               // e.g. 0.019 = 1.9% of the amount paid
  payment_fee_fixed: number;             // per order
  links: { title: string; url: string }[];
}
export const DEFAULT_ASSUMPTIONS: Assumptions = { cogs_per_unit: 0, cogs_overrides: [], fulfilment_per_order: 0, payment_fee_pct: 0, payment_fee_fixed: 0, links: [] };

export type CostCategory = "software" | "salaries" | "freelancers" | "marketing" | "fulfilment" | "office" | "finance" | "other";
export interface Cost { id: string; name: string; category: CostCategory; amount: number; frequency: "monthly" | "yearly" | "one_off"; start_date: string; end_date: string | null; note: string | null }
export interface CashEntry { id: string; date: string; kind: "balance" | "in" | "out"; amount: number; account: string | null; description: string | null }

export interface PnlDay {
  date: string; revenue: number; cogs: number; fees: number; fulfilment: number; ads: number;
  contribution: number; fixed: number; net: number; orders: number; units: number;
}

export async function getFinance(): Promise<{ assumptions: Assumptions; configured: boolean; costs: Cost[]; cash: CashEntry[] }> {
  if (isPreview) return { assumptions: DEMO_ASSUMPTIONS, configured: true, costs: DEMO_COSTS, cash: DEMO_CASH };
  const supabase = await createClient();
  const [{ data: s }, { data: costs }, { data: cash }] = await Promise.all([
    supabase.from("finance_settings").select("doc").eq("key", "assumptions").maybeSingle(),
    supabase.from("finance_costs").select("id, name, category, amount, frequency, start_date, end_date, note").order("category").order("name"),
    supabase.from("finance_cash").select("id, date, kind, amount, account, description").order("date"),
  ]);
  return {
    assumptions: { ...DEFAULT_ASSUMPTIONS, ...((s?.doc as Partial<Assumptions>) ?? {}) },
    configured: !!s,
    costs: (costs ?? []).map((c) => ({ ...c, amount: Number(c.amount) })) as Cost[],
    cash: (cash ?? []).map((c) => ({ ...c, amount: Number(c.amount) })) as CashEntry[],
  };
}

/** Fixed cost that falls on one day: monthly and yearly costs spread evenly, one-off costs on their date. */
export function fixedCostOn(day: string, costs: Cost[]) {
  let total = 0;
  for (const c of costs) {
    if (c.frequency === "one_off") { if (day === c.start_date) total += c.amount; continue; }
    if (day < c.start_date || (c.end_date && day > c.end_date)) continue;
    total += c.frequency === "monthly" ? (c.amount * 12) / 365 : c.amount / 365;
  }
  return total;
}

type Row = { source: string; metric: string; date: string; dimension: string; value: number };

async function loadRows(from: string, to: string): Promise<Row[]> {
  if (isPreview) {
    const { demoMetrics } = await import("@/lib/demo-metrics");
    return demoMetrics(from, to) as Row[];
  }
  const supabase = await createClient();
  const rows: Row[] = [];
  for (let offset = 0; offset < 50_000; offset += 1000) {
    const { data } = await supabase.from("metrics_daily").select("source, metric, date, dimension, value")
      .in("source", ["shopify", "meta"]).in("metric", ["net_sales", "shipping_charges", "total_sales", "orders", "product_units", "spend"])
      .gte("date", from).lte("date", to).order("date").order("metric").order("dimension").range(offset, offset + 999);
    rows.push(...((data ?? []) as Row[]));
    if (!data || data.length < 1000) break;
  }
  return rows;
}

/**
 * Daily P&L from live figures:
 * revenue = Shopify net sales (after discounts and returns, excl. VAT) + shipping charged;
 * contribution = revenue − cost of goods − payment fees − fulfilment − Meta ad spend;
 * net = contribution − fixed costs for that day.
 */
export async function getPnl(days: number, a: Assumptions, costs: Cost[], to = localDate()): Promise<PnlDay[]> {
  const from = addDays(to, -(days - 1));
  const rows = await loadRows(from, to);
  const by = new Map<string, number>();
  const units = new Map<string, number>();
  const cogsOverride = new Map(a.cogs_overrides.map((o) => [o.product.toLowerCase(), o.cost]));
  const cogs = new Map<string, number>();
  for (const r of rows) {
    const v = Number(r.value);
    if (r.metric === "product_units" && r.dimension) {
      units.set(r.date, (units.get(r.date) ?? 0) + v);
      cogs.set(r.date, (cogs.get(r.date) ?? 0) + v * (cogsOverride.get(r.dimension.toLowerCase()) ?? a.cogs_per_unit));
    } else if (!r.dimension) by.set(`${r.source}|${r.metric}|${r.date}`, (by.get(`${r.source}|${r.metric}|${r.date}`) ?? 0) + v);
  }
  const g = (s: string, m: string, d: string) => by.get(`${s}|${m}|${d}`) ?? 0;
  const out: PnlDay[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const orders = g("shopify", "orders", d);
    const revenue = g("shopify", "net_sales", d) + g("shopify", "shipping_charges", d);
    const fees = g("shopify", "total_sales", d) * a.payment_fee_pct + orders * a.payment_fee_fixed;
    const fulfilment = orders * a.fulfilment_per_order;
    const ads = g("meta", "spend", d);
    const c = cogs.get(d) ?? 0;
    const contribution = revenue - c - fees - fulfilment - ads;
    const fixed = fixedCostOn(d, costs);
    out.push({ date: d, revenue, cogs: c, fees, fulfilment, ads, contribution, fixed, net: contribution - fixed, orders, units: units.get(d) ?? 0 });
  }
  return out;
}

export function sumPnl(days: PnlDay[]) {
  const keys = ["revenue", "cogs", "fees", "fulfilment", "ads", "contribution", "fixed", "net", "orders", "units"] as const;
  return Object.fromEntries(keys.map((k) => [k, days.reduce((a, d) => a + d[k], 0)])) as Record<(typeof keys)[number], number>;
}

/**
 * Cash forecast per week from the latest bank balance: planned incoming and outgoing payments, minus
 * fixed costs. Future sales and ad spend are NOT included — it shows what is already committed.
 */
export function cashForecast(cash: CashEntry[], costs: Cost[], weeks = 13, today = localDate()) {
  const balances = cash.filter((c) => c.kind === "balance");
  if (!balances.length) return null;
  // Latest balance per account, summed.
  const latest = new Map<string, CashEntry>();
  for (const b of balances) {
    const k = b.account ?? "Main";
    const cur = latest.get(k);
    if (!cur || b.date > cur.date) latest.set(k, b);
  }
  const start = [...latest.values()].reduce((a, b) => (b.date > a ? b.date : a), "0000-00-00");
  let bal = [...latest.values()].reduce((a, b) => a + b.amount, 0);
  const out: { week: string; start: number; inflow: number; outflow: number; fixed: number; end: number }[] = [];
  let day = addDays(start, 1);
  for (let w = 0; w < weeks; w++) {
    const weekStart = day;
    let inflow = 0, outflow = 0, fixed = 0;
    for (let i = 0; i < 7; i++, day = addDays(day, 1)) {
      for (const c of cash) {
        if (c.date !== day || c.kind === "balance") continue;
        if (c.kind === "in") inflow += c.amount; else outflow += c.amount;
      }
      fixed += fixedCostOn(day, costs);
    }
    const begin = bal;
    bal = bal + inflow - outflow - fixed;
    out.push({ week: weekStart, start: begin, inflow, outflow, fixed, end: bal });
  }
  return { asOf: start, opening: out[0]?.start ?? bal, weeks: out, upcoming: cash.filter((c) => c.kind !== "balance" && c.date >= today).sort((a, b) => a.date.localeCompare(b.date)) };
}

// ---- demo (preview mode only) ----
const DEMO_ASSUMPTIONS: Assumptions = { cogs_per_unit: 6.5, cogs_overrides: [{ product: "Wash pouch", cost: 2.1 }], fulfilment_per_order: 4.2, payment_fee_pct: 0.019, payment_fee_fixed: 0.25, links: [{ title: "Budget 2027 (Google Sheets)", url: "https://docs.google.com/spreadsheets" }] };
const DEMO_COSTS: Cost[] = [
  { id: "c1", name: "Shopify", category: "software", amount: 36, frequency: "monthly", start_date: "2026-09-01", end_date: null, note: null },
  { id: "c2", name: "Klaviyo", category: "software", amount: 60, frequency: "monthly", start_date: "2026-09-01", end_date: null, note: null },
  { id: "c3", name: "Video editors (credits)", category: "freelancers", amount: 1200, frequency: "monthly", start_date: "2026-11-01", end_date: null, note: null },
  { id: "c4", name: "Accountant", category: "finance", amount: 1800, frequency: "yearly", start_date: "2026-10-01", end_date: null, note: null },
];
const DEMO_CASH: CashEntry[] = [
  { id: "k1", date: addDays(localDate(), -3), kind: "balance", amount: 48200, account: "Main", description: "Bank balance" },
  { id: "k2", date: addDays(localDate(), 12), kind: "out", amount: 14500, account: "Main", description: "Supplier — green boxer restock (50%)" },
  { id: "k3", date: addDays(localDate(), 40), kind: "out", amount: 14500, account: "Main", description: "Supplier — restock balance" },
  { id: "k4", date: addDays(localDate(), 20), kind: "in", amount: 3200, account: "Main", description: "VAT refund" },
];
