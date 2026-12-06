import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe("Shopify sync", () => {
  it("turns ShopifyQL rows and variants into daily figures and stock", async () => {
    vi.stubEnv("SHOPIFY_STORE_DOMAIN", "leafs.myshopify.com");
    vi.stubEnv("SHOPIFY_CLIENT_ID", "id");
    vi.stubEnv("SHOPIFY_CLIENT_SECRET", "secret");
    const calls: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      calls.push(url);
      if (url.endsWith("/admin/oauth/access_token")) return json({ access_token: "tok", expires_in: 86399 });
      const q = JSON.parse(String(init?.body)).query as string;
      const table = (rows: unknown[]) => json({ data: { r: { parseErrors: [], tableData: { columns: [], rows } } } });
      if (q.includes("FROM sales SHOW gross_sales")) return table([{ day: "2026-12-05", total_sales: "120.50", orders: "3", gross_sales: "130", discounts: "-9.5", returns: "0", net_sales: "120.5", shipping_charges: "0", taxes: "0", average_order_value: "40.17" }]);
      if (q.includes("FROM sessions")) return table([{ day: "2026-12-05", sessions: "150", conversion_rate: "0.02" }]);
      if (q.includes("new_or_returning_customer")) return table([{ day: "2026-12-05", new_or_returning_customer: "New", orders: "2", total_sales: "80" }, { day: "2026-12-05", new_or_returning_customer: "Returning", orders: "1", total_sales: "40.5" }]);
      if (q.includes("GROUP BY product_title TIMESERIES")) return table([{ day: "2026-12-05", product_title: "LEAFS Boxer — Black", net_items_sold: "5", total_sales: "120.5" }]);
      if (q.includes("product_variant_title")) return table([{ product_title: "LEAFS Boxer — Black", product_variant_title: "M", net_items_sold: "30" }]);
      if (q.includes("productVariants")) return json({ data: { productVariants: { nodes: [{ id: "gid://shopify/ProductVariant/1", title: "M", sku: "LF-BLK-M", inventoryQuantity: 42, product: { title: "LEAFS Boxer — Black", status: "ACTIVE" } }], pageInfo: { hasNextPage: false, endCursor: null } } } });
      throw new Error(`unexpected ${q}`);
    }));
    const { syncShopify } = await import("./shopify");
    const out = await syncShopify("2026-12-05", "2026-12-05");
    const get = (m: string, dim = "") => out.rows.find((r) => r.metric === m && (r.dimension ?? "") === dim)?.value;
    expect(get("total_sales")).toBe(120.5);
    expect(get("sessions")).toBe(150);
    expect(get("returning_customer_orders")).toBe(1);
    expect(get("product_sales", "LEAFS Boxer — Black")).toBe(120.5);
    expect(get("variant_units_30d", "LEAFS Boxer — Black — M")).toBe(30);
    expect(out.inventory).toEqual([{ variant_id: "gid://shopify/ProductVariant/1", product_title: "LEAFS Boxer — Black", variant_title: "M", sku: "LF-BLK-M", available: 42 }]);
    expect(calls[0]).toBe("https://leafs.myshopify.com/admin/oauth/access_token");
  });
});

describe("Commslayer sync", () => {
  it("waits for a report that is still being prepared, then reads daily facts", async () => {
    vi.stubEnv("COMMSLAYER_API_TOKEN", "t");
    let pending = true;
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      if (url.includes("group_by=account")) {
        if (pending) { pending = false; return json({ error: { code: "report_pending" } }, 503, { "retry-after": "0" }); }
        return json({ data: [{ date: "2026-12-05", conversations: 7, first_response_seconds: 3600, first_response_count: 6, csat_responses: 2, csat_satisfied: 2 }] });
      }
      if (url.includes("group_by=contact_reason")) return json({ data: [{ date: "2026-12-05", group: { id: 3, name: "Where is my order" }, conversations: 4 }] });
      if (url.endsWith("/account")) return json({ data: { id: 99, name: "LEAFS" } });
      throw new Error(url);
    }));
    const { syncCommslayer } = await import("./commslayer");
    const out = await syncCommslayer("2026-12-05", "2026-12-05");
    expect(out.rows.find((r) => r.metric === "conversations")?.value).toBe(7);
    expect(out.rows.find((r) => r.metric === "reason_conversations")?.dimension).toBe("Where is my order");
    expect(out.details).toEqual({ account_id: 99, account_name: "LEAFS" });
  });
});
