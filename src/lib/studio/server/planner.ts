import "server-only";
import { getOperation, getCreativeType, PROTECTED_ELEMENTS, STYLE_LABEL, LEAFS_BOXER_CONSTRUCTION } from "../shared/catalog";
import type { Brief } from "../shared/brief";
import { rulesFor, scopesForUse, BRAND_RULES } from "../shared/brand";
import type { ProductionPlan } from "../shared/models";
import { FAL_MODELS } from "./providers/models";
import { claudeConfigured, planWithClaude } from "./providers/claude";

// Automatic tool selection: which deterministic tools / models run for a brief.

export function toolSteps(b: Brief): ProductionPlan["steps"] {
  const s: ProductionPlan["steps"] = [];
  const op = b.editing_operation;
  if (op === "ad_layout" && b.ad.style === "creative") {
    s.push({ tool: "claude.adapt_reference", purpose: "Translate the reference into a LEAFS ad: copy, colours, product", engine: "claude" });
    s.push({ tool: FAL_MODELS.edit.id, purpose: "Render the full ad with the LEAFS boxers", engine: "ai" });
    s.push({ tool: "claude.review_ad", purpose: "Art-director check: text, colours, product — fix once if needed", engine: "claude" });
    s.push({ tool: "compose.logo_formats", purpose: `Place the official logo, ${b.ad.formats.length} format(s)`, engine: "deterministic" });
    s.push({ tool: `encode.${b.output.format}`, purpose: `Export ${b.output.format.toUpperCase()} (${b.output.quality})`, engine: "deterministic" });
    s.push({ tool: "qa.checks", purpose: "Quality checks", engine: "deterministic" });
    return s;
  }
  if (op === "ad_layout") {
    if (b.ad.layout === "auto" && b.ad.reference_ad_asset_id)
      s.push({ tool: "claude.analyze_reference_ad", purpose: "Read the layout of the reference ad", engine: "claude" });
    const emptyCopy = !b.text_overlay.headline.trim() || !b.text_overlay.cta.trim() || !b.ad.proof_line.trim() || !b.text_overlay.subline.trim();
    if (b.ad.ai_copy && emptyCopy) s.push({ tool: "claude.write_copy", purpose: "Write the missing copy", engine: "claude" });
    if (b.ad.instructions.trim())
      s.push({ tool: claudeConfigured() ? "claude.interpret_instructions" : "rules.interpret_instructions", purpose: "Interpret your instructions", engine: claudeConfigured() ? "claude" : "deterministic" });
    if (!b.ad.reuse_product && b.ad.product_mode !== "keep") {
      if (b.ad.style === "creative") {
        s.push({ tool: FAL_MODELS.edit.id, purpose: "Create the scene in the style of the reference, with the LEAFS boxers", engine: "ai" });
      } else if (b.ad.style === "lifestyle") {
        s.push({
          tool: b.ad.product_count > 0 || b.ad.reference_ad_asset_id ? FAL_MODELS.edit.id : FAL_MODELS.generate.id,
          purpose: b.ad.product_count > 0 ? "Create lifestyle scene with the LEAFS boxer" : "Create lifestyle scene",
          engine: "ai",
        });
      } else if (b.ad.product_count > 0) {
        s.push({ tool: FAL_MODELS.edit.id, purpose: "Create product visual from LEAFS product photos", engine: "ai" });
        s.push({ tool: FAL_MODELS.backgroundRemoval.id, purpose: "Cut out the product", engine: "ai" });
      }
    }
    s.push({ tool: "compose.ad", purpose: b.ad.style !== "studio" ? `Compose ${b.ad.formats.length} format(s): photo, logo, ${b.text_overlay.font === "mont" ? "Mont" : "Manrope"} text, CTA` : `Compose ${b.ad.formats.length} format(s): brand background, logo, ${b.text_overlay.font === "mont" ? "Mont" : "Manrope"} text, CTA`, engine: "deterministic" });
    s.push({ tool: `encode.${b.output.format}`, purpose: `Export ${b.output.format.toUpperCase()} (${b.output.quality})`, engine: "deterministic" });
    s.push({ tool: "qa.checks", purpose: "Technical quality checks", engine: "deterministic" });
    return s;
  }
  const sliders = Object.values(b.adjustments).some((v) => v !== 0);
  const hasInstr = b.instructions.trim().length >= 3;
  switch (op) {
    case "resize_reframe":
      if (b.output.reframe_method === "extend_ai") {
        s.push({ tool: "canvas.pad", purpose: "Place original on target canvas", engine: "deterministic" });
        s.push({ tool: FAL_MODELS.inpaint.id, purpose: "Outpaint the new border area", engine: "ai" });
        s.push({ tool: "composite.original", purpose: "Paste original pixels back unchanged", engine: "deterministic" });
      } else s.push({ tool: `sharp.${b.output.reframe_method}`, purpose: "Exact crop/resize to target size", engine: "deterministic" });
      break;
    case "extend_image":
      s.push({ tool: "canvas.pad", purpose: "Place original on target canvas", engine: "deterministic" });
      s.push({ tool: FAL_MODELS.inpaint.id, purpose: "Outpaint the new border area", engine: "ai" });
      s.push({ tool: "composite.original", purpose: "Paste original pixels back unchanged", engine: "deterministic" });
      break;
    case "optimize_export":
      break;
    case "add_text":
      s.push({ tool: "render.text", purpose: `Render headline/CTA in ${b.text_overlay.font === "mont" ? "Mont" : "Manrope"} on top`, engine: "deterministic" });
      break;
    case "add_logo":
      s.push({ tool: "render.logo", purpose: "Place official logo file (highest-contrast variant)", engine: "deterministic" });
      break;
    case "adjust_lighting":
    case "adjust_colors":
      if (sliders) s.push({ tool: "sharp.adjust", purpose: "Exact brightness/contrast/saturation/warmth", engine: "deterministic" });
      if (hasInstr) {
        s.push({ tool: b.mask_asset_id ? FAL_MODELS.inpaint.id : FAL_MODELS.edit.id, purpose: "AI relight/recolor from instructions", engine: "ai" });
        if (b.mask_asset_id) s.push({ tool: "composite.mask", purpose: "Keep pixels outside the mask", engine: "deterministic" });
      }
      break;
    case "remove_background":
      s.push({ tool: FAL_MODELS.backgroundRemoval.id, purpose: "Segment product, transparent background", engine: "ai" });
      break;
    case "replace_background":
      s.push({ tool: FAL_MODELS.backgroundRemoval.id, purpose: "Cut out product (exact pixels)", engine: "ai" });
      s.push({ tool: FAL_MODELS.edit.id, purpose: "Generate the new background/scene", engine: "ai" });
      s.push({ tool: "composite.cutout", purpose: "Paste original product back pixel-for-pixel", engine: "deterministic" });
      break;
    case "improve_quality":
      s.push({ tool: FAL_MODELS.upscale.id, purpose: "Upscale and restore detail", engine: "ai" });
      break;
    case "generate_image":
      s.push({
        tool: b.reference_asset_ids.length || b.product_ids.length ? FAL_MODELS.edit.id : FAL_MODELS.generate.id,
        purpose: b.reference_asset_ids.length || b.product_ids.length ? "Generate using product reference images" : "Generate new image",
        engine: "ai",
      });
      break;
    default:
      if (b.mask_asset_id) {
        s.push({ tool: FAL_MODELS.inpaint.id, purpose: "Edit only the painted area", engine: "ai" });
        s.push({ tool: "composite.mask", purpose: "Copy back every pixel outside the mask", engine: "deterministic" });
      } else s.push({ tool: FAL_MODELS.edit.id, purpose: "Instruction-based edit", engine: "ai" });
  }
  // Order matters: must match the runner (resize → logo → text → encode → qa).
  const core = s.splice(0);
  const pre: ProductionPlan["steps"] = [];
  if (!["resize_reframe", "extend_image", "generate_image"].includes(op) && b.output.dimension_preset !== "original")
    pre.push({ tool: `sharp.${b.output.reframe_method === "fit_pad" ? "fit_pad" : "smart_crop"}`, purpose: "Fit to output dimensions", engine: "deterministic" });
  // add_text / add_logo core steps are the overlay steps themselves.
  const overlayOps = ["add_text", "add_logo"];
  s.push(...core.filter(() => !overlayOps.includes(op)), ...pre);
  if (b.logo.enabled || op === "add_logo") s.push({ tool: "render.logo", purpose: "Place official logo (highest-contrast variant)", engine: "deterministic" });
  const t = b.text_overlay;
  if (op === "add_text" || t.headline.trim() || t.cta.trim()) s.push({ tool: "render.text", purpose: `Render headline/CTA in ${b.text_overlay.font === "mont" ? "Mont" : "Manrope"}`, engine: "deterministic" });
  s.push({ tool: `encode.${b.output.format}`, purpose: `Export ${b.output.format.toUpperCase()} (${b.output.quality})`, engine: "deterministic" });
  s.push({ tool: "qa.checks", purpose: "Technical quality checks", engine: "deterministic" });
  return s;
}

export function ruleBasedPrompt(b: Brief) {
  const op = getOperation(b.editing_operation);
  const keep = b.protected_elements.map((p) => PROTECTED_ELEMENTS.find((x) => x.id === p)?.label.toLowerCase()).filter(Boolean);
  // Mask-fill models (FLUX Fill) paint what the prompt describes; they don't follow commands.
  // "Remove the red ball" makes them paint a red ball, so never pass the object's name for removal.
  const isRemoval = op.id === "remove_object";
  const parts = [
    isRemoval
      ? "Empty, clean background: a seamless continuation of the surrounding surface, texture, color and lighting. Nothing in this area."
      : b.instructions.trim(),
    isRemoval ? "" : b.additional_instructions.trim(),
    keep.length ? `Keep unchanged: ${keep.join(", ")}.` : "",
    `Style: ${b.style === "leafs_default" ? "premium photography" : STYLE_LABEL[b.style]}, minimal, clean natural lighting, lots of negative space, no busy decoration.`,
    "Colors: neutral and natural (white, light grey, warm off-white, natural materials) unless the instructions name a color. No green background, green tint or green set unless explicitly requested.",
    b.realism === "match_original" ? "Match the original photo's lighting, perspective and grain. Change only what the instructions ask for." : `Realism: ${b.realism}.`,
    b.product_ids.length ? "The LEAFS boxer briefs must match the product reference photos exactly: same cut, fabric color, waistband print, front pouch seam and anti-chafe panel. Use the reference photos only for the product itself: do not copy their background, set or lighting." : "",
    b.product_ids.length || /\b(leafs|anti[- ]?chafe|panel)\b/i.test(`${b.instructions} ${b.additional_instructions ?? ""}`) ? LEAFS_BOXER_CONSTRUCTION : "",
    "LEAFS is a men's underwear brand name — do not add leaves, plants or foliage unless explicitly requested.",
    b.production_mode === "create_new" && b.editing_operation === "generate_image"
      ? "No text, no watermarks, no extra logos."
      : "Keep all existing text, numbers, icons and graphics in the image exactly as they are (same words, font, size and position). Add no new text, watermarks or extra logos.",
  ];
  return parts.filter(Boolean).join(" ");
}

export async function buildPlan(b: Brief, sourceImage?: Buffer): Promise<ProductionPlan> {
  const op = getOperation(b.editing_operation);
  const type = getCreativeType(b.creative_type)!;
  const hasCopy = !!(b.text_overlay.headline || b.text_overlay.subline || b.text_overlay.cta);
  const rules = rulesFor(scopesForUse(b.intended_use, hasCopy));
  const steps = toolSteps(b);
  const usesAi = steps.some((s) => s.engine === "ai");
  const limitations: string[] = [op.preservation];
  const missing = BRAND_RULES.filter((r) => r.status === "missing" && r.id === "photo.style");
  if (missing.length) limitations.push("The brandbook does not define a photography style yet — style follows the general premium/minimal rules only.");
  if (!usesAi) limitations.push("Fully deterministic — no AI model involved.");

  let prompt: string | undefined;
  let summary = `${type.label}: ${steps.filter((s) => !s.tool.startsWith("qa") && !s.tool.startsWith("encode")).map((s) => s.purpose.toLowerCase()).join(" → ")}.`;
  let plannedBy: ProductionPlan["plannedBy"] = "rules";
  const copyIssues: string[] = [];

  if (b.editing_operation === "ad_layout") {
    limitations.push("The product visual is AI-generated from your product photos — check color, waistband and seams against the real product.");
    limitations.push("Claims, offers and reviews from the reference ad are never copied; only the text you enter is used.");
  } else if (usesAi) {
    prompt = ruleBasedPrompt(b);
    if (claudeConfigured()) {
      try {
        const r = await planWithClaude({
          briefJson: JSON.stringify(b),
          operationLabel: op.label,
          // Palette, logo and typography rules are for graphic layouts (logo and text are added
          // deterministically afterwards). Sent to an image model they turn every photo green.
          brandRules: rules.filter((x) => !["Color", "Logo", "Typography"].includes(x.group)).map((x) => x.rule),
          preservation: op.preservation,
          image: sourceImage,
        });
        if (r.model_prompt) prompt = r.model_prompt;
        if (r.summary) summary = r.summary;
        limitations.push(...r.limitations);
        copyIssues.push(...r.copy_issues);
        plannedBy = "claude";
      } catch (e) {
        limitations.push(`Claude planning unavailable (${(e as Error).message.slice(0, 120)}); used rule-based prompt.`);
      }
    }
  }
  if (copyIssues.length) limitations.push(...copyIssues.map((c) => `Copy: ${c}`));
  return { summary, steps, prompt, brandRuleIds: rules.map((r) => r.id), limitations, plannedBy };
}
