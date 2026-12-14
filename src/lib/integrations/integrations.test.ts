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

describe("Meta Ads sync", () => {
  it("counts purchases once (omni first), pages through results and never leaks the token in errors", async () => {
    vi.stubEnv("META_ACCESS_TOKEN", "SECRET_TOKEN");
    vi.stubEnv("META_AD_ACCOUNT_ID", "act_1234567890");
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      expect(url).toContain("/act_1234567890/insights");
      const level = new URL(url).searchParams.get("level");
      if (level === "account") {
        if (!new URL(url).searchParams.get("after")) {
          return json({ data: [{ date_start: "2026-12-05", spend: "100.5", impressions: "12000", inline_link_clicks: "150",
            actions: [{ action_type: "offsite_conversion.fb_pixel_purchase", value: "4" }, { action_type: "omni_purchase", value: "5" }],
            action_values: [{ action_type: "omni_purchase", value: "250" }, { action_type: "purchase", value: "250" }] }],
            paging: { next: `${url}&after=x` } });
        }
        return json({ data: [{ date_start: "2026-12-06", spend: "20", impressions: "3000", inline_link_clicks: "10", actions: [{ action_type: "purchase", value: "1" }], action_values: [{ action_type: "purchase", value: "45" }] }] });
      }
      return json({ data: [{ date_start: "2026-12-05", campaign_id: "1", campaign_name: "Prospecting", spend: "100.5", actions: [{ action_type: "omni_purchase", value: "5" }], action_values: [{ action_type: "omni_purchase", value: "250" }] }] });
    }));
    const { syncMeta } = await import("./meta");
    const out = await syncMeta("2026-12-05", "2026-12-06");
    const get = (m: string, date: string, dim = "") => out.rows.find((r) => r.metric === m && r.date === date && (r.dimension ?? "") === dim)?.value;
    expect(get("spend", "2026-12-05")).toBe(100.5);
    expect(get("purchases", "2026-12-05")).toBe(5);          // omni_purchase, not pixel + omni
    expect(get("purchase_value", "2026-12-05")).toBe(250);
    expect(get("purchases", "2026-12-06")).toBe(1);          // second page
    expect(get("campaign_purchase_value", "2026-12-05", "Prospecting")).toBe(250);

    vi.stubGlobal("fetch", vi.fn(async () => json({ error: { message: "Invalid OAuth access token - access_token=SECRET_TOKEN" } }, 400)));
    await expect(syncMeta("2026-12-05", "2026-12-06")).rejects.toThrow(/^(?!.*SECRET_TOKEN).*Invalid OAuth/);
  });
});
