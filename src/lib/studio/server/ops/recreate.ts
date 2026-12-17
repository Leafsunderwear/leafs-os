import "server-only";
import sharp from "sharp";
import { contrastRatio, meta, regionLuminance } from "./deterministic";

/** Average colour of the outer border — used to extend a finished ad onto another format without cropping it. */
async function edgeColor(buf: Buffer) {
  const m = await meta(buf);
  const t = Math.max(2, Math.round(Math.min(m.width, m.height) * 0.02));
  const strips = [
    { left: 0, top: 0, width: m.width, height: t },
    { left: 0, top: m.height - t, width: m.width, height: t },
  ];
  const means = await Promise.all(strips.map(async (r) => (await sharp(await sharp(buf).removeAlpha().extract(r).png().toBuffer()).stats()).channels.map((c) => c.mean)));
  const [r, g, b] = [0, 1, 2].map((i) => Math.round((means[0][i] + means[1][i]) / 2));
  return { r, g, b };
}

/**
 * Put a finished ad on a W×H canvas. Same aspect → plain resize. Other aspect → the whole ad is kept
 * (never cropped: text and table rows would be cut) and the canvas is extended in the ad's own edge colour.
 */
export async function fitToFormat(buf: Buffer, W: number, H: number): Promise<Buffer> {
  const m = await meta(buf);
  const same = Math.abs(m.width / m.height - W / H) < 0.02;
  if (same) return sharp(buf).resize(W, H, { fit: "cover" }).png().toBuffer();
  const bg = await edgeColor(buf);
  const inner = await sharp(buf).resize(W, H, { fit: "inside" }).png().toBuffer();
  const im = await meta(inner);
  return sharp({ create: { width: W, height: H, channels: 3, background: bg } })
    .composite([{ input: inner, left: Math.round((W - im.width) / 2), top: Math.round((H - im.height) / 2) }])
    .png()
    .toBuffer();
}

/**
 * Place the official logo file inside a box (fractions of the image), proportionally — never stretched,
 * recoloured or redrawn. The variant with the highest contrast against that spot is used.
 */
export async function placeLogoInBox(
  buf: Buffer,
  logos: { on_light?: Buffer; on_dark?: Buffer },
  box: [number, number, number, number] | null,
) {
  const probe = logos.on_light ?? logos.on_dark;
  if (!probe) return { buffer: buf, placed: false as const };
  const m = await meta(buf);
  // Default: top centre, 26% wide.
  const [fx, fy, fw, fh] = box ?? [0.37, 0.04, 0.26, 0.07];
  const bw = Math.max(40, Math.round(fw * m.width));
  const bh = Math.max(20, Math.round(fh * m.height));
  const bx = Math.min(m.width - bw, Math.max(0, Math.round(fx * m.width)));
  const by = Math.min(m.height - bh, Math.max(0, Math.round(fy * m.height)));
  const lum = await regionLuminance(buf, bx, by, bw, bh);
  const variant = lum > 0.35 ? "on_light" : "on_dark";
  const logo = logos[variant] ?? probe;
  // Fit inside the box with clear space (logo rule: keep clear space around the mark).
  const resized = await sharp(logo).resize({ width: Math.round(bw * 0.8), height: Math.round(bh * 0.7), fit: "inside" }).png().toBuffer();
  const lm = await meta(resized);
  const left = bx + Math.round((bw - lm.width) / 2);
  const top = by + Math.round((bh - lm.height) / 2);
  const out = await sharp(buf).composite([{ input: resized, left, top }]).png().toBuffer();
  const logoLum = variant === "on_light" ? 0.01 : 1; // black logo on light, white logo on dark
  return { buffer: out, placed: true as const, variant, contrast: contrastRatio(lum, logoLum) };
}
