import "server-only";
import { FAL_MODELS } from "./models";
import sharp from "sharp";
import { runFal, imageUrls, download } from "./fal";

// fal rejects request bodies that are too large (413). Images go inline as data URIs, so
// full-size PNG product photos quickly add up. Shrink them to what the model can use anyway.
const MAX_BODY = 8 * 1024 * 1024;

async function shrinkDataUri(uri: string, maxSide: number, quality: number): Promise<string> {
  const m = /^data:([^;]+);base64,([A-Za-z0-9+/=\s]*)$/.exec(uri);
  if (!m) return uri; // already a URL
  const img = sharp(Buffer.from(m[2], "base64")).rotate();
  const meta = await img.metadata();
  // Many PNGs carry an alpha channel that is fully opaque; only real cut-outs stay PNG.
  const transparent = !!meta.hasAlpha && !(await img.clone().stats()).isOpaque;
  const resized = img.resize({ width: maxSide, height: maxSide, fit: "inside", withoutEnlargement: true });
  const buf = transparent
    ? await resized.png({ compressionLevel: 9 }).toBuffer()
    : await resized.flatten({ background: "#ffffff" }).jpeg({ quality, mozjpeg: true }).toBuffer();
  return `data:image/${transparent ? "png" : "jpeg"};base64,${buf.toString("base64")}`;
}

/** Make the images small enough for one fal request; steps down until the total fits. */
export async function fitForFal(images: string[]): Promise<string[]> {
  let out = images;
  for (const [side, q] of [[2048, 90], [1536, 85], [1024, 80], [768, 75]] as const) {
    out = await Promise.all(images.map((u) => shrinkDataUri(u, side, q)));
    if (out.reduce((t, u) => t + u.length, 0) <= MAX_BODY) return out;
  }
  return out;
}

// Image generation/editing with automatic fallback when a model's content filter blocks the request.

export function isContentPolicy(e: unknown) {
  // no_media_generated: Nano Banana returns nothing, mostly because its safety filter refused
  // (e.g. underwear on a model, or "remove the watermark"). Treat it like a block: try FLUX.
  return /content_policy_violation|content checker|model_moderated|no_media_generated/i.test((e as Error)?.message ?? "");
}

const BLOCKED_BOTH =
  "Both AI models' content filters blocked this image. This happens with underwear imagery even when it is clean. Try: describe it as a product/fashion photo, avoid describing bodies or skin, or use a flat-lay product photo as reference.";

/** Model unavailable (renamed, not enabled on this fal account, temporarily down): try the previous model. */
function isUnavailable(e: unknown) {
  return /\((404|403|410|502|503)\)|not found|application.*does not exist/i.test((e as Error)?.message ?? "");
}

export interface AiResult {
  images: Buffer[];
  model: string;
  fellBack: boolean;
}

/** Edit / generate from reference images. images = data URIs. */
export async function aiEdit(images: string[], prompt: string, n: number, opts: { aspect?: string; onProgress?: (m: string) => void } = {}): Promise<AiResult> {
  const pr = opts.onProgress;
  images = await fitForFal(images);
  try {
    try {
      const out = await runFal(FAL_MODELS.edit.id, FAL_MODELS.edit.input(images, prompt, n, opts.aspect), pr);
      return { images: await Promise.all(imageUrls(out).map(download)), model: FAL_MODELS.edit.id, fellBack: false };
    } catch (e) {
      if (!isUnavailable(e)) throw e;
      pr?.("Nano Banana 3 unavailable — using Nano Banana Pro");
      const out = await runFal(FAL_MODELS.previousEdit.id, FAL_MODELS.previousEdit.input(images, prompt, n, opts.aspect), pr);
      return { images: await Promise.all(imageUrls(out).map(download)), model: FAL_MODELS.previousEdit.id, fellBack: true };
    }
  } catch (e) {
    if (!isContentPolicy(e)) throw e;
    pr?.("Blocked by content filter — retrying with FLUX");
    try {
      const out = await runFal(FAL_MODELS.fallbackEdit.id, FAL_MODELS.fallbackEdit.input(images[0], prompt, n, opts.aspect), pr);
      return { images: await Promise.all(imageUrls(out).map(download)), model: FAL_MODELS.fallbackEdit.id, fellBack: true };
    } catch (e2) {
      if (isContentPolicy(e2)) throw new Error(BLOCKED_BOTH);
      throw e2;
    }
  }
}

/** Text-to-image. */
export async function aiGenerate(prompt: string, n: number, aspect: string, onProgress?: (m: string) => void): Promise<AiResult> {
  try {
    try {
      const out = await runFal(FAL_MODELS.generate.id, FAL_MODELS.generate.input(prompt, n, aspect), onProgress);
      return { images: await Promise.all(imageUrls(out).map(download)), model: FAL_MODELS.generate.id, fellBack: false };
    } catch (e) {
      if (!isUnavailable(e)) throw e;
      onProgress?.("Nano Banana 3 unavailable — using Nano Banana Pro");
      const out = await runFal(FAL_MODELS.previousGenerate.id, FAL_MODELS.previousGenerate.input(prompt, n, aspect), onProgress);
      return { images: await Promise.all(imageUrls(out).map(download)), model: FAL_MODELS.previousGenerate.id, fellBack: true };
    }
  } catch (e) {
    if (!isContentPolicy(e)) throw e;
    onProgress?.("Blocked by content filter — retrying with FLUX");
    try {
      const out = await runFal(FAL_MODELS.fallbackGenerate.id, FAL_MODELS.fallbackGenerate.input(prompt, n, aspect), onProgress);
      return { images: await Promise.all(imageUrls(out).map(download)), model: FAL_MODELS.fallbackGenerate.id, fellBack: true };
    } catch (e2) {
      if (isContentPolicy(e2)) throw new Error(BLOCKED_BOTH);
      throw e2;
    }
  }
}
