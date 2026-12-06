import "server-only";
import { FAL_MODELS } from "./models";
import { runFal, imageUrls, download } from "./fal";

// Image generation/editing with automatic fallback when a model's content filter blocks the request.

export function isContentPolicy(e: unknown) {
  return /content_policy_violation|content checker|model_moderated/i.test((e as Error)?.message ?? "");
}

const BLOCKED_BOTH =
  "Both AI models' content filters blocked this image. This happens with underwear imagery even when it is clean. Try: describe it as a product/fashion photo, avoid describing bodies or skin, or use a flat-lay product photo as reference.";

export interface AiResult {
  images: Buffer[];
  model: string;
  fellBack: boolean;
}

/** Edit / generate from reference images. images = data URIs. */
export async function aiEdit(images: string[], prompt: string, n: number, opts: { aspect?: string; onProgress?: (m: string) => void } = {}): Promise<AiResult> {
  const pr = opts.onProgress;
  try {
    let out: unknown;
    try {
      out = await runFal(FAL_MODELS.edit.id, FAL_MODELS.edit.input(images, prompt, n, opts.aspect), pr);
    } catch (e) {
      // Some endpoints reject aspect_ratio: retry once without it.
      if (!opts.aspect || isContentPolicy(e) || !/aspect_ratio/i.test((e as Error).message)) throw e;
      out = await runFal(FAL_MODELS.edit.id, FAL_MODELS.edit.input(images, prompt, n), pr);
    }
    return { images: await Promise.all(imageUrls(out).map(download)), model: FAL_MODELS.edit.id, fellBack: false };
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
    const out = await runFal(FAL_MODELS.generate.id, FAL_MODELS.generate.input(prompt, n, aspect), onProgress);
    return { images: await Promise.all(imageUrls(out).map(download)), model: FAL_MODELS.generate.id, fellBack: false };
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
