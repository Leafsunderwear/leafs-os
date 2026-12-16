import "server-only";
import { isPreview } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { localDate } from "@/lib/time";
import type { Goal } from "@/lib/types";

/** Figures a goal can follow automatically, from the Command Center's daily data. */
export const GOAL_METRICS = {
  revenue: { label: "Revenue (Shopify)", unit: "€" },
  net_sales: { label: "Net sales (Shopify)", unit: "€" },
  new_customers: { label: "New customers", unit: "#" },
  orders: { label: "Orders (Shopify)", unit: "#" },
  aov: { label: "Average order value", unit: "€" },
  conversion: { label: "Conversion rate", unit: "%" },
  sessions: { label: "Sessions", unit: "#" },
  email_revenue: { label: "Email revenue (Klaviyo)", unit: "€" },
  meta_spend: { label: "Meta ad spend", unit: "€" },
  roas: { label: "ROAS (Meta)", unit: "×" },
  mer: { label: "MER (revenue ÷ Meta spend)", unit: "×" },
} as const;
export type GoalMetric = keyof typeof GOAL_METRICS;

type Row = { source: string; metric: string; date: string; dimension: string; value: number };

/** Live value of a metric over [from, to]; percentages as 0–100 so they match the goal's unit. */
export function metricValue(metric: GoalMetric, rows: Row[], from: string, to: string): number | null {
  const sum = (s: string, m: string, dim = "") => rows.filter((r) => r.source === s && r.metric === m && r.dimension === dim && r.date >= from && r.date <= to).reduce((a, r) => a + Number(r.value), 0);
  const ratio = (a: number, b: number) => (b ? a / b : null);
  switch (metric) {
    case "revenue": return sum("shopify", "total_sales");
    case "net_sales": return sum("shopify", "net_sales");
    case "new_customers": return sum("shopify", "new_customer_orders");
    case "orders": return sum("shopify", "orders");
    case "aov": return ratio(sum("shopify", "total_sales"), sum("shopify", "orders"));
    case "sessions": return sum("shopify", "sessions");
    case "conversion": {
      const days = rows.filter((r) => r.source === "shopify" && r.metric === "sessions" && !r.dimension && r.date >= from && r.date <= to);
      const conv = days.reduce((a, d) => a + Number(d.value) * Number(rows.find((r) => r.source === "shopify" && r.metric === "conversion_rate" && r.date === d.date && !r.dimension)?.value ?? 0), 0);
      const r = ratio(conv, sum("shopify", "sessions"));
      return r === null ? null : r * 100;
    }
    case "email_revenue": return sum("klaviyo", "attributed_value", "email");
    case "meta_spend": return sum("meta", "spend");
    case "roas": return ratio(sum("meta", "purchase_value"), sum("meta", "spend"));
    case "mer": return ratio(sum("shopify", "total_sales"), sum("meta", "spend"));
  }
}

/**
 * Fills current_value of goals that follow a metric, from metric_start (or the goal's creation day)
 * up to today or the due date. Figures the user may not read (RLS) count as missing, not as zero.
 */
export async function withLiveValues<G extends Goal>(goals: G[]): Promise<G[]> {
  const live = goals.filter((g) => g.metric);
  if (!live.length) return goals;
  const today = localDate();
  const range = (g: Goal) => {
    const from = g.metric_start ?? (g.created_at ?? today).slice(0, 10);
    const to = g.due_date && g.due_date < today ? g.due_date : today;
    return { from, to };
  };
  const from = live.map((g) => range(g).from).sort()[0];
  let rows: Row[] = [];
  if (isPreview) {
    const { demoMetrics } = await import("@/lib/demo-metrics");
    rows = demoMetrics(from, today) as Row[];
  } else {
    const supabase = await createClient();
    for (let offset = 0; offset < 50_000; offset += 1000) {
      const { data } = await supabase.from("metrics_daily").select("source, metric, date, dimension, value")
        .in("metric", ["total_sales", "net_sales", "new_customer_orders", "orders", "sessions", "conversion_rate", "attributed_value", "spend", "purchase_value"])
        .gte("date", from).lte("date", today).order("date").order("source").order("metric").order("dimension").range(offset, offset + 999);
      rows.push(...((data ?? []) as Row[]));
      if (!data || data.length < 1000) break;
    }
  }
  return goals.map((g) => {
    if (!g.metric) return g;
    const { from: f, to } = range(g);
    const v = metricValue(g.metric as GoalMetric, rows, f, to);
    return { ...g, current_value: v === null ? g.current_value : Math.round(v * 100) / 100, live: v !== null };
  });
}
