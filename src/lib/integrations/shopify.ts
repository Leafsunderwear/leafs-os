import "server-only";
import { dateRange, fetchJson, num, type MetricRow } from "./types";

const API_VERSION = "2026-10";

export function shopifyConfigured() {
  return !!(process.env.SHOPIFY_STORE_DOMAIN && process.env.SHOPIFY_CLIENT_ID && process.env.SHOPIFY_CLIENT_SECRET);
}

function domain() {
  return process.env.SHOPIFY_STORE_DOMAIN!.replace(/^https?:\/\//, "").replace(/\/.*$/, "");
}

/** Dev Dashboard app → client credentials grant (token valid ~24h; we ask for a fresh one each sync). */
async function accessToken() {
  const r = await fetchJson(`https://${domain()}/admin/oauth/access_token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "client_credentials", client_id: process.env.SHOPIFY_CLIENT_ID!, client_secret: process.env.SHOPIFY_CLIENT_SECRET! }),
  });
  const b = (typeof r.body === "object" ? r.body : null) as { access_token?: string; error?: string; error_description?: string; errors?: unknown } | null;
  if (!r.ok || !b?.access_token) {
    // Show Shopify's own reason (never the secret): JSON error fields, or the start of a plain-text/HTML reply.
    const reason = b?.error_description ?? b?.error ?? (b?.errors ? JSON.stringify(b.errors) : null)
      ?? (typeof r.body === "string" ? r.body.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 160) : null);
    throw new Error(`Shopify sign-in failed (${r.status}) for ${domain()}: ${reason || "no reason given"}. Is the app installed on this store, and are the client ID and secret from the same app?`);
  }
  return b.access_token;
}

async function gql<T>(token: string, query: string): Promise<T> {
  const r = await fetchJson(`https://${domain()}/admin/api/${API_VERSION}/graphql.json`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Shopify-Access-Token": token },
    body: JSON.stringify({ query }),
  });
  const b = r.body as { data?: T; errors?: unknown } | null;
  if (!r.ok || !b?.data || (Array.isArray(b.errors) && b.errors.length)) {
    const msgs = Array.isArray(b?.errors) ? (b!.errors as { message?: string }[]).map((e) => e.message).filter(Boolean).join("; ") : "";
    throw new Error(`Shopify API error (${r.status}): ${(msgs || JSON.stringify(b?.errors ?? b)).slice(0, 300)}`);
  }
  return b.data;
}

type Table = { parseErrors: string[]; tableData: { columns: { name: string }[]; rows: Record<string, string>[] } | null };

async function shopifyql(token: string, q: string): Promise<Record<string, string>[]> {
  const d = await gql<{ r: Table }>(token, `{ r: shopifyqlQuery(query: ${JSON.stringify(q)}) { parseErrors tableData { columns { name } rows } } }`);
  if (!d.r) throw new Error("ShopifyQL returned nothing (no access to reports?)");
  if (d.r.parseErrors?.length) throw new Error(`ShopifyQL: ${d.r.parseErrors.join("; ")}`);
  return d.r.tableData?.rows ?? [];
}

const day = (v: string) => v.slice(0, 10);

/**
 * Daily figures from Shopify's own reports (ShopifyQL): sales, sessions, new vs returning,
 * per product; plus current stock per variant and units sold per variant in the last 30 days.
 */
export async function syncShopify(from: string, to: string) {
  const token = await accessToken();
  const rows: MetricRow[] = [];
  const push = (metric: string, date: string, value: unknown, dimension = "") => rows.push({ source: "shopify", metric, date, dimension, value: num(value) });

  // 30-day chunks keep every ShopifyQL answer under its 1,000-row limit.
  const days = dateRange(from, to);
  for (let i = 0; i < days.length; i += 30) {
    const a = days[i];
    const b = days[Math.min(i + 29, days.length - 1)];
    const span = `SINCE ${a} UNTIL ${b}`;
    const [sales, sessions, customers, products] = await Promise.all([
      shopifyql(token, `FROM sales SHOW gross_sales, discounts, returns, net_sales, shipping_charges, taxes, total_sales, orders, average_order_value TIMESERIES day ${span}`),
      shopifyql(token, `FROM sessions SHOW sessions, conversion_rate TIMESERIES day ${span}`),
      shopifyql(token, `FROM sales SHOW orders, total_sales GROUP BY new_or_returning_customer TIMESERIES day ${span}`),
      shopifyql(token, `FROM sales SHOW net_items_sold, total_sales GROUP BY product_title TIMESERIES day ${span} LIMIT 1000`),
    ]);
    for (const r of sales) for (const m of ["gross_sales", "discounts", "returns", "net_sales", "shipping_charges", "taxes", "total_sales", "orders", "average_order_value"]) push(m, day(r.day), r[m]);
    for (const r of sessions) { push("sessions", day(r.day), r.sessions); push("conversion_rate", day(r.day), r.conversion_rate); }
    for (const r of customers) {
      const k = (r.new_or_returning_customer ?? "").toLowerCase().startsWith("ret") ? "returning" : "new";
      push(`${k}_customer_orders`, day(r.day), r.orders);
      push(`${k}_customer_sales`, day(r.day), r.total_sales);
    }
    for (const r of products) {
      if (!r.product_title) continue;
      push("product_units", day(r.day), r.net_items_sold, r.product_title);
      push("product_sales", day(r.day), r.total_sales, r.product_title);
    }
  }

  // Stock: current units per variant, and units sold per variant in the last 30 days (for days of cover).
  const sold = await shopifyql(token, "FROM sales SHOW net_items_sold GROUP BY product_title, product_variant_title SINCE -29d UNTIL today LIMIT 1000");
  for (const r of sold) push("variant_units_30d", to, r.net_items_sold, `${r.product_title} — ${r.product_variant_title}`);

  const inventory: { variant_id: string; product_title: string; variant_title: string | null; sku: string | null; available: number }[] = [];
  let after: string | null = null;
  for (let page = 0; page < 20; page++) {
    type P = { productVariants: { nodes: { id: string; title: string; sku: string | null; inventoryQuantity: number | null; product: { title: string; status: string } }[]; pageInfo: { hasNextPage: boolean; endCursor: string | null } } };
    const d: P = await gql<P>(token, `{ productVariants(first: 100${after ? `, after: ${JSON.stringify(after)}` : ""}) { nodes { id title sku inventoryQuantity product { title status } } pageInfo { hasNextPage endCursor } } }`);
    for (const v of d.productVariants.nodes) {
      if (v.product.status !== "ACTIVE") continue;
      inventory.push({ variant_id: v.id, product_title: v.product.title, variant_title: v.title === "Default Title" ? null : v.title, sku: v.sku || null, available: num(v.inventoryQuantity) });
    }
    if (!d.productVariants.pageInfo.hasNextPage) break;
    after = d.productVariants.pageInfo.endCursor;
  }

  return { rows, inventory };
}

export interface ShopifyProductImage {
  mediaId: string;
  productTitle: string;
  productStatus: string;
  alt: string | null;
  url: string;
  width: number | null;
  height: number | null;
}

/** Every product photo in the store (active and draft products), for importing into the Asset Library. */
export async function listProductImages(max = 250): Promise<ShopifyProductImage[]> {
  const token = await accessToken();
  const out: ShopifyProductImage[] = [];
  let after: string | null = null;
  for (let page = 0; page < 10 && out.length < max; page++) {
    type R = { products: { pageInfo: { hasNextPage: boolean; endCursor: string | null }; nodes: { title: string; status: string;
      media: { nodes: { id: string; alt: string | null; mediaContentType: string; image?: { url: string; width: number | null; height: number | null } | null }[] } }[] } };
    const d: R = await gql<R>(token, `{ products(first: 50${after ? `, after: ${JSON.stringify(after)}` : ""}, query: "status:active OR status:draft") {
      pageInfo { hasNextPage endCursor }
      nodes { title status media(first: 20) { nodes { id alt mediaContentType ... on MediaImage { image { url width height } } } } } } }`);
    for (const p of d.products.nodes) for (const m of p.media.nodes) {
      if (m.mediaContentType !== "IMAGE" || !m.image?.url) continue;
      out.push({ mediaId: m.id, productTitle: p.title, productStatus: p.status, alt: m.alt, url: m.image.url, width: m.image.width, height: m.image.height });
    }
    if (!d.products.pageInfo.hasNextPage) break;
    after = d.products.pageInfo.endCursor;
  }
  return out.slice(0, max);
}
