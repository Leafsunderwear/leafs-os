import { describe, expect, it, vi } from "vitest";
import sharp from "sharp";

vi.mock("server-only", () => ({}));

describe("recreate a reference ad", async () => {
  const { recreatePrompt } = await import("./providers/recreate-ai");
  const { fitToFormat, placeLogoInBox } = await import("./ops/recreate");

  const adaptation = {
    ad_type: "comparison table",
    idea: "us vs. others checklist",
    layout: "headline on top, two columns, 3 rows",
    elements: [
      { role: "headline", reference: "smooche vs. others", leafs: "LEAFS vs. anderen", position: "top" },
      { role: "row_label", reference: "SPF 15", leafs: "Kruipt niet omhoog", position: "row 3" },
    ],
    brand_slot: "column header pill",
    products: "1 black boxer brief folded upright",
    others_item: "a plain grey generic boxer brief",
    palette: { background: "#005c28", surface: "#ffffff", text_on_background: "#ffffff", text_on_surface: "#1a1a1a", accent: "#005c28", notes: "periwinkle → Leafs Green" },
    icons: "checks in Leafs Green",
    dropped: ["SPF claim"],
    aspect: "4:5" as const,
    product_count: 1,
  };

  it("puts the exact LEAFS copy, palette and product rules in the image prompt — and none of their text", () => {
    const p = recreatePrompt(adaptation, { productCount: 1, colors: ["black"], aspect: "4:5" });
    expect(p).toContain('"LEAFS vs. anderen"');
    expect(p).toContain('"Kruipt niet omhoog"');
    expect(p).not.toContain("smooche");
    expect(p).not.toContain("SPF");
    expect(p).toContain("#005c28");
    expect(p).toContain("boxer briefs in black");
    expect(p).toContain("Leave that spot completely empty");
  });

  it("adds the art director's fixes on a retry", () => {
    expect(recreatePrompt(adaptation, { productCount: 1, colors: [], aspect: "4:5", fix: "Row 2 text is misspelled" })).toContain("Row 2 text is misspelled");
  });

  it("extends an ad to another format without cropping it, in its own edge colour", async () => {
    const square = await sharp({ create: { width: 400, height: 400, channels: 3, background: { r: 0, g: 92, b: 40 } } }).png().toBuffer();
    const story = await fitToFormat(square, 1080, 1920);
    const m = await sharp(story).metadata();
    expect([m.width, m.height]).toEqual([1080, 1920]);
    const { data } = await sharp(story).extract({ left: 10, top: 10, width: 1, height: 1 }).raw().toBuffer({ resolveWithObject: true });
    expect([data[0], data[1], data[2]]).toEqual([0, 92, 40]);
  });

  it("places the black logo on a light spot and the white logo on a dark spot", async () => {
    const half = await sharp({ create: { width: 400, height: 400, channels: 3, background: "#ffffff" } })
      .composite([{ input: await sharp({ create: { width: 400, height: 200, channels: 3, background: "#005c28" } }).png().toBuffer(), left: 0, top: 200 }])
      .png()
      .toBuffer();
    const logo = await sharp({ create: { width: 100, height: 30, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 1 } } }).png().toBuffer();
    const white = await sharp({ create: { width: 100, height: 30, channels: 4, background: { r: 255, g: 255, b: 255, alpha: 1 } } }).png().toBuffer();
    const top = await placeLogoInBox(half, { on_light: logo, on_dark: white }, [0.3, 0.05, 0.4, 0.1]);
    expect(top.placed && top.variant).toBe("on_light");
    const bottom = await placeLogoInBox(half, { on_light: logo, on_dark: white }, [0.3, 0.8, 0.4, 0.1]);
    expect(bottom.placed && bottom.variant).toBe("on_dark");
  });
});
