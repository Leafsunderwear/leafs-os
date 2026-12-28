import "server-only";
import sharp, { type OverlayOptions } from "sharp";
import { BRAND_COLORS } from "../../shared/brand";
import type { AdLayout } from "../../shared/catalog";
import { meta, regionLuminance, contrastRatio, hexLuminance, fontFamily, fontFileFor } from "./deterministic";

// Deterministic ad composition: brand background + product cutout + official logo + Mont text.

export type ConcreteLayout = Exclude<AdLayout, "auto">;
type Box = { x: number; y: number; w: number; h: number };
type Align = "left" | "centre";

export function layoutBoxes(layout: ConcreteLayout, W: number, H: number) {
  const portrait = H / W > 1.4;
  const px = (f: number) => Math.round(f * W);
  const py = (f: number) => Math.round(f * H);
  switch (layout) {
    case "text_left_product_right":
      return {
        logo: { x: px(0.07), y: py(0.06), w: px(0.26), align: "left" as Align },
        text: { x: px(0.07), y: py(portrait ? 0.2 : 0.22), w: px(portrait ? 0.6 : 0.47), h: py(portrait ? 0.3 : 0.66), align: "left" as Align },
        product: { x: px(portrait ? 0.3 : 0.52), y: py(portrait ? 0.48 : 0.12), w: px(portrait ? 0.72 : 0.5), h: py(portrait ? 0.54 : 0.9) },
        anchor: "bottom-right" as const,
      };
    case "text_top_product_center":
      return {
        logo: { x: px(0.37), y: py(0.05), w: px(0.26), align: "centre" as Align },
        text: { x: px(0.08), y: py(portrait ? 0.12 : 0.15), w: px(0.84), h: py(portrait ? 0.24 : 0.3), align: "centre" as Align },
        product: { x: px(0.08), y: py(portrait ? 0.4 : 0.48), w: px(0.84), h: py(portrait ? 0.56 : 0.5) },
        anchor: "center" as const,
      };
    case "product_top_text_bottom":
      return {
        logo: { x: px(0.37), y: py(0.05), w: px(0.26), align: "centre" as Align },
        text: { x: px(0.08), y: py(portrait ? 0.66 : 0.66), w: px(0.84), h: py(portrait ? 0.28 : 0.3), align: "centre" as Align },
        product: { x: px(0.06), y: py(portrait ? 0.12 : 0.13), w: px(0.88), h: py(portrait ? 0.52 : 0.5) },
        anchor: "center" as const,
      };
    case "text_top_product_bottom":
    default:
      return {
        logo: { x: px(0.37), y: py(0.05), w: px(0.26), align: "centre" as Align },
        text: { x: px(0.08), y: py(portrait ? 0.11 : 0.13), w: px(0.84), h: py(portrait ? 0.26 : 0.3), align: "centre" as Align },
        product: { x: px(0.06), y: py(portrait ? 0.4 : 0.45), w: px(portrait ? 1.06 : 0.96), h: py(portrait ? 0.62 : 0.57) },
        anchor: "bottom-right" as const,
      };
  }
}

export function adColors(bg: "leafs_green" | "pure_white" | "midnight_black") {
  const G = BRAND_COLORS.leafs_green.hex;
  const B = BRAND_COLORS.midnight_black.hex;
  const Wh = BRAND_COLORS.pure_white.hex;
  if (bg === "pure_white") return { bg: Wh, text: B, ctaBg: G, ctaFg: Wh, logo: "on_light" as const };
  if (bg === "midnight_black") return { bg: B, text: Wh, ctaBg: G, ctaFg: Wh, logo: "on_dark" as const };
  return { bg: G, text: Wh, ctaBg: Wh, ctaFg: G, logo: "on_dark" as const };
}

function esc(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

async function textImg(markup: string, px: number, width: number, align: Align, fontfile?: string) {
  const b = await sharp({
    text: { text: markup, font: `${fontFamily(fontfile)} ${px}px`, fontfile: fontFileFor(fontfile, markup.includes('font_weight="bold"')), width, align, rgba: true, dpi: 72, spacing: Math.round(px * 0.12) },
  })
    .png()
    .toBuffer();
  const m = await meta(b);
  return { input: b, width: m.width, height: m.height };
}

/** Headline / proof line / subline / CTA pill, stacked, shrunk until it fits the box. */
export async function renderTextBlock(
  t: { headline: string; proof: string; subline: string; cta: string },
  box: Box & { align: Align },
  colors: { text: string; ctaBg: string; ctaFg: string },
  base: number,
  fontfile?: string,
) {
  for (let scale = 1; scale >= 0.5; scale -= 0.08) {
    const b = Math.round(base * scale);
    const layers: { input: Buffer; width: number; height: number; gap: number }[] = [];
    if (t.headline.trim())
      layers.push({ ...(await textImg(`<span foreground="${colors.text}" font_weight="bold">${esc(t.headline.trim())}</span>`, Math.round(b * 1.9), box.w, box.align, fontfile)), gap: Math.round(b * 0.55) });
    if (t.proof.trim())
      layers.push({ ...(await textImg(`<span foreground="${colors.text}" font_weight="bold" letter_spacing="${Math.round(b * 60)}">${esc(t.proof.trim().toUpperCase())}</span>`, Math.round(b * 0.62), box.w, box.align, fontfile)), gap: Math.round(b * 0.45) });
    if (t.subline.trim())
      layers.push({ ...(await textImg(`<span foreground="${colors.text}">${esc(t.subline.trim())}</span>`, Math.round(b * 0.85), box.w, box.align, fontfile)), gap: Math.round(b * 0.7) });
    if (t.cta.trim()) {
      const size = Math.round(b * 0.75);
      const label = await textImg(`<span foreground="${colors.ctaFg}" font_weight="bold">${esc(t.cta.trim())}</span>`, size, box.w, "left", fontfile);
      const lb = await sharp(label.input).trim({ threshold: 0 }).png().toBuffer().catch(() => label.input);
      const lm = await meta(lb);
      const padX = Math.round(size * 1.2);
      const padY = Math.round(size * 0.65);
      const pw = lm.width + padX * 2;
      const ph = lm.height + padY * 2;
      const pill = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${pw}" height="${ph}"><rect width="${pw}" height="${ph}" rx="${Math.round(ph / 2)}" fill="${colors.ctaBg}"/></svg>`))
        .composite([{ input: lb, left: padX, top: padY }])
        .png()
        .toBuffer();
      layers.push({ input: pill, width: pw, height: ph, gap: 0 });
    }
    const total = layers.reduce((s, l, i) => s + l.height + (i < layers.length - 1 ? l.gap : 0), 0);
    if (total <= box.h || scale <= 0.52) {
      const comps: OverlayOptions[] = [];
      let y = box.y;
      for (const l of layers) {
        const x = box.align === "centre" ? box.x + Math.round((box.w - l.width) / 2) : box.x;
        comps.push({ input: l.input, left: Math.max(0, x), top: Math.max(0, y) });
        y += l.height + l.gap;
      }
      return { comps, height: total, overflow: total > box.h };
    }
  }
  return { comps: [], height: 0, overflow: true };
}

/** Bounding box of non-transparent pixels. */
async function alphaBBox(rgba: Buffer) {
  const { data, info } = await sharp(rgba).ensureAlpha().extractChannel(3).raw().toBuffer({ resolveWithObject: true });
  let minX = info.width, minY = info.height, maxX = -1, maxY = -1;
  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) {
      if (data[y * info.width + x] > 24) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return { left: 0, top: 0, width: info.width, height: info.height };
  return { left: minX, top: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
}

export async function composeAd(args: {
  width: number;
  height: number;
  layout: ConcreteLayout;
  background: "leafs_green" | "pure_white" | "midnight_black";
  productCutout?: Buffer; // RGBA; undefined = ad without product
  logos: { on_light?: Buffer; on_dark?: Buffer };
  text: { headline: string; proof: string; subline: string; cta: string };
  fontfile?: string;
  tune?: { productScale?: number; textScale?: number; offsetX?: number; offsetY?: number };
}) {
  const { width: W, height: H } = args;
  const c = adColors(args.background);
  const L = layoutBoxes(args.layout, W, H);
  const comps: OverlayOptions[] = [];
  const tune = { productScale: 1, textScale: 1, offsetX: 0, offsetY: 0, ...(args.tune ?? {}) };

  // Text first, so the product area can start right below it (no empty gap).
  const base = Math.round(W * (H / W > 1.4 ? 0.055 : 0.045) * tune.textScale * (args.productCutout ? 1 : 1.25));
  if (!args.productCutout) {
    // No product: centered text block in the middle of the canvas.
    L.text = { x: Math.round(W * 0.1), y: 0, w: Math.round(W * 0.8), h: Math.round(H * 0.6), align: "centre" };
    const probe = await renderTextBlock(args.text, L.text, c, base, args.fontfile);
    L.text.y = Math.round((H - probe.height) / 2 + H * 0.03);
  }
  const tb = await renderTextBlock(args.text, L.text, c, base, args.fontfile);
  const textBottom = L.text.y + tb.height;
  if ((args.layout === "text_top_product_bottom" || args.layout === "text_top_product_center") && textBottom + H * 0.03 < L.product.y) {
    const newTop = Math.round(textBottom + H * 0.03);
    L.product.h += L.product.y - newTop;
    L.product.y = newTop;
  }

  let prodBox = { left: 0, top: 0, width: 0, height: 0 };
  if (args.productCutout) {
  // Product: trim, fit into box, anchor, soft shadow.
  const bb = await alphaBBox(args.productCutout);
  const trimmed = await sharp(args.productCutout).extract(bb).png().toBuffer();
  const scale = Math.min(L.product.w / bb.width, L.product.h / bb.height) * tune.productScale;
  const pw = Math.max(1, Math.round(bb.width * scale));
  const ph = Math.max(1, Math.round(bb.height * scale));
  const prod = await sharp(trimmed).resize(pw, ph).png().toBuffer();
  let px = L.product.x + Math.round((L.product.w - pw) / 2);
  let py = L.product.y + Math.round((L.product.h - ph) / 2);
  if (L.anchor === "bottom-right") {
    px = L.product.x + L.product.w - pw;
    py = L.product.y + L.product.h - ph;
  }
  px += Math.round(tune.offsetX * W);
  py += Math.round(tune.offsetY * H);
  px = Math.min(Math.max(px, -Math.round(pw * 0.3)), W - Math.round(pw * 0.4));
  py = Math.min(Math.max(py, -Math.round(ph * 0.3)), H - Math.round(ph * 0.3));
  const left = Math.max(0, px);
  const top = Math.max(0, py);
  const cropL = left - px;
  const cropT = top - py;
  const visW = Math.min(pw - cropL, W - left);
  const visH = Math.min(ph - cropT, H - top);
  const prodVisible = await sharp(prod).extract({ left: cropL, top: cropT, width: visW, height: visH }).png().toBuffer();
  const shadowAlpha = await sharp(prodVisible).ensureAlpha().extractChannel(3).blur(Math.max(4, Math.round(W * 0.012))).linear(0.3, 0).raw().toBuffer();
  const shadow = await sharp({ create: { width: visW, height: visH, channels: 3, background: "#000000" } })
    .joinChannel(shadowAlpha, { raw: { width: visW, height: visH, channels: 1 } })
    .png()
    .toBuffer();
  const off = Math.round(W * 0.01);
  comps.push({ input: shadow, left: Math.min(W - 1, left + off), top: Math.min(H - 1, top + off) });
  comps.push({ input: prodVisible, left, top });
  prodBox = { left, top, width: visW, height: visH };
  }

  // Logo (official file, proportional, never recolored here).
  const logoBuf = args.logos[c.logo] ?? args.logos.on_light ?? args.logos.on_dark;
  let logoInfo: { variant: string; contrast: number } | undefined;
  if (logoBuf) {
    const lr = await sharp(logoBuf).resize({ width: L.logo.w }).png().toBuffer();
    comps.push({ input: lr, left: L.logo.x, top: L.logo.y });
    const logoHex = c.logo === "on_dark" ? BRAND_COLORS.pure_white.hex : BRAND_COLORS.midnight_black.hex;
    logoInfo = { variant: args.logos[c.logo] ? c.logo : "fallback", contrast: contrastRatio(hexLuminance(logoHex), hexLuminance(c.bg)) };
  }

  // Text on top of the product.
  comps.push(...tb.comps);

  const out = await sharp({ create: { width: W, height: H, channels: 3, background: c.bg } }).composite(comps).png().toBuffer();
  const textLum = await regionLuminance(out, L.text.x, L.text.y, L.text.w, Math.max(1, Math.min(tb.height, L.text.h)));
  return {
    buffer: out,
    textContrast: contrastRatio(hexLuminance(c.text), hexLuminance(c.bg)),
    textRegionLuminance: textLum,
    textOverflow: tb.overflow,
    logo: logoInfo,
    productBox: prodBox,
    textBox: L.text,
  };
}

/** Lifestyle ad: full-bleed AI scene + legibility gradient + official logo + Mont text (exact). */
export async function composeLifestyleAd(args: {
  width: number;
  height: number;
  layout: ConcreteLayout;
  scene: Buffer;
  logos: { on_light?: Buffer; on_dark?: Buffer };
  text: { headline: string; proof: string; subline: string; cta: string };
  fontfile?: string;
  tune?: { textScale?: number };
}) {
  const { width: W, height: H } = args;
  const L = layoutBoxes(args.layout, W, H);
  const textBottom = args.layout === "product_top_text_bottom";
  const textLeft = args.layout === "text_left_product_right";
  const bg = await sharp(args.scene).resize(W, H, { fit: "cover", position: sharp.strategy.attention }).removeAlpha().png().toBuffer();
  // Gradient behind the text zone so white text stays readable on any photo.
  const grad = textLeft
    ? `<linearGradient id="g" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#000" stop-opacity="0.75"/><stop offset="0.65" stop-color="#000" stop-opacity="0"/></linearGradient>`
    : textBottom
      ? `<linearGradient id="g" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#000" stop-opacity="0.75"/><stop offset="0.55" stop-color="#000" stop-opacity="0"/></linearGradient>`
      : `<linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0.75"/><stop offset="0.55" stop-color="#000" stop-opacity="0"/></linearGradient>`;
  const overlay = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><defs>${grad}</defs><rect width="${W}" height="${H}" fill="url(#g)"/></svg>`);
  const colors = { text: BRAND_COLORS.pure_white.hex, ctaBg: BRAND_COLORS.leafs_green.hex, ctaFg: BRAND_COLORS.pure_white.hex };
  const comps: OverlayOptions[] = [{ input: overlay }];
  const logoBuf = args.logos.on_dark ?? args.logos.on_light;
  if (logoBuf) {
    const lr = await sharp(logoBuf).resize({ width: L.logo.w }).png().toBuffer();
    const logoTop = textBottom ? Math.round(H * 0.05) : L.logo.y;
    comps.push({ input: lr, left: L.logo.x, top: logoTop });
  }
  const base = Math.round(W * (H / W > 1.4 ? 0.055 : 0.045) * (args.tune?.textScale ?? 1));
  const tb = await renderTextBlock(args.text, L.text, colors, base, args.fontfile);
  comps.push(...tb.comps);
  const out = await sharp(bg).composite(comps).png().toBuffer();
  // Measure contrast on the darkened photo under the text.
  const withGrad = await sharp(bg).composite([{ input: overlay }]).png().toBuffer();
  const lum = await regionLuminance(withGrad, L.text.x, L.text.y, L.text.w, Math.max(1, Math.min(tb.height || L.text.h, L.text.h)));
  return {
    buffer: out,
    textContrast: contrastRatio(hexLuminance(colors.text), lum),
    textOverflow: tb.overflow,
    logo: logoBuf ? { variant: args.logos.on_dark ? "on_dark" : "fallback", contrast: contrastRatio(hexLuminance(BRAND_COLORS.pure_white.hex), lum) } : undefined,
  };
}
