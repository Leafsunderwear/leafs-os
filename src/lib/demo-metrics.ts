/** Demonstration figures for the Command Center (preview mode only; the app labels them as demo). */
import { addDays } from "@/lib/time";
import type { IntegrationState, Row } from "@/lib/command-center";

// Deterministic pseudo-random so screenshots are stable.
function rand(seed: number) {
  const x = Math.sin(seed * 9301 + 49297) * 233280;
  return x - Math.floor(x);
}

export function demoMetrics(from: string, to: string): Row[] {
  const rows: Row[] = [];
  const push = (source: Row["source"], metric: string, date: string, value: number, dimension = "") => rows.push({ source, metric, date, dimension, value });
  let i = 0;
  for (let d = from; d <= to; d = addDays(d, 1), i++) {
    const wd = new Date(`${d}T12:00:00Z`).getUTCDay();
    const trend = 1 + i / 400;
    const r = rand(i + 1);
    const sessions = Math.round((620 + (wd === 0 || wd === 6 ? 140 : 0) + r * 180) * trend);
    const cr = 0.017 + rand(i + 7) * 0.008;
    const orders = Math.max(1, Math.round(sessions * cr));
    const aov = 41 + rand(i + 3) * 14;
    const total = orders * aov;
    push("shopify", "sessions", d, sessions);
    push("shopify", "conversion_rate", d, cr);
    push("shopify", "orders", d, orders);
    push("shopify", "total_sales", d, Math.round(total * 100) / 100);
    push("shopify", "net_sales", d, Math.round((total / 1.21) * 100) / 100);
    const ret = Math.round(orders * (0.12 + rand(i + 5) * 0.1));
    push("shopify", "new_customer_orders", d, orders - ret);
    push("shopify", "returning_customer_orders", d, ret);
    push("shopify", "product_sales", d, total * 0.58, "LEAFS Boxer — Black");
    push("shopify", "product_sales", d, total * 0.3, "LEAFS Boxer — Green");
    push("shopify", "product_sales", d, total * 0.12, "Wash pouch");
    push("shopify", "product_units", d, Math.round(orders * 1.9), "LEAFS Boxer — Black");
    push("shopify", "product_units", d, Math.round(orders * 1.0), "LEAFS Boxer — Green");
    push("shopify", "product_units", d, Math.round(orders * 0.3), "Wash pouch");
    const email = total * (0.18 + rand(i + 11) * 0.08);
    push("klaviyo", "placed_order_value", d, total);
    push("klaviyo", "attributed_value", d, email, "email");
    push("klaviyo", "flow_value", d, email * 0.45, "Welcome series");
    push("klaviyo", "flow_value", d, email * 0.3, "Abandoned checkout");
    push("klaviyo", "flow_value", d, email * 0.15, "Browse abandonment");
    push("klaviyo", "flow_value", d, email * 0.1, "Back in stock — Green");
    const conv = Math.round(6 + rand(i + 13) * 9);
    push("commslayer", "conversations", d, conv);
    push("commslayer", "first_response_seconds", d, conv * (900 + rand(i + 17) * 2400));
    push("commslayer", "first_response_count", d, conv);
    push("commslayer", "resolution_seconds", d, conv * (3600 * (3 + rand(i + 23) * 10)));
    push("commslayer", "resolution_count", d, conv);
    const ai = Math.round(conv * 0.7);
    push("commslayer", "ai_automated", d, Math.round(ai * (0.45 + rand(i + 29) * 0.2)));
    push("commslayer", "ai_handovers", d, Math.round(ai * 0.3));
    push("commslayer", "ai_manual", d, Math.round(ai * 0.1));
    push("commslayer", "csat_responses", d, Math.round(conv * 0.3));
    push("commslayer", "csat_satisfied", d, Math.round(conv * 0.3 * (0.8 + rand(i + 19) * 0.18)));
    push("commslayer", "reason_conversations", d, Math.round(conv * 0.4), "Where is my order");
    push("commslayer", "reason_conversations", d, Math.round(conv * 0.25), "Size & fit");
    push("commslayer", "reason_conversations", d, Math.round(conv * 0.15), "Return / exchange");
    push("commslayer", "reason_conversations", d, Math.round(conv * 0.1), "Green back in stock");
    const spend = Math.round((260 + rand(i + 31) * 120) * trend);
    const impressions = Math.round(spend / (7 + rand(i + 37) * 3) * 1000);
    const purchases = Math.round(orders * (0.55 + rand(i + 41) * 0.2));
    push("meta", "spend", d, spend);
    push("meta", "impressions", d, impressions);
    push("meta", "link_clicks", d, Math.round(impressions * (0.009 + rand(i + 43) * 0.005)));
    push("meta", "purchases", d, purchases);
    push("meta", "purchase_value", d, Math.round(purchases * aov * 100) / 100);
    for (const [name, share, eff] of [["Prospecting — UGC hooks", 0.5, 0.8], ["Retargeting — 30d", 0.2, 1.9], ["Static tests — Q1", 0.3, 0.9]] as const) {
      push("meta", "campaign_spend", d, spend * share, name);
      push("meta", "campaign_purchases", d, purchases * share * eff, name);
      push("meta", "campaign_purchase_value", d, purchases * share * eff * aov, name);
    }
  }
  push("klaviyo", "list_profiles", to, 4820, "Newsletter");
  push("klaviyo", "list_profiles", to, 1310, "Back in stock — Green");
  push("shopify", "variant_units_30d", to, 160, "LEAFS Boxer — Black — M");
  push("shopify", "variant_units_30d", to, 140, "LEAFS Boxer — Black — L");
  push("shopify", "variant_units_30d", to, 0, "LEAFS Boxer — Green — M");
  push("shopify", "variant_units_30d", to, 60, "LEAFS Boxer — Black — XL");
  return rows;
}

export const demoInventory = [
  { variant_id: "v1", product: "LEAFS Boxer — Black", variant: "M", sku: "LF-BLK-M", available: 74 },
  { variant_id: "v2", product: "LEAFS Boxer — Black", variant: "L", sku: "LF-BLK-L", available: 212 },
  { variant_id: "v3", product: "LEAFS Boxer — Black", variant: "XL", sku: "LF-BLK-XL", available: 15 },
  { variant_id: "v4", product: "LEAFS Boxer — Green", variant: "M", sku: "LF-GRN-M", available: 0 },
];

const ago = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
export const demoIntegrations: IntegrationState[] = [
  { source: "shopify", status: "ok", message: "Demonstration data", last_ok_at: ago(180), last_run_at: ago(180) },
  { source: "klaviyo", status: "ok", message: "Demonstration data", last_ok_at: ago(180), last_run_at: ago(180) },
  { source: "commslayer", status: "ok", message: "Demonstration data", last_ok_at: ago(180), last_run_at: ago(180) },
  { source: "meta", status: "ok", message: "Demonstration data", last_ok_at: ago(180), last_run_at: ago(180) },
];
