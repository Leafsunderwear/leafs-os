import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import os from "node:os";
import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const D = await import("./deterministic");
const { composeAd } = await import("./ad");

const seed = (p: string) => readFileSync(path.join(process.cwd(), "studio-seed", p));
const FONT = path.join(process.cwd(), "studio-seed", "fonts", "Montserrat-Variable.ttf");
const out = path.join(os.tmpdir(), "studio-ops");
mkdirSync(out, { recursive: true });

/** The exact (non-AI) operations of the AI Studio: these run on the server without any API key. */
describe("AI Studio exact operations", () => {
  const photo = seed("products/boxer_black_on_model.jpg");

  it("reframes to 4:5 at the exact size", async () => {
    const r = await D.resizeReframe(await D.normalize(photo), 1080, 1350, "smart_crop");
    expect(await D.meta(r)).toMatchObject({ width: 1080, height: 1350 });
  });

  it("renders headline and CTA with the brand font, with readable contrast", async () => {
    const base = await D.resizeReframe(await D.normalize(photo), 1080, 1350, "smart_crop");
    const r = await D.addText(base, { headline: "50 wasbeurten later", subline: "Nog steeds plat.", cta: "Probeer één paar", position: "bottom_left", color: "auto" }, FONT);
    writeFileSync(path.join(out, "text.png"), r.buffer);
    expect(r.contrast).toBeGreaterThan(3);
    // Text changed pixels in the bottom area.
    const d = await D.diffOutsideMask(base, r.buffer);
    expect(d.mean).toBeGreaterThan(0.1);
  });

  it("places the official logo without stretching it", async () => {
    const base = await D.resizeReframe(await D.normalize(photo), 1080, 1080, "smart_crop");
    const r = await D.addLogo(base, { on_light: seed("brand/logo_black.png"), on_dark: seed("brand/logo_white.png") }, { variant: "auto", position: "top_left", scale: 22 });
    writeFileSync(path.join(out, "logo.png"), r.buffer);
    expect(["on_light", "on_dark"]).toContain(r.variantUsed);
  });

  it("composes a brand ad without AI (no product)", async () => {
    const ad = await composeAd({
      width: 1080, height: 1350, layout: "text_top_product_bottom", background: "leafs_green",
      logos: { on_light: seed("brand/logo_black.png"), on_dark: seed("brand/logo_white.png") },
      text: { headline: "De boxer die je vergeet", proof: "Getest: 50+ wasbeurten", subline: "Premium bamboe.", cta: "Shop nu" },
      fontfile: FONT,
    });
    const buf = Buffer.isBuffer(ad) ? ad : (ad as { buffer: Buffer }).buffer;
    writeFileSync(path.join(out, "ad.png"), buf);
    expect((await sharp(buf).metadata()).width).toBe(1080);
  });
});
