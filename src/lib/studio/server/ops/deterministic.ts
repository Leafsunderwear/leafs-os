import "server-only";
import sharp from "sharp";
import type { Position, OutputFormat, QualityLevel } from "../../shared/catalog";
import { BRAND_COLORS } from "../../shared/brand";

/** Font family name matching the font file pango loads. */
export function fontFamily(fontfile?: string) {
  if (fontfile && /manrope/i.test(fontfile)) return "Manrope";
  return fontfile && /montserrat/i.test(fontfile) ? "Montserrat" : "Mont";
}

/** The bundled Manrope comes as separate weight files: pick the bold file for bold text. */
export function fontFileFor(fontfile: string | undefined, bold: boolean) {
  if (!fontfile || !/Manrope_400Regular\.ttf$/.test(fontfile)) return fontfile;
  return bold ? fontfile.replace("Manrope_400Regular.ttf", "Manrope_700Bold.ttf") : fontfile;
}

// Exact, reproducible pixel operations. No AI, no API keys.

export async function meta(buf: Buffer) {
  const m = await sharp(buf).metadata();
  return { width: m.width ?? 0, height: m.height ?? 0, format: m.format, hasAlpha: !!m.hasAlpha };
}

export async function normalize(buf: Buffer): Promise<Buffer> {
  // Apply EXIF rotation, convert to sRGB PNG for a stable working format.
  return sharp(buf).rotate().toColorspace("srgb").png().toBuffer();
}

const Q: Record<QualityLevel, number> = { preview: 70, production: 88, maximum: 95 };

export async function encode(buf: Buffer, format: OutputFormat, quality: QualityLevel) {
  const s = sharp(buf);
  if (format === "jpg") return s.flatten({ background: "#ffffff" }).jpeg({ quality: Q[quality], mozjpeg: true }).toBuffer();
  if (format === "webp") return s.webp({ quality: Q[quality], effort: 5 }).toBuffer();
  return s.png({ compressionLevel: 9 }).toBuffer();
}

export async function resizeReframe(
  buf: Buffer,
  width: number,
  height: number,
  method: "smart_crop" | "fit_pad",
  padColor: string = BRAND_COLORS.pure_white.hex,
) {
  if (method === "fit_pad") {
    return sharp(buf).resize(width, height, { fit: "contain", background: padColor }).png().toBuffer();
  }
  return sharp(buf).resize(width, height, { fit: "cover", position: sharp.strategy.attention }).png().toBuffer();
}

/** Place the original (scaled to fit) on a larger canvas and build a mask of the empty border to outpaint. */
export async function padForExtend(buf: Buffer, width: number, height: number) {
  const m = await meta(buf);
  // Fit inside target while keeping it as large as possible.
  const fit = Math.min(width / m.width, height / m.height);
  const w = Math.round(m.width * fit);
  const h = Math.round(m.height * fit);
  const left = Math.round((width - w) / 2);
  const top = Math.round((height - h) / 2);
  const placed = await sharp(buf).resize(w, h).png().toBuffer();
  const padded = await sharp({ create: { width, height, channels: 3, background: "#808080" } })
    .composite([{ input: placed, left, top }])
    .png()
    .toBuffer();
  // White = generate, black = keep. Shrink keep-area by 8px so the seam is blended.
  const inset = 8;
  const keep = await sharp({ create: { width: Math.max(1, w - inset * 2), height: Math.max(1, h - inset * 2), channels: 3, background: "#000000" } }).png().toBuffer();
  const mask = await sharp({ create: { width, height, channels: 3, background: "#ffffff" } })
    .composite([{ input: keep, left: left + inset, top: top + inset }])
    .png()
    .toBuffer();
  return { padded, mask, placed, left, top, w, h };
}

export interface Adjustments {
  brightness: number;
  contrast: number;
  saturation: number;
  warmth: number;
}

export async function adjust(buf: Buffer, a: Adjustments, mask?: Buffer) {
  let s = sharp(buf).removeAlpha();
  s = s.modulate({ brightness: 1 + a.brightness / 200, saturation: Math.max(0, 1 + a.saturation / 100) });
  if (a.contrast) {
    const k = 1 + a.contrast / 100;
    s = s.linear(k, 128 * (1 - k));
  }
  if (a.warmth) {
    const w = a.warmth / 400;
    s = s.recomb([
      [1 + w, 0, 0],
      [0, 1, 0],
      [0, 0, 1 - w],
    ]);
  }
  const adjusted = await s.png().toBuffer();
  if (!mask) return adjusted;
  return compositeMasked(buf, adjusted, mask, 6);
}

/** result = original outside mask, edited inside mask (feathered). Guarantees untouched pixels outside the mask. */
export async function compositeMasked(original: Buffer, edited: Buffer, mask: Buffer, featherPx = 4) {
  const m = await meta(original);
  const editedSized = await sharp(edited).resize(m.width, m.height, { fit: "fill" }).removeAlpha().png().toBuffer();
  let maskSharp = sharp(mask).resize(m.width, m.height, { fit: "fill" }).greyscale();
  if (featherPx > 0) maskSharp = maskSharp.blur(Math.max(0.3, featherPx / 2));
  const alpha = await maskSharp.raw().toBuffer();
  const editedWithAlpha = await sharp(editedSized)
    .joinChannel(alpha, { raw: { width: m.width, height: m.height, channels: 1 } })
    .png()
    .toBuffer();
  return sharp(original).removeAlpha().composite([{ input: editedWithAlpha }]).png().toBuffer();
}

/** Paste an RGBA cutout (same size as original) over a new background. */
export async function compositeCutout(background: Buffer, cutoutRGBA: Buffer, width: number, height: number) {
  const bg = await sharp(background).resize(width, height, { fit: "cover" }).removeAlpha().png().toBuffer();
  const cut = await sharp(cutoutRGBA).resize(width, height, { fit: "fill" }).ensureAlpha().png().toBuffer();
  return sharp(bg).composite([{ input: cut }]).png().toBuffer();
}

/** Turn an RGBA cutout into a white-on-black mask of the subject. */
export async function alphaToMask(cutoutRGBA: Buffer) {
  return sharp(cutoutRGBA).ensureAlpha().extractChannel(3).png().toBuffer();
}

function place(pos: Position, W: number, H: number, w: number, h: number, margin: number) {
  const [v, hz] = pos === "center" ? ["center", "center"] : pos.split("_");
  const x = hz === "left" ? margin : hz === "right" ? W - w - margin : Math.round((W - w) / 2);
  const y = v === "top" ? margin : v === "bottom" ? H - h - margin : Math.round((H - h) / 2);
  return { left: Math.max(0, x), top: Math.max(0, y) };
}

/** Mean relative luminance (0..1) of a region — used to pick black or white logo/text. */
export async function regionLuminance(buf: Buffer, left: number, top: number, width: number, height: number) {
  const m = await meta(buf);
  const w = Math.max(1, Math.min(width, m.width - left));
  const h = Math.max(1, Math.min(height, m.height - top));
  // stats() reads the input, not the pipeline: crop to a buffer first, otherwise the whole image is measured.
  const crop = await sharp(buf).removeAlpha().extract({ left, top, width: w, height: h }).png().toBuffer();
  const { channels } = await sharp(crop).stats();
  const lin = (c: number) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * lin(channels[0].mean) + 0.7152 * lin(channels[1].mean) + 0.0722 * lin(channels[2].mean);
}

export function contrastRatio(l1: number, l2: number) {
  const [a, b] = l1 > l2 ? [l1, l2] : [l2, l1];
  return (a + 0.05) / (b + 0.05);
}

export function hexLuminance(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}

/**
 * Logo files without transparency (JPG, or PNG with a solid white/green box) would be pasted as a
 * block. Make the solid background transparent (color sampled from the corners, soft edges) and
 * trim the empty margin so the size setting applies to the logo itself. Colors are not changed.
 */
export async function cleanLogo(logo: Buffer): Promise<Buffer> {
  const img = sharp(logo).ensureAlpha();
  const { data, info } = await img.raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const px = (x: number, y: number) => { const i = (y * w + x) * 4; return [data[i], data[i + 1], data[i + 2], data[i + 3]]; };
  const corners = [px(0, 0), px(w - 1, 0), px(0, h - 1), px(w - 1, h - 1)];
  const hasTransparency = corners.some((c) => c[3] < 250);
  let out: Buffer = logo;
  if (!hasTransparency) {
    const bg = [0, 1, 2].map((k) => corners.reduce((t, c) => t + c[k], 0) / 4);
    const uniform = corners.every((c) => Math.hypot(c[0] - bg[0], c[1] - bg[1], c[2] - bg[2]) < 24);
    if (uniform) {
      const lo = 18, hi = 70; // distance from the background color: below lo = transparent, above hi = solid
      for (let i = 0; i < data.length; i += 4) {
        const d = Math.hypot(data[i] - bg[0], data[i + 1] - bg[1], data[i + 2] - bg[2]);
        const a = d <= lo ? 0 : d >= hi ? 1 : (d - lo) / (hi - lo);
        data[i + 3] = Math.round(data[i + 3] * a);
      }
      out = await sharp(data, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer();
    }
  }
  try {
    return await sharp(out).trim({ threshold: 1 }).png().toBuffer();
  } catch {
    return sharp(out).png().toBuffer();
  }
}

export async function addLogo(
  buf: Buffer,
  logos: { on_light?: Buffer; on_dark?: Buffer },
  opts: { variant: "auto" | "on_light" | "on_dark"; position: Position; scale: number },
) {
  const m = await meta(buf);
  const margin = Math.round(Math.min(m.width, m.height) * 0.05);
  const targetW = Math.round((m.width * opts.scale) / 100);
  const probe = logos.on_light ?? logos.on_dark;
  if (!probe) throw new Error("No logo uploaded. Add the official logo files on the Brand rules tab.");
  const pm = await meta(await cleanLogo(probe));
  const targetH = Math.round((pm.height / pm.width) * targetW);
  const { left, top } = place(opts.position, m.width, m.height, targetW, targetH, margin);
  let variant = opts.variant;
  if (variant === "auto") {
    const lum = await regionLuminance(buf, left, top, targetW, targetH);
    variant = lum > 0.35 ? "on_light" : "on_dark";
  }
  const logo = await cleanLogo(logos[variant as "on_light" | "on_dark"] ?? probe);
  // Resize proportionally only — never stretch, recolor or redraw (brand rule logo.integrity).
  const resized = await sharp(logo).resize({ width: targetW }).png().toBuffer();
  const out = await sharp(buf).composite([{ input: resized, left, top }]).png().toBuffer();
  const lum = await regionLuminance(buf, left, top, targetW, targetH);
  return { buffer: out, variantUsed: variant, box: { left, top, width: targetW, height: targetH }, bgLuminance: lum };
}

function esc(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export async function addText(
  buf: Buffer,
  t: { headline: string; subline: string; cta: string; position: Position; color: "auto" | "midnight_black" | "pure_white" | "leafs_green" },
  fontfile?: string,
) {
  const m = await meta(buf);
  const margin = Math.round(Math.min(m.width, m.height) * 0.06);
  const boxW = Math.round(m.width * (m.width > m.height * 1.6 ? 0.34 : 0.62));
  const base = Math.round(Math.min(m.width, m.height) * 0.055);

  // Decide color from the background where the text will sit.
  const approxH = Math.round(base * 4);
  const approx = place(t.position, m.width, m.height, boxW, approxH, margin);
  const bgLum = await regionLuminance(buf, approx.left, approx.top, boxW, approxH);
  let colorId = t.color;
  if (colorId === "auto") colorId = bgLum > 0.35 ? "midnight_black" : "pure_white";
  const hex = BRAND_COLORS[colorId].hex;

  const layers: { input: Buffer; height: number; width: number }[] = [];
  const textImg = async (markup: string, size: number, weight: string) => {
    const img = sharp({
      text: {
        text: `<span foreground="${hex}" font_weight="${weight}">${markup}</span>`,
        font: `${fontFamily(fontfile)} ${size}px`,
        fontfile: fontFileFor(fontfile, weight === "bold"),
        width: boxW,
        rgba: true,
        dpi: 72,
        spacing: Math.round(size * 0.15),
      },
    });
    const b = await img.png().toBuffer();
    const mm = await meta(b);
    return { input: b, width: mm.width, height: mm.height };
  };
  if (t.headline.trim()) layers.push(await textImg(esc(t.headline.trim()), Math.round(base * 1.5), "bold"));
  if (t.subline.trim()) layers.push(await textImg(esc(t.subline.trim()), base, "normal"));
  if (t.cta.trim()) {
    // CTA as a Leafs Green pill with white text.
    const size = Math.round(base * 0.8);
    const label = sharp({
      text: {
        text: `<span foreground="${BRAND_COLORS.pure_white.hex}" font_weight="bold">${esc(t.cta.trim())}</span>`,
        font: `${fontFamily(fontfile)} ${size}px`,
        fontfile: fontFileFor(fontfile, true),
        rgba: true,
        dpi: 72,
      },
    });
    const lb = await label.png().toBuffer();
    const lm = await meta(lb);
    const padX = Math.round(size * 1.1);
    const padY = Math.round(size * 0.6);
    const pw = lm.width + padX * 2;
    const ph = lm.height + padY * 2;
    const bgHex = colorId === "leafs_green" ? BRAND_COLORS.midnight_black.hex : BRAND_COLORS.leafs_green.hex;
    const pill = await sharp(
      Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${pw}" height="${ph}"><rect width="${pw}" height="${ph}" rx="${Math.round(ph / 2)}" fill="${bgHex}"/></svg>`),
    )
      .composite([{ input: lb, left: padX, top: padY }])
      .png()
      .toBuffer();
    layers.push({ input: pill, width: pw, height: ph });
  }
  const gap = Math.round(base * 0.7);
  const totalH = layers.reduce((s, l) => s + l.height, 0) + gap * Math.max(0, layers.length - 1);
  const totalW = Math.max(...layers.map((l) => l.width));
  const { left, top } = place(t.position, m.width, m.height, totalW, totalH, margin);
  const alignRight = t.position.endsWith("right");
  const alignCenter = t.position.endsWith("center") || t.position === "center";
  let y = top;
  const comps = layers.map((l) => {
    const x = alignRight ? left + totalW - l.width : alignCenter ? left + Math.round((totalW - l.width) / 2) : left;
    const c = { input: l.input, left: Math.max(0, x), top: Math.max(0, y) };
    y += l.height + gap;
    return c;
  });
  const out = await sharp(buf).composite(comps).png().toBuffer();
  return {
    buffer: out,
    textColor: hex,
    contrast: contrastRatio(hexLuminance(hex), bgLum),
    box: { left, top, width: totalW, height: totalH },
  };
}

/** Pixel difference outside the mask: proves preserved regions are untouched. Returns mean and max abs diff (0..255). */
export async function diffOutsideMask(a: Buffer, b: Buffer, mask?: Buffer) {
  const m = await meta(a);
  const W = Math.min(m.width, 1024);
  const H = Math.round((m.height / m.width) * W);
  const ra = await sharp(a).resize(W, H, { fit: "fill" }).removeAlpha().raw().toBuffer();
  const rb = await sharp(b).resize(W, H, { fit: "fill" }).removeAlpha().raw().toBuffer();
  const rm = mask ? await sharp(mask).resize(W, H, { fit: "fill" }).greyscale().raw().toBuffer() : null;
  let sum = 0;
  let n = 0;
  let max = 0;
  for (let i = 0; i < W * H; i++) {
    if (rm && rm[i] > 8) continue; // inside (or near) mask edit area
    for (let c = 0; c < 3; c++) {
      const d = Math.abs(ra[i * 3 + c] - rb[i * 3 + c]);
      sum += d;
      if (d > max) max = d;
    }
    n += 3;
  }
  return { mean: n ? sum / n : 0, max, comparedPixels: n / 3 };
}

/** Laplacian variance as a simple sharpness indicator. */
export async function sharpness(buf: Buffer) {
  const { data, info } = await sharp(buf).resize({ width: 800, withoutEnlargement: true }).greyscale().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  let sum = 0;
  let sq = 0;
  let n = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const lap = 4 * data[i] - data[i - 1] - data[i + 1] - data[i - w] - data[i + w];
      sum += lap;
      sq += lap * lap;
      n++;
    }
  }
  const mean = sum / n;
  return sq / n - mean * mean;
}

export async function dilateMask(mask: Buffer, px: number) {
  // Approximate dilation: blur then threshold low.
  if (px <= 0) return mask;
  return sharp(mask).greyscale().blur(px).threshold(10).png().toBuffer();
}
