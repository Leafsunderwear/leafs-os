import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

describe("ad library: only the tracked brands are fetched", async () => {
  const { fetchUrls, pageIdFrom, startScrape } = await import("./ad-library");
  const page = (id: number, merk: string, url: string, pagina_id: string | null, actief = true) =>
    ({ id, naam: `p${id}`, merk, url, actief, laatst_bijgewerkt: null, pagina_id });
  const brand = (merk: string, extra: Partial<Parameters<typeof fetchUrls>[0][number]> = {}) =>
    ({ merk, soort: "competitor" as const, actief: true, landen: ["NL", "BE"], alleen_actief: false, media: "all" as const, notities: null, pages: [], ...extra });

  it("reads the page id from an Ad Library link, a profile link or a bare number", () => {
    expect(pageIdFrom("https://www.facebook.com/ads/library/?active_status=all&view_all_page_id=123456789")).toBe("123456789");
    expect(pageIdFrom("https://www.facebook.com/profile.php?id=987654321")).toBe("987654321");
    expect(pageIdFrom(" 1122334455 ")).toBe("1122334455");
    expect(pageIdFrom("https://www.facebook.com/oddballs")).toBeNull();
  });

  it("builds one link per page per country with the brand's filters, and skips switched-off brands and pages", () => {
    const urls = fetchUrls([
      brand("OddBalls", { alleen_actief: true, media: "video", pages: [page(1, "OddBalls", "x", "111"), page(2, "OddBalls", "x", "222", false)] }),
      brand("Step One", { landen: ["ALL"], pages: [page(3, "Step One", "https://www.facebook.com/steponeau", null)] }),
      brand("Nike", { actief: false, pages: [page(4, "Nike", "x", "444")] }),
    ]);
    expect(urls).toHaveLength(3);
    expect(urls.map((u) => u.merk)).toEqual(["OddBalls", "OddBalls", "Step One"]);
    const nl = new URL(urls[0].url).searchParams;
    expect(nl.get("view_all_page_id")).toBe("111");
    expect(nl.get("country")).toBe("NL");
    expect(nl.get("active_status")).toBe("active");
    expect(nl.get("media_type")).toBe("video");
    expect(new URL(urls[1].url).searchParams.get("country")).toBe("BE");
    expect(urls[2].url).toBe("https://www.facebook.com/steponeau"); // no page id: the page link as is
    expect(urls.some((u) => u.url.includes("444"))).toBe(false);
  });

  it("refuses to fetch while the module is in progress", async () => {
    await expect(startScrape({ limitPerPage: 100, period: "last30d", startedBy: "test" })).rejects.toThrow(/in progress/);
  });
});
