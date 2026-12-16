import "server-only";
import { isPreview } from "@/lib/env";
import { fixedCostOn, getFinance, getPnl, sumPnl, type CostCategory, type PnlDay } from "@/lib/finance";
import { createClient } from "@/lib/supabase/server";
import { addDays, localDate } from "@/lib/time";

/**
 * Revenue & profit for the Data page (feedback 16 Dec: exact revenue and exact costs in one dashboard).
 * Revenue lines come straight from Shopify's sales report; costs come from Meta (ad spend, exact), the
 * fixed costs entered in Finance (exact), and the unit-cost assumptions in Finance (estimates per order/unit).
 */

const REVENUE_METRICS = ["gross_sales", "discounts", "returns", "net_sales", "shipping_charges", "taxes", "total_sales", "orders", "new_customer_orders", "returning_customer_orders"] as const;
type Metric = (typeof REVENUE_METRICS)[number] | "spend";

export interface RevenueDay {
  date: string; orders: number; gross: number; discounts: number; returns: number; net: number; shipping: number; taxes: number; total: number;
  ads: number; cogs: number; fees: number; fulfilment: number; contribution: number; fixed: number; profit: number;
}
export interface StatementLine { key: string; label: string; value: number; previous: number | null; kind: "add" | "less" | "total"; estimate?: boolean; note: string }
export interface Financials {
  range: number;
  hasRevenue: boolean;
  revenue: StatementLine[];
  profit: StatementLine[] | null;
  profitConfigured: boolean;
  days: RevenueDay[];
  fixedByCategory: { category: CostCategory; amount: number }[];
  totals: { orders: number; newOrders: number; aovNet: number | null; marginPct: number | null };
}

async function load(from: string, to: string) {
  const by = new Map<string, number>();
  if (isPreview) {
    const { demoMetrics } = await import("@/lib/demo-metrics");
    for (const r of demoMetrics(from, to)) if (!r.dimension) by.set(`${r.metric}|${r.date}`, (by.get(`${r.metric}|${r.date}`) ?? 0) + Number(r.value));
    return by;
  }
  const supabase = await createClient();
  for (let offset = 0; offset < 50_000; offset += 1000) {
    const { data } = await supabase.from("metrics_daily").select("source, metric, date, value")
      .in("source", ["shopify", "meta"]).in("metric", [...REVENUE_METRICS, "spend"]).eq("dimension", "")
      .gte("date", from).lte("date", to).order("date").order("metric").range(offset, offset + 999);
    for (const r of data ?? []) by.set(`${r.metric}|${r.date}`, (by.get(`${r.metric}|${r.date}`) ?? 0) + Number(r.value));
    if (!data || data.length < 1000) break;
  }
  return by;
}

const CATS: CostCategory[] = ["software", "salaries", "freelancers", "marketing", "fulfilment", "office", "finance", "other"];

export async function getFinancials(range: number, opts: { costs: boolean }): Promise<Financials> {
  const to = localDate();
  const from = addDays(to, -(range - 1));
  const prevTo = addDays(from, -1);
  const prevFrom = addDays(prevTo, -(range - 1));
  const by = await load(prevFrom, to);
  const g = (m: Metric, d: string) => by.get(`${m}|${d}`) ?? 0;
  const sum = (m: Metric, a: string, b: string) => { let t = 0; for (let d = a; d <= b; d = addDays(d, 1)) t += g(m, d); return t; };
  const hasPrev = [...by.keys()].some((k) => k.split("|")[1] < from);
  const both = (m: Metric) => ({ cur: sum(m, from, to), prev: hasPrev ? sum(m, prevFrom, prevTo) : null });

  // Shopify reports discounts and returns as negative amounts; the statement shows them as deductions.
  const L = (key: string, label: string, m: Metric, kind: StatementLine["kind"], note: string, flip = false): StatementLine => {
    const v = both(m);
    return { key, label, value: flip ? -v.cur : v.cur, previous: v.prev === null ? null : flip ? -v.prev : v.prev, kind, note };
  };
  const revenue = [
    L("gross", "Gross sales", "gross_sales", "add", "Product price × quantity, before discounts and returns, excl. VAT."),
    L("discounts", "Discounts", "discounts", "less", "Discount codes and automatic discounts.", true),
    L("returns", "Returns", "returns", "less", "Value of refunded items, on the day of the refund.", true),
    L("net", "Net sales", "net_sales", "total", "Gross sales − discounts − returns, excl. VAT."),
    L("shipping", "Shipping charged", "shipping_charges", "add", "Shipping paid by customers."),
    L("taxes", "VAT collected", "taxes", "add", "Taxes on orders. Not your money: it goes to the tax office."),
    L("total", "Total sales", "total_sales", "total", "Everything the customer paid: net sales + shipping + VAT. This is 'Revenue' elsewhere in Data."),
  ];
  const hasRevenue = [...by.keys()].some((k) => k.startsWith("total_sales|") || k.startsWith("gross_sales|"));

  let profit: StatementLine[] | null = null;
  let profitConfigured = false;
  let pnl: PnlDay[] = [];
  let fixedByCategory: Financials["fixedByCategory"] = [];
  if (opts.costs) {
    const fin = await getFinance();
    profitConfigured = fin.configured;
    const [cur, prev] = await Promise.all([getPnl(range, fin.assumptions, fin.costs, to), getPnl(range, fin.assumptions, fin.costs, prevTo)]);
    pnl = cur;
    const a = sumPnl(cur), b = hasPrev ? sumPnl(prev) : null;
    const P = (key: string, label: string, k: keyof typeof a, kind: StatementLine["kind"], note: string, estimate = false): StatementLine =>
      ({ key, label, value: a[k], previous: b ? b[k] : null, kind, note, estimate });
    const gm = { value: a.revenue - a.cogs - a.fees - a.fulfilment, previous: b ? b.revenue - b.cogs - b.fees - b.fulfilment : null };
    profit = [
      P("revenue", "Net revenue", "revenue", "total", "Net sales + shipping charged, excl. VAT. The money that is yours."),
      P("cogs", "Cost of goods", "cogs", "less", "Units sold × landed cost per unit, from the unit costs in Finance.", true),
      P("fees", "Payment fees", "fees", "less", "Total paid × fee % + fixed fee per order, from Finance.", true),
      P("fulfilment", "Fulfilment & packaging", "fulfilment", "less", "Orders × cost per order paid to DayOne, from Finance.", true),
      { key: "gross_margin", label: "Gross margin", value: gm.value, previous: gm.previous, kind: "total", note: "Net revenue − cost of goods − fees − fulfilment." },
      P("ads", "Meta ad spend", "ads", "less", "Exact spend from Meta Ads (0 until Meta is connected)."),
      P("contribution", "Contribution", "contribution", "total", "Gross margin − ad spend: what each period's sales leave to pay fixed costs."),
      P("fixed", "Fixed costs", "fixed", "less", "Monthly and yearly costs from Finance, spread per day; one-off costs on their date."),
      P("net", "Net profit", "net", "total", "Contribution − fixed costs, before corporate tax."),
    ];
    // Fixed costs per category over the period.
    fixedByCategory = CATS.map((category) => {
      let amount = 0;
      const list = fin.costs.filter((c) => c.category === category);
      for (let d = from; d <= to; d = addDays(d, 1)) amount += fixedCostOn(d, list);
      return { category, amount };
    }).filter((c) => c.amount > 0).sort((x, y) => y.amount - x.amount);
  }

  const days: RevenueDay[] = [];
  for (let d = to; d >= from; d = addDays(d, -1)) {
    const p = pnl.find((x) => x.date === d);
    days.push({
      date: d, orders: g("orders", d), gross: g("gross_sales", d), discounts: -g("discounts", d), returns: -g("returns", d), net: g("net_sales", d),
      shipping: g("shipping_charges", d), taxes: g("taxes", d), total: g("total_sales", d), ads: g("spend", d),
      cogs: p?.cogs ?? 0, fees: p?.fees ?? 0, fulfilment: p?.fulfilment ?? 0, contribution: p?.contribution ?? 0, fixed: p?.fixed ?? 0, profit: p?.net ?? 0,
    });
  }
  const orders = sum("orders", from, to);
  const netRev = sum("net_sales", from, to) + sum("shipping_charges", from, to);
  const net = profit?.find((l) => l.key === "net")?.value ?? null;
  return {
    range, hasRevenue, revenue, profit, profitConfigured, days, fixedByCategory,
    totals: { orders, newOrders: sum("new_customer_orders", from, to), aovNet: orders ? netRev / orders : null, marginPct: net !== null && netRev ? net / netRev : null },
  };
}
