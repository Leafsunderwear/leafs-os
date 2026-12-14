import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

describe("finance helpers", () => {
  it("spreads monthly and yearly costs per day and puts one-off costs on their date", async () => {
    const { fixedCostOn } = await import("./finance");
    const costs = [
      { id: "a", name: "Tool", category: "software" as const, amount: 365, frequency: "yearly" as const, start_date: "2026-01-01", end_date: null, note: null },
      { id: "b", name: "Editor", category: "freelancers" as const, amount: 1000, frequency: "monthly" as const, start_date: "2026-12-10", end_date: "2026-12-20", note: null },
      { id: "c", name: "Logo", category: "other" as const, amount: 500, frequency: "one_off" as const, start_date: "2026-12-15", end_date: null, note: null },
    ];
    expect(fixedCostOn("2026-12-01", costs)).toBeCloseTo(1);
    expect(fixedCostOn("2026-12-15", costs)).toBeCloseTo(1 + (1000 * 12) / 365 + 500);
    expect(fixedCostOn("2026-12-21", costs)).toBeCloseTo(1);
  });

  it("forecasts the balance from the latest balance per account, planned payments and fixed costs", async () => {
    const { cashForecast } = await import("./finance");
    const f = cashForecast([
      { id: "1", date: "2026-12-01", kind: "balance", amount: 5000, account: "Main", description: null },
      { id: "2", date: "2026-12-10", kind: "balance", amount: 10000, account: "Main", description: null },
      { id: "3", date: "2026-12-12", kind: "out", amount: 4000, account: "Main", description: "Supplier" },
    ], [], 2, "2026-12-10")!;
    expect(f.opening).toBe(10000);
    expect(f.weeks[0].outflow).toBe(4000);
    expect(f.weeks[1].end).toBe(6000);
  });
});

describe("goal metrics", () => {
  it("computes totals and ratios over the goal's period", async () => {
    const { metricValue } = await import("./goal-metrics");
    const rows = [
      { source: "shopify", metric: "total_sales", date: "2026-12-01", dimension: "", value: 100 },
      { source: "shopify", metric: "total_sales", date: "2026-12-02", dimension: "", value: 200 },
      { source: "shopify", metric: "total_sales", date: "2026-11-30", dimension: "", value: 999 },
      { source: "meta", metric: "spend", date: "2026-12-01", dimension: "", value: 50 },
      { source: "meta", metric: "spend", date: "2026-12-02", dimension: "", value: 70 },
    ];
    expect(metricValue("revenue", rows, "2026-12-01", "2026-12-02")).toBe(300);
    expect(metricValue("mer", rows, "2026-12-01", "2026-12-02")).toBeCloseTo(2.5);
    expect(metricValue("roas", rows, "2026-12-01", "2026-12-02")).toBe(0);
  });
});
