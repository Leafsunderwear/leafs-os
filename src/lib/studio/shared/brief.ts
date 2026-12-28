import { z } from "zod/v3";
import {
  AD_FORMATS,
  AD_LAYOUTS,
  CREATIVE_TYPES,
  DIMENSION_PRESETS,
  OPERATIONS,
  OUTPUT_FORMATS,
  POSITIONS,
  PROTECTED_ELEMENTS,
  QUALITY_LEVELS,
  REALISM_LEVELS,
  REFRAME_METHODS,
  STYLES,
  INTENDED_USES,
  getCreativeType,
  getOperation,
  type EditingOperation,
} from "./catalog";

const ids = <T extends { id: string }>(arr: readonly T[]) =>
  arr.map((a) => a.id) as [T["id"], ...T["id"][]];

export const BRANDBOOK_VERSION = "2026-v1";

export const AdjustmentsSchema = z.object({
  brightness: z.number().min(-100).max(100).default(0),
  contrast: z.number().min(-100).max(100).default(0),
  saturation: z.number().min(-100).max(100).default(0),
  warmth: z.number().min(-100).max(100).default(0),
});

export const TextOverlaySchema = z.object({
  headline: z.string().max(120).default(""),
  subline: z.string().max(200).default(""),
  cta: z.string().max(40).default(""),
  position: z.enum(POSITIONS).default("bottom_left"),
  color: z.enum(["auto", "midnight_black", "pure_white", "leafs_green"]).default("auto"),
  /** Manrope for most images and ads; Mont (the website font) when an image asks for it. */
  font: z.enum(["manrope", "mont"]).default("manrope"),
});

export const LogoOverlaySchema = z.object({
  enabled: z.boolean().default(false),
  variant: z.enum(["auto", "on_light", "on_dark"]).default("auto"),
  position: z.enum(POSITIONS).default("top_left"),
  /** Logo width as % of image width. */
  scale: z.number().min(5).max(40).default(14),
});

export const AdSchema = z.object({
  reference_ad_asset_id: z.string().optional(),
  layout: z.enum(AD_LAYOUTS.map((l) => l.id) as [string, ...string[]]).default("auto"),
  background: z.enum(["leafs_green", "pure_white", "midnight_black"]).default("leafs_green"),
  /** 0 = ad without product. */
  product_count: z.number().int().min(0).max(3).default(3),
  /** AI writes empty copy fields during creation. */
  ai_copy: z.boolean().default(false),
  arrangement: z.string().max(300).default(""),
  proof_line: z.string().max(80).default(""),
  formats: z.array(z.enum(AD_FORMATS.map((f) => f.id) as [string, ...string[]])).default(["9_16", "4_5"]),
  /** Revisions: reuse the product image of the previous version (no AI cost). */
  reuse_product: z.boolean().default(false),
  /** studio = product cut out on a brand color; lifestyle = full AI scene with a model wearing the boxer;
   *  creative = the AI builds the whole visual in the style of the reference ad (scene, props, light), with our boxers as the hero. */
  style: z.enum(["studio", "lifestyle", "creative"]).default("studio"),
  /** Lifestyle: scene description. */
  scene: z.string().max(600).default(""),
  /** Concept this ad came from (AI Creative Director). */
  concept_angle: z.string().max(200).default(""),
  /** auto = decide from the instructions; keep = reuse previous product image; new = always make a new one. */
  product_mode: z.enum(["auto", "keep", "new"]).default("new"),
  /** Free-text direction / feedback. Interpreted by Claude into the controls below when connected. */
  instructions: z.string().max(2000).default(""),
  /** Fine-tuning (1 = default). */
  product_scale: z.number().min(0.5).max(2).default(1),
  text_scale: z.number().min(0.6).max(1.5).default(1),
  /** Product offset as fraction of width / height (-0.3 … 0.3). */
  product_offset_x: z.number().min(-0.4).max(0.4).default(0),
  product_offset_y: z.number().min(-0.4).max(0.4).default(0),
});

export const OutputSchema = z.object({
  dimension_preset: z.enum(ids(DIMENSION_PRESETS)).default("original"),
  width: z.number().int().min(64).max(8192).optional(),
  height: z.number().int().min(64).max(8192).optional(),
  reframe_method: z.enum(ids(REFRAME_METHODS)).default("smart_crop"),
  format: z.enum(OUTPUT_FORMATS).default("png"),
  quality: z.enum(ids(QUALITY_LEVELS)).default("production"),
  variation_count: z.number().int().min(1).max(8).default(1),
  device: z.enum(["desktop", "mobile", "both"]).optional(),
});

export const BriefSchema = z
  .object({
    project_name: z.string().min(1).max(120),
    /** Quick task this creative was started from (simple mode). */
    task: z.string().optional(),
    production_mode: z.enum(["create_new", "edit_existing", "create_variations"]),
    creative_type: z.string().refine((v) => !!getCreativeType(v), "Unknown creative type"),
    editing_operation: z.enum(OPERATIONS.map((o) => o.id) as [EditingOperation, ...EditingOperation[]]),
    product_ids: z.array(z.string()).default([]),
    source_asset_ids: z.array(z.string()).default([]),
    reference_asset_ids: z.array(z.string()).default([]),
    mask_asset_id: z.string().optional(),
    instructions: z.string().max(4000).default(""),
    additional_instructions: z.string().max(4000).default(""),
    protected_elements: z.array(z.enum(ids(PROTECTED_ELEMENTS))).default([]),
    intended_use: z.enum(ids(INTENDED_USES)).default("website"),
    style: z.enum(STYLES).default("leafs_default"),
    realism: z.enum(ids(REALISM_LEVELS)).default("match_original"),
    language: z.enum(["nl", "en", "custom"]).default("nl"),
    adjustments: AdjustmentsSchema.default({}),
    text_overlay: TextOverlaySchema.default({}),
    logo: LogoOverlaySchema.default({}),
    output: OutputSchema.default({}),
    ad: AdSchema.default({}),
    brand_compliance: z.literal("enforced").default("enforced"),
    brandbook_version: z.string().default(BRANDBOOK_VERSION),
  })
  .superRefine((b, ctx) => {
    const type = getCreativeType(b.creative_type)!;
    const op = getOperation(b.editing_operation);
    const issue = (path: string, message: string) =>
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: [path], message });

    if (type && type.availability !== "available") {
      issue("creative_type", `"${type.label}" is planned for a later phase and cannot run yet.`);
    }
    if (type && !type.modes.includes(b.production_mode)) {
      issue("production_mode", `"${type.label}" can't be used in this mode — pick another task or switch mode.`);
    }
    if (op.requiresSource && b.source_asset_ids.length === 0) {
      issue("source_asset_ids", "Upload a source image for this operation.");
    }
    if (b.production_mode === "edit_existing" && b.source_asset_ids.length === 0) {
      issue("source_asset_ids", "Edit Existing requires a source image.");
    }
    if (op.mask === "required" && !b.mask_asset_id) {
      issue("mask_asset_id", "Paint the area to edit on the image (mask required).");
    }
    const needsInstructions: EditingOperation[] = op.id === "ad_layout" ? [] : [
      "add_object", "replace_object", "replace_background", "generate_image",
      "custom_edit", "reposition_element", "combine_images", "retouch_product",
    ];
    if (needsInstructions.includes(b.editing_operation) && b.instructions.trim().length < 3) {
      issue("instructions", "Describe what should be changed or created.");
    }
    if (b.editing_operation === "add_text" && !b.text_overlay.headline.trim() && !b.text_overlay.cta.trim()) {
      issue("text_overlay", "Enter a headline or CTA.");
    }
    if (
      (b.editing_operation === "adjust_colors" || b.editing_operation === "adjust_lighting") &&
      b.instructions.trim().length < 3 &&
      Object.values(b.adjustments).every((v) => v === 0)
    ) {
      issue("adjustments", "Move a slider or describe the change.");
    }
    if (b.editing_operation === "ad_layout") {
      const anyCopy = [b.text_overlay.headline, b.text_overlay.subline, b.text_overlay.cta, b.ad.proof_line].some((t) => t.trim());
      if (!anyCopy && !b.ad.ai_copy && b.ad.product_count === 0 && b.ad.style === "studio")
        issue("text_overlay", "Add some text, let AI write it, or show a product — otherwise the ad is empty.");
      if (b.ad.formats.length === 0) issue("ad", "Choose at least one format.");
      if (b.ad.product_count > 0 && b.product_ids.length === 0 && !b.ad.reuse_product) issue("product_ids", "Select which boxer to show (or choose 'None').");
      if (b.ad.layout === "auto" && !b.ad.reference_ad_asset_id) issue("ad", "Upload a reference ad, or choose a layout.");
    }
    if (b.output.dimension_preset === "custom" && (!b.output.width || !b.output.height)) {
      issue("output", "Enter width and height for custom dimensions.");
    }
    if (
      (b.editing_operation === "resize_reframe" || b.editing_operation === "extend_image") &&
      b.output.dimension_preset === "original"
    ) {
      issue("output", "Choose target dimensions for this operation.");
    }
    if (b.editing_operation === "combine_images" && b.source_asset_ids.length + b.reference_asset_ids.length < 2) {
      issue("reference_asset_ids", "Combine needs at least two images.");
    }
  });

export type BriefInput = z.input<typeof BriefSchema>;
export type Brief = z.output<typeof BriefSchema>;

export function targetSize(b: Brief, src?: { width: number; height: number }) {
  if (b.output.dimension_preset === "custom") return { width: b.output.width!, height: b.output.height! };
  const p = DIMENSION_PRESETS.find((d) => d.id === b.output.dimension_preset);
  if (p?.width && p.height) return { width: p.width, height: p.height };
  return src ? { width: src.width, height: src.height } : { width: 1536, height: 1024 };
}

export { CREATIVE_TYPES };
