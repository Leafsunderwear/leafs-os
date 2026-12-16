import "server-only";
import { FAL_MODELS } from "./models";
import { runFal, imageUrls, download } from "./fal";

// Image generation/editing with automatic fallback when a model's content filter blocks the request.

export function isContentPolicy(e: unknown) {
  return /content_policy_violation|content checker|model_moderated/i.test((e as Error)?.message ?? "");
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
