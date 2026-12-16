// Which fal.ai model is used for which job. Swap models here without touching workflows.
// Main image model: Nano Banana 3 (google/nano-banana-3 and /edit). If it is unavailable the runner
// falls back to Nano Banana Pro; if a content filter blocks the image it falls back to FLUX.

export const FAL_MODELS = {
  /** Background removal / product cutout (segmentation, no generation). */
  backgroundRemoval: { id: "fal-ai/birefnet", input: (image: string) => ({ image_url: image, output_format: "png" }) },
  /** Mask-based inpainting: add/remove/replace inside the painted area, and outpainting. */
  inpaint: {
    id: "fal-ai/flux-pro/v1/fill",
    input: (image: string, mask: string, prompt: string, n: number) => ({
      image_url: image,
      mask_url: mask,
      prompt,
      num_images: n,
      output_format: "png",
      safety_tolerance: "4",
    }),
  },
  /** Instruction-based editing (whole image, used for relight/recolor/backgrounds/custom).
   *  Nano Banana 3 (Google, on fal.ai since Dec 2026). Fields verified against fal.ai/models/google/nano-banana-3/edit/api. */
  edit: {
    id: "google/nano-banana-3/edit",
    input: (images: string[], prompt: string, n: number, aspect?: string) => ({
      image_urls: images,
      prompt,
      num_images: n,
      output_format: "png",
      resolution: "2K",
      safety_tolerance: "5",
      aspect_ratio: aspect ?? "auto",
    }),
  },
  /** Text-to-image for Create New: Nano Banana 3. */
  generate: {
    id: "google/nano-banana-3",
    input: (prompt: string, n: number, aspect: string) => ({ prompt, num_images: n, aspect_ratio: aspect, output_format: "png", resolution: "2K", safety_tolerance: "5" }),
  },
  /** Previous generation, used automatically when Nano Banana 3 is unavailable (not for content-filter blocks). */
  previousEdit: {
    id: "fal-ai/nano-banana-pro/edit",
    input: (images: string[], prompt: string, n: number, aspect?: string) => ({
      image_urls: images, prompt, num_images: n, output_format: "png", ...(aspect ? { aspect_ratio: aspect } : {}),
    }),
  },
  previousGenerate: {
    id: "fal-ai/nano-banana-pro",
    input: (prompt: string, n: number, aspect: string) => ({ prompt, num_images: n, aspect_ratio: aspect, output_format: "png" }),
  },
  /** Fallbacks when Google's content filter blocks underwear imagery (common, even for clean product shots).
   *  FLUX allows a configurable safety tolerance. Verify IDs/fields on first use (see README). */
  fallbackEdit: {
    id: "fal-ai/flux-pro/kontext",
    input: (image: string, prompt: string, n: number, aspect?: string) => ({
      image_url: image,
      prompt,
      num_images: n,
      output_format: "png",
      safety_tolerance: "4",
      ...(aspect ? { aspect_ratio: aspect } : {}),
    }),
  },
  fallbackGenerate: {
    id: "fal-ai/flux-pro/v1.1",
    input: (prompt: string, n: number, aspect: string) => ({
      prompt,
      num_images: n,
      output_format: "png",
      safety_tolerance: "4",
      image_size:
        aspect === "9:16" ? "portrait_16_9" : aspect === "16:9" || aspect === "21:9" ? "landscape_16_9" : aspect === "1:1" ? "square_hd" : ["4:5", "2:3", "3:4"].includes(aspect) ? "portrait_4_3" : "landscape_4_3",
    }),
  },
  /** Upscaling / quality improvement. */
  upscale: { id: "fal-ai/clarity-upscaler", input: (image: string) => ({ image_url: image, upscale_factor: 2 }) },
} as const;

export const CLAUDE_MODEL = process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5";
