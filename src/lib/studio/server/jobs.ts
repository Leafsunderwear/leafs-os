import "server-only";
import sharp from "sharp";
import path from "node:path";
import fs from "node:fs";
import { getOperation } from "../shared/catalog";
import { targetSize, type Brief } from "../shared/brief";
import { BRAND_COLORS, COPY_RED_FLAGS } from "../shared/brand";
import type { Asset, Job, JobStep, QaCheck, Version } from "../shared/models";
import { after } from "next/server";
import { mutate, newId, read, readAssetBuffer, saveAsset, filePath, brandSettings, withStore } from "./store";
import { productPhotosFor, syncLibraryProductPhotos } from "./library-sync";
import { composeAd, composeLifestyleAd, type ConcreteLayout } from "./ops/ad";
import { analyzeReferenceAd, describeCreativeStyle, describeSceneFromReference, claudeConfigured, interpretAdInstructions, writeAdCopy, type AdAdjustments, type CopyField } from "./providers/claude";
import { BRAND_RULES, PRODUCT_FACTS } from "../shared/brand";
import { adaptReferenceAd, recreatePrompt, reviewRecreatedAd, type Adaptation } from "./providers/recreate-ai";
import { fitToFormat, placeLogoInBox } from "./ops/recreate";
import { painQuotes } from "@/lib/research";
import { ruleAdjust } from "./ops/ad-rules";
import { AD_FORMATS, PRODUCTS } from "../shared/catalog";
import * as D from "./ops/deterministic";
import { FAL_MODELS } from "./providers/models";
import { runFal, imageUrls, download, toDataUri, ProviderNotConfigured } from "./providers/fal";
import { aiEdit, aiGenerate, isContentPolicy, type AiResult } from "./providers/ai";
import { buildPlan } from "./planner";

async function updateJob(id: string, fn: (j: Job) => void) {
  await mutate((db) => {
    const j = db.jobs[id];
    if (j) fn(j);
  });
}

function aspectFor(w: number, h: number) {
  const r = w / h;
  const opts: [string, number][] = [["1:1", 1], ["4:5", 0.8], ["9:16", 0.5625], ["16:9", 1.778], ["3:2", 1.5], ["2:3", 0.667], ["21:9", 2.333]];
  return opts.reduce((best, o) => (Math.abs(o[1] - r) < Math.abs(best[1] - r) ? o : best))[0];
}

function brandLogos() {
  const db = read();
  const logos = Object.values(db.assets).filter((a) => a.kind === "brand_logo" && !a.archived);
  const latest = (v: "on_light" | "on_dark") => logos.filter((a) => a.logoVariant === v).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  return { on_light: latest("on_light"), on_dark: latest("on_dark") };
}

/**
 * Font per image: Manrope (default for images and ads, bundled, OFL) or Mont (the website font).
 * An uploaded font file wins; Mont falls back to the free look-alike Montserrat until it is uploaded.
 */
const FONTS_DIR = path.join(process.cwd(), "studio-seed", "fonts");
const BUNDLED_MANROPE = path.join(FONTS_DIR, "Manrope_400Regular.ttf");
const FALLBACK_FONT = path.join(FONTS_DIR, "Montserrat-Variable.ttf");
async function brandFontPath(choice: "manrope" | "mont" = "manrope"): Promise<string | undefined> {
  const fonts = Object.values(read().assets).filter((a) => a.kind === "brand_font" && !a.archived).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const isManrope = (a: (typeof fonts)[number]) => /manrope/i.test(a.filename);
  if (choice === "manrope") {
    const up = fonts.find(isManrope);
    if (up) return filePath(up.id);
    if (fs.existsSync(BUNDLED_MANROPE)) return BUNDLED_MANROPE;
  }
  const mont = fonts.find((a) => !isManrope(a));
  if (mont) return filePath(mont.id);
  return fs.existsSync(FALLBACK_FONT) ? FALLBACK_FONT : undefined;
}
const usingFallbackFont = (p?: string) => !p || p === FALLBACK_FONT;

/** Create a job record and run it in the background. */
export async function startJob(projectId: string, brief: Brief, inputAssetId?: string): Promise<Job> {
  const versionNumber = Object.values(read().versions).filter((v) => v.projectId === projectId).length + 1;
  const job: Job = {
    id: newId(),
    projectId,
    versionNumber,
    brief,
    inputAssetId,
    status: "queued",
    steps: [{ name: "Validate brief", status: "done", engine: "deterministic" }, { name: "Plan production", status: "pending", engine: "claude" }],
    qa: [],
    outputAssetIds: [],
    createdAt: new Date().toISOString(),
  };
  await mutate((db) => {
    db.jobs[job.id] = job;
  });
  // Runs after the response is sent (Vercel keeps the function alive up to its max duration).
  after(() =>
    withStore({ projectId, assetIds: inputAssetId ? [inputAssetId] : [] }, async () => {
      try {
        await runJob(job.id);
      } catch (e) {
        await updateJob(job.id, (j) => {
          j.status = "failed";
          j.error = (e as Error).message;
          j.finishedAt = new Date().toISOString();
          for (const s of j.steps) if (s.status === "running" || s.status === "pending") s.status = s.status === "running" ? "failed" : "skipped";
        });
      }
    }),
  );
  return job;
}

async function runJob(jobId: string) {
  const job = read().jobs[jobId];
  const b = job.brief;
  const op = getOperation(b.editing_operation);

  let original: Buffer | undefined;
  if (job.inputAssetId) original = await D.normalize(await readAssetBuffer(job.inputAssetId));
  const mask = b.mask_asset_id ? await readAssetBuffer(b.mask_asset_id) : undefined;
  // Product library photos are sent along as references for AI steps.
  // Everything in Assets → Products is approved: pull in any photo the studio does not have yet.
  let photoFallback = false;
  let productRefIds: string[] = [];
  if (op.engine !== "deterministic" && b.product_ids.length) {
    await syncLibraryProductPhotos().catch(() => ({ added: 0 }));
    const p = productPhotosFor(b.product_ids);
    productRefIds = p.ids;
    photoFallback = p.fallback;
  }
  const refIds = [...new Set([...b.reference_asset_ids, ...productRefIds])].slice(0, 10);
  const refs = await Promise.all(refIds.map(async (id) => D.normalize(await readAssetBuffer(id))));

  await updateJob(jobId, (j) => {
    j.status = "running";
    j.steps[1].status = "running";
  });
  const plan = await buildPlan(b, original);
  await updateJob(jobId, (j) => {
    j.plan = plan;
    j.steps[1].status = "done";
    j.steps[1].engine = plan.plannedBy === "claude" ? "claude" : "deterministic";
    j.steps[1].detail =
      plan.plannedBy === "claude" ? "Planned by Claude" : op.id === "ad_layout" ? "Ad pipeline" : claudeConfigured() ? "Rule-based plan" : "Rule-based plan (Claude API not configured)";
    for (const s of plan.steps) j.steps.push({ name: s.purpose, status: "pending", engine: s.engine, detail: s.tool });
  });

  let stepIdx = 2;
  const step = async <T,>(fn: (setDetail: (d: string) => void) => Promise<T>): Promise<T> => {
    const i = stepIdx++;
    await updateJob(jobId, (j) => {
      if (j.steps[i]) j.steps[i].status = "running";
    });
    try {
      const r = await fn((d) => void updateJob(jobId, (j) => { if (j.steps[i]) j.steps[i].detail = `${j.steps[i].detail?.split(" · ")[0]} · ${d}`; }));
      await updateJob(jobId, (j) => {
        if (j.steps[i]) j.steps[i].status = "done";
      });
      return r;
    } catch (e) {
      await updateJob(jobId, (j) => {
        if (j.steps[i]) j.steps[i].status = "failed";
        for (const s of j.steps) if (s.status === "pending") s.status = "skipped";
      });
      throw e;
    }
  };

  const skip = async (detail: string) => {
    const i = stepIdx++;
    await updateJob(jobId, (j) => {
      if (j.steps[i]) {
        j.steps[i].status = "skipped";
        j.steps[i].detail = detail;
      }
    });
  };
  if (op.id === "ad_layout") {
    await runAdJob(jobId, b, step, skip, refIds, original, photoFallback);
    return;
  }

  const prompt = plan.prompt ?? "";
  const n = b.output.variation_count;
  const qaExtra: QaCheck[] = [];
  const src = original ? await D.meta(original) : undefined;
  const target = targetSize(b, src);
  const sliders = Object.values(b.adjustments).some((v) => v !== 0);
  const hasInstr = b.instructions.trim().length >= 3;

  // ---- core operation → one or more working buffers ------------------------
  let results: Buffer[] = [];
  let preserveMask: Buffer | undefined; // white = may change
  let subjectMask: Buffer | undefined; // white = product (must not change)

  const inpaint = async (img: Buffer, m: Buffer, p: string) =>
    step(async (pr) => {
      try {
        const out = await runFal(FAL_MODELS.inpaint.id, FAL_MODELS.inpaint.input(toDataUri(img), toDataUri(m), p, n), pr);
        return Promise.all(imageUrls(out).map(download));
      } catch (e) {
        if (isContentPolicy(e)) throw new Error("The AI model's content filter blocked this edit. Try a smaller painted area, or describe the change as a product/fashion edit.");
        throw e;
      }
    });
  const noteFallback = (r: AiResult) => {
    if (r.fellBack) qaExtra.push({ id: "fallback", label: "Model fallback", kind: "technical", result: "info", detail: `Nano Banana 3 could not make this (content filter or unavailable); ${r.model} was used instead.` });
    return r.images;
  };
  const edit = async (imgs: Buffer[], p: string) =>
    step(async (pr) => noteFallback(await aiEdit(imgs.map((x) => toDataUri(x)), p, n, { onProgress: pr })));

  const extend = async () => {
    const pad = await step(async () => D.padForExtend(original!, target.width, target.height));
    const gen = await inpaint(pad.padded, pad.mask, `${prompt} Extend the scene naturally beyond the borders; seamless continuation of background, lighting and perspective.`);
    results = await step(async () =>
      Promise.all(gen.map(async (g) => sharp(g).resize(target.width, target.height, { fit: "fill" }).composite([{ input: pad.placed, left: pad.left, top: pad.top }]).png().toBuffer())),
    );
    preserveMask = pad.mask;
  };

  switch (op.id) {
    case "resize_reframe":
      if (b.output.reframe_method === "extend_ai") await extend();
      else results = [await step(async () => D.resizeReframe(original!, target.width, target.height, b.output.reframe_method as "smart_crop" | "fit_pad"))];
      break;
    case "extend_image":
      await extend();
      break;
    case "optimize_export":
      results = [original!];
      break;
    case "add_text":
    case "add_logo":
      results = [original!];
      break;
    case "adjust_lighting":
    case "adjust_colors": {
      let base = original!;
      if (sliders) base = await step(async () => D.adjust(base, b.adjustments, mask));
      if (hasInstr) {
        if (mask) {
          const gen = await inpaint(base, mask, prompt);
          results = await step(async () => Promise.all(gen.map((g) => D.compositeMasked(base, g, mask, 4))));
          preserveMask = mask;
        } else results = await edit([base], prompt);
      } else {
        results = [base];
        if (mask) preserveMask = await D.dilateMask(mask, 8);
      }
      break;
    }
    case "remove_background":
      results = [
        await step(async (pr) => {
          const out = await runFal(FAL_MODELS.backgroundRemoval.id, FAL_MODELS.backgroundRemoval.input(toDataUri(original!)), pr);
          return download(imageUrls(out)[0]);
        }),
      ];
      if (b.output.format === "jpg") qaExtra.push({ id: "alpha", label: "Transparency", kind: "technical", result: "warn", detail: "JPG has no transparency — background flattened to white. Choose PNG or WebP to keep it transparent." });
      break;
    case "replace_background": {
      const cutout = await step(async (pr) => {
        const out = await runFal(FAL_MODELS.backgroundRemoval.id, FAL_MODELS.backgroundRemoval.input(toDataUri(original!)), pr);
        return download(imageUrls(out)[0]);
      });
      const gen = await edit([original!], `${prompt} Replace only the background. Keep the product's exact position, size, shape and colors.`);
      results = await step(async () => Promise.all(gen.map((g) => D.compositeCutout(g, cutout, src!.width, src!.height))));
      subjectMask = await D.alphaToMask(cutout);
      break;
    }
    case "improve_quality":
      results = [
        await step(async (pr) => {
          const out = await runFal(FAL_MODELS.upscale.id, FAL_MODELS.upscale.input(toDataUri(original!)), pr);
          return download(imageUrls(out)[0]);
        }),
      ];
      break;
    case "generate_image":
      if (refs.length) results = await edit(refs, prompt);
      else
        results = await step(async (pr) => noteFallback(await aiGenerate(prompt, n, aspectFor(target.width, target.height), pr)));
      results = await Promise.all(results.map((r) => D.resizeReframe(r, target.width, target.height, "smart_crop")));
      break;
    default: {
      // add/remove/replace object, reposition, retouch, combine, custom
      if (mask) {
        const gen = await inpaint(original!, mask, prompt);
        results = await step(async () => Promise.all(gen.map((g) => D.compositeMasked(original!, g, mask, 4))));
        preserveMask = mask;
      } else {
        results = await edit([original!, ...refs], prompt);
      }
    }
  }

  // AI models return their own resolution; keep the original size for edits of an existing image.
  if (src && !["resize_reframe", "extend_image", "generate_image", "improve_quality"].includes(op.id)) {
    results = await Promise.all(
      results.map(async (r) => {
        const m = await D.meta(r);
        return m.width === src.width && m.height === src.height ? r : sharp(r).resize(src.width, src.height, { fit: "cover" }).png().toBuffer();
      }),
    );
  }

  // ---- overlays, sizing, encoding --------------------------------------------
  const logoAssets = brandLogos();
  const fontPath = await brandFontPath(b.text_overlay.font);
  const needLogo = b.logo.enabled || op.id === "add_logo";
  const t = b.text_overlay;
  const needText = op.id === "add_text" || !!(t.headline.trim() || t.cta.trim());
  const resizeAfter = !["resize_reframe", "extend_image", "generate_image"].includes(op.id) && b.output.dimension_preset !== "original";

  const finals: { buf: Buffer; textContrast?: number; logo?: { variant: string; lum: number } }[] = [];
  for (const r of results) finals.push({ buf: r });

  if (resizeAfter) {
    const method = b.output.reframe_method === "fit_pad" ? "fit_pad" : "smart_crop";
    // Resize before overlays so text and logo are placed on the final canvas.
    await step(async () => {
      for (const f of finals) f.buf = await D.resizeReframe(f.buf, target.width, target.height, method);
    });
  }
  if (needLogo) {
    await step(async () => {
      const logos: { on_light?: Buffer; on_dark?: Buffer } = {};
      if (logoAssets.on_light) logos.on_light = await readAssetBuffer(logoAssets.on_light.id);
      if (logoAssets.on_dark) logos.on_dark = await readAssetBuffer(logoAssets.on_dark.id);
      for (const f of finals) {
        const r = await D.addLogo(f.buf, logos, b.logo);
        f.buf = r.buffer;
        f.logo = { variant: r.variantUsed, lum: r.bgLuminance };
      }
    });
  }
  if (needText) {
    await step(async () => {
      for (const f of finals) {
        const r = await D.addText(f.buf, t, fontPath);
        f.buf = r.buffer;
        f.textContrast = r.contrast;
      }
    });
  }
  const encoded = await step(async () => Promise.all(finals.map((f) => D.encode(f.buf, b.output.format, b.output.quality))));

  // ---- QA --------------------------------------------------------------------
  const qa = await step(async () => {
    const checks: QaCheck[] = [...qaExtra];
    const first = encoded[0];
    const fm = await D.meta(first);
    const expected = b.output.dimension_preset === "original" && src && !["generate_image"].includes(op.id) ? src : target;
    const okDims = op.id === "improve_quality" || (fm.width === expected.width && fm.height === expected.height);
    checks.push({ id: "dims", label: "Dimensions", kind: "technical", result: okDims ? "pass" : "warn", detail: `${fm.width} × ${fm.height} px${okDims ? "" : ` (expected ${expected.width} × ${expected.height})`}` });
    const kb = first.length / 1024;
    const limit = ["website", "product_page", "homepage"].includes(b.intended_use) ? 500 : b.intended_use === "email" ? 1024 : 30 * 1024;
    checks.push({ id: "size", label: "File size", kind: "technical", result: kb <= limit ? "pass" : "warn", detail: `${kb.toFixed(0)} KB${kb > limit ? ` — above ${limit} KB recommended for ${b.intended_use}. Try WebP or a lower quality.` : ""}` });
    const shortSide = Math.min(fm.width, fm.height);
    const minSide = ["meta_ads", "instagram", "tiktok", "social"].includes(b.intended_use) ? 1080 : 600;
    checks.push({ id: "res", label: "Resolution", kind: "technical", result: shortSide >= minSide ? "pass" : "warn", detail: `Shortest side ${shortSide}px (min ${minSide}px for ${b.intended_use})` });
    if (original && op.engine !== "deterministic" && !["improve_quality", "extend_image", "resize_reframe"].includes(op.id) && results[0]) {
      // Compare the core result (before overlays/resizing) at the same framing as the original.
      const s0 = await D.sharpness(original);
      const s1 = await D.sharpness(await sharp(results[0]).resize(src!.width, src!.height, { fit: "fill" }).png().toBuffer());
      const ratio = s0 > 0 ? s1 / s0 : 1;
      checks.push({ id: "sharp", label: "Sharpness vs original", kind: "technical", result: ratio > 0.6 ? "pass" : "warn", detail: `${Math.round(ratio * 100)}% of original detail` });
    }
    if (original && preserveMask && ["add_object", "remove_object", "replace_object", "reposition_element", "retouch_product", "custom_edit", "adjust_colors", "adjust_lighting"].includes(op.id)) {
      const d = await D.diffOutsideMask(original, finals[0].buf, await D.dilateMask(preserveMask, 6));
      checks.push({ id: "preserve", label: "Unchanged outside edit area", kind: "technical", result: d.mean < 1.5 ? "pass" : "warn", detail: `Mean pixel difference ${d.mean.toFixed(2)} / 255 outside the mask` });
    }
    if (original && subjectMask) {
      const inverse = await sharp(subjectMask).negate().png().toBuffer();
      const d = await D.diffOutsideMask(original, results[0], await D.dilateMask(inverse, 3));
      checks.push({ id: "fidelity", label: "Product fidelity", kind: "technical", result: d.mean < 2 ? "pass" : "warn", detail: `Product pixels differ by ${d.mean.toFixed(2)} / 255 from the original` });
    }
    if (finals[0].textContrast != null) {
      const c = finals[0].textContrast;
      checks.push({ id: "contrast", label: "Text contrast", kind: "technical", result: c >= 4.5 ? "pass" : c >= 3 ? "warn" : "fail", detail: `Contrast ratio ${c.toFixed(1)}:1 (WCAG AA: 4.5:1)` });
    }
    if (finals[0].logo) {
      const variantHex = finals[0].logo.variant === "on_light" ? BRAND_COLORS.midnight_black.hex : BRAND_COLORS.pure_white.hex;
      const c = D.contrastRatio(D.hexLuminance(variantHex), finals[0].logo.lum);
      checks.push({ id: "logo", label: "Logo contrast", kind: "technical", result: c >= 3 ? "pass" : "warn", detail: `${finals[0].logo.variant === "on_light" ? "Black" : "White"} logo, contrast ${c.toFixed(1)}:1` });
    }
    const copy = `${t.headline} ${t.subline} ${t.cta}`.toLowerCase();
    if (copy.trim()) {
      const flags = COPY_RED_FLAGS.filter((f) => copy.includes(f));
      checks.push({ id: "voice", label: "Brand voice (copy)", kind: "creative", result: flags.length ? "warn" : "pass", detail: flags.length ? `Possibly salesy/exaggerated: ${flags.join(", ")}` : "No exaggerated or salesy terms found" });
    }
    if (results.length < n && op.engine === "deterministic") {
      checks.push({ id: "variations", label: "Variations", kind: "technical", result: "info", detail: "Exact operations always produce one result; variations apply to AI steps." });
    }
    checks.push({ id: "review", label: "Creative review", kind: "creative", result: "info", detail: "Visual quality and brand fit need a human check — approve or request a revision." });
    return checks;
  });

  // ---- save outputs + version ---------------------------------------------------
  const ext = b.output.format;
  const mime = ext === "jpg" ? "image/jpeg" : `image/${ext}`;
  const saved: Asset[] = [];
  for (let i = 0; i < encoded.length; i++) {
    const m = await D.meta(encoded[i]);
    saved.push(
      await saveAsset(encoded[i], {
        kind: "output",
        filename: `${b.project_name.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}-v${job.versionNumber}${encoded.length > 1 ? `-${i + 1}` : ""}.${ext}`,
        mime,
        width: m.width,
        height: m.height,
        projectId: job.projectId,
        sourceAssetIds: [job.inputAssetId, ...b.reference_asset_ids].filter(Boolean) as string[],
        productIds: b.product_ids,
      }),
    );
  }
  await mutate((db) => {
    const j = db.jobs[jobId];
    const prev = Object.values(db.versions).filter((v) => v.projectId === j.projectId).sort((a, c) => c.number - a.number)[0];
    const v: Version = {
      id: newId(),
      projectId: j.projectId,
      number: j.versionNumber,
      jobId,
      parentVersionId: prev?.id,
      instructions: b.instructions,
      outputAssetIds: saved.map((s) => s.id),
      selectedAssetId: saved[0]?.id,
      createdAt: new Date().toISOString(),
    };
    db.versions[v.id] = v;
    j.qa = qa;
    j.outputAssetIds = v.outputAssetIds;
    j.status = "succeeded";
    j.finishedAt = new Date().toISOString();
    const p = db.projects[j.projectId];
    if (p) {
      p.updatedAt = j.finishedAt;
      if (p.approval === "approved") p.approval = "draft";
    }
  });
}

export function isNotConfigured(e: unknown) {
  return e instanceof ProviderNotConfigured;
}

export type { JobStep };

type StepFn = <T>(fn: (setDetail: (d: string) => void) => Promise<T>) => Promise<T>;

const NO_PHOTOS = "No product photos found for the chosen colour(s). Upload a photo of the boxer under Assets → Products; every photo there is used automatically.";

async function runAdJob(jobId: string, b: Brief, step: StepFn, skip: (d: string) => Promise<void>, refIds: string[], referenceAd?: Buffer, photoFallback = false) {
  const job = read().jobs[jobId];
  if (b.ad.style === "creative") return runRecreateAd(jobId, b, step, skip, refIds, referenceAd, photoFallback);
  const n = b.output.variation_count;
  const qa: QaCheck[] = [];
  if (photoFallback) qa.push({ id: "photos", label: "Product photos", kind: "creative", result: "warn", detail: "No photo in Assets is filed under the chosen colour, so other product photos were used as reference. Set the colour on the photo in Assets for an exact match." });
  let layout = (b.ad.layout === "auto" ? "text_top_product_bottom" : b.ad.layout) as ConcreteLayout;
  let arrangement = b.ad.arrangement.trim();
  let count = b.ad.product_count;

  // 1. Layout from the reference ad (structure only).
  if (b.ad.layout === "auto" && referenceAd) {
    await step(async (pr) => {
      if (!claudeConfigured()) {
        pr("Claude API not connected — used 'Text top · product bottom'");
        qa.push({ id: "layout", label: "Layout", kind: "creative", result: "info", detail: "Claude API not connected: the reference ad could not be analyzed, default layout used. Add ANTHROPIC_API_KEY for automatic layout matching." });
        return;
      }
      const a = await analyzeReferenceAd(referenceAd);
      layout = a.layout;
      if (!arrangement) arrangement = a.arrangement;
      if (b.ad.product_count > 0) count = a.product_count;
      pr(`${layout.replaceAll("_", " ")} · ${a.product_count} product(s)`);
      qa.push({ id: "layout", label: "Layout from reference", kind: "creative", result: "info", detail: [a.arrangement, ...a.observations].filter(Boolean).join(" · ") });
    });
  }

  // Copy: AI writes the empty fields when asked.
  const copy = { headline: b.text_overlay.headline, proof_line: b.ad.proof_line, subline: b.text_overlay.subline, cta: b.text_overlay.cta };
  const emptyFields = (Object.keys(copy) as CopyField[]).filter((k) => !copy[k].trim());
  if (b.ad.ai_copy && emptyFields.length) {
    await step(async (pr) => {
      const r = await writeAdCopy({
        fields: emptyFields,
        current: copy,
        products: count > 0 ? b.product_ids.map((id) => PRODUCTS.find((p) => p.id === id)?.label ?? id) : [],
        direction: b.ad.instructions || b.ad.concept_angle,
        claims: brandSettings().approvedClaims,
        voiceRules: BRAND_RULES.filter((r2) => r2.group === "Voice & Tone" && r2.status === "confirmed").map((r2) => r2.rule),
        language: b.language === "en" ? "en" : "nl",
        style: b.ad.style,
        scene: b.ad.scene,
        referenceAd,
      });
      Object.assign(copy, r);
      pr(`"${copy.headline}"`);
    });
    qa.push({ id: "copy", label: "AI copy", kind: "creative", result: "info", detail: `Written by AI: ${emptyFields.join(", ")}. Edit the fields and revise if you want other words.` });
  }

  // Instructions / feedback → concrete controls.
  // Lifestyle and creative both make one full AI scene; text and logo are placed on top.
  const creative = (b.ad.style as string) === "creative"; // handled by runRecreateAd; kept for old briefs
  const lifestyle = b.ad.style === "lifestyle" || creative;
  const visualsOf = (j: Job) => (lifestyle ? j.sceneIds : j.productCutoutIds);
  const prevJob = Object.values(read().jobs)
    .filter((j) => j.projectId === job.projectId && j.id !== jobId && j.status === "succeeded" && visualsOf(j)?.length)
    .sort((x, y) => y.createdAt.localeCompare(x.createdAt))[0];
  let adj: AdAdjustments = {
    product_scale: b.ad.product_scale,
    text_scale: b.ad.text_scale,
    product_offset_x: b.ad.product_offset_x,
    product_offset_y: b.ad.product_offset_y,
    background: b.ad.background,
    layout,
    regenerate_product: false,
    product_direction: "",
    summary: "",
  };
  if (b.ad.instructions.trim()) {
    adj = await step(async (pr) => {
      if (claudeConfigured()) {
        try {
          const prevOut = prevJob?.outputAssetIds[0];
          const img = prevOut ? await readAssetBuffer(prevOut) : undefined;
          const r = await interpretAdInstructions(b.ad.instructions, { ...adj, headline: b.text_overlay.headline }, img);
          pr(r.summary);
          return r;
        } catch (e) {
          pr(`Claude unavailable (${(e as Error).message.slice(0, 60)}) — used simple rules`);
        }
      }
      const r = ruleAdjust(b.ad.instructions, adj);
      pr(r.summary);
      return r;
    });
    qa.push({ id: "instructions", label: "Your instructions", kind: "creative", result: "info", detail: adj.summary || "Applied" });
    layout = adj.layout as ConcreteLayout;
  }

  // 2+3. Product visual → cutout (or reuse from previous version).
  let cutoutIds: string[] = [];
  const noProduct = !lifestyle && count === 0;
  const forcedKeep = b.ad.reuse_product || b.ad.product_mode === "keep";
  const reuse = !noProduct && (forcedKeep || (b.ad.product_mode === "auto" && !adj.regenerate_product && !!prevJob));
  if (noProduct) {
    // Brand ad without a product: nothing to generate.
  } else if (reuse) {
    if (!prevJob) throw new Error("No earlier product image in this project to reuse. Choose 'New product image'.");
    cutoutIds = visualsOf(prevJob)!;
    if (!forcedKeep) {
      await skip(`Not needed — current ${lifestyle ? "scene" : "product image"} reused (no AI cost)`);
      if (!lifestyle) await skip("Not needed");
    }
    if (forcedKeep && adj.regenerate_product)
      qa.push({ id: "keep", label: "Product image", kind: "creative", result: "warn", detail: "Your instructions seem to change the boxers themselves, but 'Keep product image' was selected. Choose 'New product image' to apply that." });
  } else if (lifestyle) {
    const productRefIds = count > 0 ? refIds.filter((id) => read().assets[id]?.kind === "product_ref") : [];
    if (count > 0 && productRefIds.length === 0) throw new Error(NO_PHOTOS);
    const colors = b.product_ids.map((id) => PRODUCTS.find((p) => p.id === id)?.label.replace("LEAFS Boxer — ", "").toLowerCase()).filter(Boolean);
    const textZone = layout === "product_top_text_bottom" ? "bottom third" : layout === "text_left_product_right" ? "left half" : "top third";
    const direction = adj.product_direction || (!claudeConfigured() ? b.ad.instructions.trim() : "");
    // The reference ad is never shown to the image model (it copies too literally).
    // With Claude it is turned into a scene description; without Claude only the user's scene is used.
    let sceneText = b.ad.scene.trim();
    const productLine = count > 0 ? `${count} LEAFS men's boxer briefs${colors.length ? ` in ${colors.join(" and ")}` : ""}` : "the LEAFS brand mood, no product";
    if (creative && referenceAd && !sceneText && claudeConfigured()) {
      try {
        sceneText = await describeCreativeStyle(referenceAd, productLine);
        qa.push({ id: "inspiration", label: "Style taken from the reference", kind: "creative", result: "info", detail: sceneText });
      } catch {
        /* fall back to a default creative scene */
      }
    } else if (referenceAd && !sceneText && claudeConfigured()) {
      try {
        sceneText = await describeSceneFromReference(referenceAd, count > 0 ? "a man wearing black or green boxer briefs" : "a man, fully dressed");
        qa.push({ id: "inspiration", label: "Reference used as inspiration", kind: "creative", result: "info", detail: `Scene from the reference: ${sceneText}` });
      } catch {
        /* fall back to the default scene */
      }
    } else if (referenceAd && !sceneText) {
      qa.push({ id: "inspiration", label: "Reference not used for the photo", kind: "creative", result: "info", detail: "Without the Claude API the reference ad is not sent to the image model (it would be copied). Describe the scene yourself." });
    }
    const prompt = creative ? [
      `Premium, eye-catching product advertising image for LEAFS: ${sceneText || `${productLine} floating at playful angles against a bright, airy backdrop with soft light and a few tasteful decorative elements`}.`,
      count > 0
        ? `The ${count} boxer briefs are the hero and must match the product reference photos exactly: the same short trunk cut, the same fabric colour, the same waistband with the same small 'Leafs.' print, the same front pouch seam. Show only the boxer briefs as products — no packaging, no bottles, no other products.`
        : "No product is shown; this is a brand mood image.",
      `Keep the ${textZone} of the frame calm for text (no busy details there).`,
      direction ? `Additional direction: ${direction}` : "",
      "Vertical 9:16 composition, photorealistic or high-end 3D render quality. No text, no letters, no logos. LEAFS is a brand name — no leaves or plants.",
    ].filter(Boolean).join(" ") : [
      `Photorealistic premium lifestyle photo for a LEAFS underwear ad: ${sceneText || "a confident man in a calm, minimal, sunlit interior, relaxed natural pose"}.`,
      count > 0
        ? `The man wears LEAFS boxer briefs ${colors.length ? `in ${colors.join(" and ")}` : ""} that match the product reference photos exactly: the same short trunk cut, the same fabric color, the same waistband with the same small 'Leafs.' print, the same front pouch seam.`
        : "No underwear is shown; this is a brand mood image (people fully dressed if present).",
      "Tasteful, non-explicit, editorial, natural skin, soft natural light, clean minimal setting, lots of calm negative space.",
      `Keep the ${textZone} of the frame calm and uncluttered for text (no busy details there).`,
      direction ? `Additional direction: ${direction}` : "",
      "Vertical 9:16 composition. No text, no added logos. LEAFS is a brand name — no leaves or plants.",
    ].filter(Boolean).join(" ");
    await mutate((db) => {
      const j = db.jobs[jobId];
      if (j.plan) j.plan.prompt = prompt;
    });
    const productRefsBuf = await Promise.all(productRefIds.map(async (id) => D.normalize(await readAssetBuffer(id))));
    const images = productRefsBuf.map((x) => toDataUri(x));
    const scenes = await step(async (pr) => {
      const r = images.length === 0 ? await aiGenerate(prompt, n, "9:16", pr) : await aiEdit(images, prompt, n, { aspect: "9:16", onProgress: pr });
      if (r.fellBack) qa.push({ id: "fallback", label: "Model fallback", kind: "technical", result: "info", detail: `Nano Banana 3 could not make this (content filter or unavailable); ${r.model} was used instead.` });
      return r.images;
    });
    for (const sc of scenes) {
      const m = await D.meta(sc);
      cutoutIds.push((await saveAsset(sc, { kind: "intermediate", filename: "lifestyle-scene.png", mime: "image/png", width: m.width, height: m.height, projectId: job.projectId, productIds: b.product_ids, sourceAssetIds: productRefIds })).id);
    }
    qa.push({ id: "scene", label: "Scene", kind: "creative", result: "info", detail: creative ? "AI-generated scene in the style of the reference — check the boxers (colour, waistband, seams) before using it." : "AI-generated lifestyle photo — check the boxer (color, waistband, seams) and the person before using it." });
  } else {
    const productRefIds = refIds.filter((id) => read().assets[id]?.kind === "product_ref");
    if (productRefIds.length === 0) throw new Error(NO_PHOTOS);
    const colors = b.product_ids.map((id) => PRODUCTS.find((p) => p.id === id)?.label.replace("LEAFS Boxer — ", "").toLowerCase()).filter(Boolean);
    const colorText = colors.length > 1 ? `in ${colors.join(" and ")}` : `in ${colors[0] ?? "the reference color"}`;
    if (!arrangement && referenceAd && claudeConfigured()) {
      try {
        arrangement = (await analyzeReferenceAd(referenceAd)).arrangement;
      } catch {
        /* default arrangement */
      }
    }
    const arr = arrangement || (count > 1 ? "stacked on top of each other and slightly fanned out diagonally, overlapping, all waistbands visible" : "laid flat, front view, waistband on top");
    const prompt = [
      `Studio product photo of ${count} LEAFS men's boxer briefs ${colorText}, ${arr}.`,
      "The boxer briefs must match the product reference photos exactly: the same short trunk cut, the same fabric color, the same waistband with the same small 'Leafs.' print, the same front pouch seam and stitching.",
      "Show only the boxer briefs — no person, no body, no mannequin, no hanger, no packaging.",
      "Plain solid light grey background, soft even studio lighting, subtle natural shadow, crisp fabric detail, photorealistic.",
      adj.product_direction || (!claudeConfigured() && b.ad.instructions.trim()) ? `Additional direction from the user: ${adj.product_direction || b.ad.instructions.trim()}` : "",
      "No text anywhere. LEAFS is a brand name — no leaves or plants.",
    ].filter(Boolean).join(" ");
    await mutate((db) => {
      const j = db.jobs[jobId];
      if (j.plan) j.plan.prompt = prompt;
    });
    const productRefsBuf = await Promise.all(productRefIds.map(async (id) => D.normalize(await readAssetBuffer(id))));
    // Reference ads are never sent to the image model (it copies their prints and colors).
    const images = productRefsBuf;
    const visuals = await step(async (pr) => {
      const r = await aiEdit(images.map((x) => toDataUri(x)), prompt, n, { onProgress: pr });
      if (r.fellBack) qa.push({ id: "fallback", label: "Model fallback", kind: "technical", result: "info", detail: `Nano Banana 3 could not make this (content filter or unavailable); ${r.model} was used instead.` });
      return r.images;
    });
    const cutouts = await step(async (pr) =>
      Promise.all(
        visuals.map(async (v) => {
          const out = await runFal(FAL_MODELS.backgroundRemoval.id, FAL_MODELS.backgroundRemoval.input(toDataUri(v)), pr);
          return download(imageUrls(out)[0]);
        }),
      ),
    );
    for (const c of cutouts) {
      const m = await D.meta(c);
      cutoutIds.push((await saveAsset(c, { kind: "intermediate", filename: "product-cutout.png", mime: "image/png", width: m.width, height: m.height, projectId: job.projectId, productIds: b.product_ids, sourceAssetIds: productRefIds })).id);
    }
  }

  // 4. Compose every format for every product variation.
  const logos = brandLogos();
  const logoBufs: { on_light?: Buffer; on_dark?: Buffer } = {};
  if (logos.on_light) logoBufs.on_light = await readAssetBuffer(logos.on_light.id);
  if (logos.on_dark) logoBufs.on_dark = await readAssetBuffer(logos.on_dark.id);
  const fontPath = await brandFontPath(b.text_overlay.font);
  const formats = AD_FORMATS.filter((f) => b.ad.formats.includes(f.id));
  const composed = await step(async () => {
    const res: { buf: Buffer; format: (typeof formats)[number]; variation: number; info: Awaited<ReturnType<typeof composeAd>> }[] = [];
    const visuals: (string | undefined)[] = cutoutIds.length ? cutoutIds : [undefined];
    for (let v = 0; v < visuals.length; v++) {
      const cut = visuals[v] ? await readAssetBuffer(visuals[v]!) : undefined;
      for (const f of formats) {
        const info = lifestyle
          ? { ...(await composeLifestyleAd({
              width: f.width,
              height: f.height,
              layout,
              scene: cut!,
              logos: logoBufs,
              text: { headline: copy.headline, proof: copy.proof_line, subline: copy.subline, cta: copy.cta },
              fontfile: fontPath,
              tune: { textScale: adj.text_scale },
            })), textRegionLuminance: 0, productBox: { left: 0, top: 0, width: f.width, height: f.height }, textBox: { x: 0, y: 0, w: 0, h: 0, align: "left" as const } }
          : await composeAd({
          width: f.width,
          height: f.height,
          layout,
          background: adj.background,
          productCutout: cut,
          tune: { productScale: adj.product_scale, textScale: adj.text_scale, offsetX: adj.product_offset_x, offsetY: adj.product_offset_y },
          logos: logoBufs,
          text: { headline: copy.headline, proof: copy.proof_line, subline: copy.subline, cta: copy.cta },
          fontfile: fontPath,
        });
        res.push({ buf: info.buffer, format: f, variation: v, info });
      }
    }
    return res;
  });

  const encoded = await step(async () => Promise.all(composed.map((c) => D.encode(c.buf, b.output.format, b.output.quality))));

  // 5. QA.
  const checks = await step(async () => {
    const first = composed[0];
    qa.push({ id: "formats", label: "Formats", kind: "technical", result: "pass", detail: formats.map((f) => `${f.width}×${f.height}`).join(", ") });
    const maxKb = Math.max(...encoded.map((e) => e.length / 1024));
    qa.push({ id: "size", label: "File size", kind: "technical", result: maxKb <= 30 * 1024 ? "pass" : "warn", detail: `Largest ${maxKb.toFixed(0)} KB` });
    const c = first.info.textContrast;
    qa.push({ id: "contrast", label: "Text contrast", kind: "technical", result: c >= 4.5 ? "pass" : c >= 3 ? "warn" : "fail", detail: lifestyle ? `${c.toFixed(1)}:1 on the photo (with gradient)${c < 4.5 ? " — ask for a calmer/darker text area in feedback" : ""}` : `${c.toFixed(1)}:1 on ${adj.background.replace("_", " ")}` });
    const overflow = composed.some((x) => x.info.textOverflow);
    qa.push({ id: "fit", label: "Text fits layout", kind: "technical", result: overflow ? "warn" : "pass", detail: overflow ? "Text was shrunk to the minimum and may still overlap — shorten the headline or supporting text." : "All text fits its area in every format" });
    if (first.info.logo) {
      const derived = false;
      qa.push({ id: "logo", label: "Logo", kind: "technical", result: first.info.logo.contrast >= 3 ? "pass" : "warn", detail: `${first.info.logo.variant === "on_dark" ? "White" : "Black"} logo, contrast ${first.info.logo.contrast.toFixed(1)}:1${derived ? " · white version made from the black file — upload the official white logo when available" : ""}` });
    } else {
      qa.push({ id: "logo", label: "Logo", kind: "technical", result: "warn", detail: "No logo uploaded — add it on the Brand rules tab." });
    }
    if (usingFallbackFont(fontPath)) qa.push({ id: "font", label: "Typography", kind: "technical", result: "info", detail: "Montserrat (free look-alike of Mont) was used. Upload licensed Mont files on the Brand rules tab for the exact brand font." });
    const allCopy = `${copy.headline} ${copy.proof_line} ${copy.subline} ${copy.cta}`.toLowerCase();
    const flags = COPY_RED_FLAGS.filter((f) => allCopy.includes(f));
    qa.push({ id: "voice", label: "Brand voice (copy)", kind: "creative", result: flags.length ? "warn" : "pass", detail: flags.length ? `Possibly salesy/exaggerated: ${flags.join(", ")}` : "No exaggerated or salesy terms found" });
    if (!lifestyle && !noProduct) qa.push({ id: "product", label: "Product accuracy", kind: "creative", result: "info", detail: reuse ? "Product image reused from the previous version." : "AI-generated product visual — compare color, waistband print and seams with the real boxer before using it." });
    qa.push({ id: "review", label: "Creative review", kind: "creative", result: "info", detail: "Check the ad visually and approve or request a revision. Offers and claims must be true for LEAFS." });
    return qa;
  });

  // 6. Save outputs + version.
  const ext = b.output.format;
  const mime = ext === "jpg" ? "image/jpeg" : `image/${ext}`;
  const saved: Asset[] = [];
  const slug = b.project_name.replace(/[^a-z0-9]+/gi, "-").toLowerCase();
  for (let i = 0; i < encoded.length; i++) {
    const c = composed[i];
    saved.push(
      await saveAsset(encoded[i], {
        kind: "output",
        filename: `${slug}-v${job.versionNumber}-${c.format.id.replace("_", "x")}${cutoutIds.length > 1 ? `-${c.variation + 1}` : ""}.${ext}`,
        mime,
        width: c.format.width,
        height: c.format.height,
        projectId: job.projectId,
        sourceAssetIds: [...(cutoutIds[c.variation] ? [cutoutIds[c.variation]] : []), ...(b.ad.reference_ad_asset_id ? [b.ad.reference_ad_asset_id] : [])],
        productIds: b.product_ids,
        tags: [c.format.id],
      }),
    );
  }
  await mutate((db) => {
    const j = db.jobs[jobId];
    const prev = Object.values(db.versions).filter((v) => v.projectId === j.projectId).sort((a, c) => c.number - a.number)[0];
    const v: Version = {
      id: newId(),
      projectId: j.projectId,
      number: j.versionNumber,
      jobId,
      parentVersionId: prev?.id,
      instructions: copy.headline,
      outputAssetIds: saved.map((x) => x.id),
      selectedAssetId: saved[0]?.id,
      createdAt: new Date().toISOString(),
    };
    db.versions[v.id] = v;
    j.qa = checks;
    j.outputAssetIds = v.outputAssetIds;
    if (lifestyle) j.sceneIds = cutoutIds;
    else j.productCutoutIds = cutoutIds;
    // Store the resolved settings (incl. AI-written copy) so the next revision continues from here.
    j.brief.text_overlay = { ...j.brief.text_overlay, headline: copy.headline, subline: copy.subline, cta: copy.cta };
    j.brief.ad = {
      ...j.brief.ad,
      background: adj.background,
      layout,
      instructions: "",
      proof_line: copy.proof_line,
      product_scale: adj.product_scale,
      text_scale: adj.text_scale,
      product_offset_x: adj.product_offset_x,
      product_offset_y: adj.product_offset_y,
    };
    j.status = "succeeded";
    j.finishedAt = new Date().toISOString();
    const p = db.projects[j.projectId];
    if (p) {
      p.updatedAt = j.finishedAt;
      if (p.approval === "approved") p.approval = "draft";
    }
  });
}

/**
 * Recreate a reference ad ("Like reference"): translate it into a LEAFS ad, render the full ad (layout, our
 * boxers, our copy, our palette), let Claude check it and fix once, then place the real logo and fit formats.
 * Revisions reuse the earlier translation and edit the earlier render with the feedback.
 */
async function runRecreateAd(jobId: string, b: Brief, step: StepFn, skip: (d: string) => Promise<void>, refIds: string[], referenceAd?: Buffer, photoFallback = false) {
  const job = read().jobs[jobId];
  const n = b.output.variation_count;
  const qa: QaCheck[] = [];
  if (!claudeConfigured()) throw new Error("Recreating an ad needs the Claude API (ANTHROPIC_API_KEY) to read and translate the reference.");
  if (photoFallback) qa.push({ id: "photos", label: "Product photos", kind: "creative", result: "warn", detail: "No photo in Assets is filed under the chosen colour, so other product photos were used as reference. Set the colour on the photo in Assets for an exact match." });

  // How many boxers follows the reference (decided in the translation step); here only the colours are known.
  const colors = b.product_ids.map((id) => PRODUCTS.find((p) => p.id === id)?.label.replace("LEAFS Boxer — ", "").toLowerCase()).filter((c): c is string => !!c);
  const productLine = `LEAFS men's bamboo boxer briefs${colors.length ? ` in ${colors.join(" and ")}` : ""} — as many as the reference shows of its own product (max 3)`;
  const userCopy = { headline: b.text_overlay.headline, subline: b.text_overlay.subline, proof: b.ad.proof_line, cta: b.text_overlay.cta };
  const feedback = b.ad.instructions.trim();
  const prevJob = Object.values(read().jobs)
    .filter((j) => j.projectId === job.projectId && j.id !== jobId && j.status === "succeeded" && j.adaptation && j.sceneIds?.length)
    .sort((x, y) => y.createdAt.localeCompare(x.createdAt))[0];
  const revising = !!prevJob && !!feedback;

  // 1. Translate the reference into a LEAFS ad.
  let adaptation: Adaptation;
  if (revising) {
    adaptation = structuredClone(prevJob.adaptation as unknown as Adaptation);
    // Copy typed in the form wins over the earlier translation.
    const byRole: Record<string, string | undefined> = { headline: userCopy.headline, subline: userCopy.subline, cta: userCopy.cta };
    for (const e of adaptation.elements) if (byRole[e.role]?.trim()) e.leafs = byRole[e.role]!.trim();
    await skip("Earlier translation reused — your feedback is applied to the last version");
  } else {
    if (!referenceAd) throw new Error("Add the reference ad you want to recreate.");
    adaptation = await step(async (pr) => {
      const quotes = await painQuotes().catch(() => []);
      pr(quotes.length ? `${quotes.length} customer quotes used` : "Product facts and brand rules");
      const a = await adaptReferenceAd({
        reference: referenceAd,
        language: b.language === "en" ? "en" : "nl",
        productLine,
        productFacts: PRODUCT_FACTS.join("\n"),
        brandRules: BRAND_RULES.filter((r) => r.group === "Voice & Tone" && r.status === "confirmed").map((r) => r.rule),
        approvedClaims: brandSettings().approvedClaims,
        customerQuotes: quotes,
        userCopy,
        direction: [b.ad.scene.trim(), feedback].filter(Boolean).join(" "),
      });
      pr(`${a.ad_type} · ${a.elements.length} text elements`);
      return a;
    });
  }
  const count = typeof adaptation.product_count === "number" ? adaptation.product_count : b.ad.product_count;
  qa.push({ id: "adaptation", label: "Translated to LEAFS", kind: "creative", result: "info", detail: `${adaptation.ad_type}: ${adaptation.idea}` });
  qa.push({ id: "adapted_copy", label: "Copy (reference → LEAFS)", kind: "creative", result: "info", detail: adaptation.elements.map((e) => `${e.reference ? `“${e.reference}” → ` : ""}“${e.leafs}”`).join(" · ") || "No text" });
  if (adaptation.palette.notes) qa.push({ id: "palette", label: "Colours", kind: "creative", result: "info", detail: adaptation.palette.notes });
  if (adaptation.dropped.length) qa.push({ id: "dropped", label: "Not carried over", kind: "creative", result: "info", detail: adaptation.dropped.join(" · ") });

  // 2. Render the full ad.
  const formats = AD_FORMATS.filter((f) => b.ad.formats.includes(f.id));
  const aspect = formats.some((f) => f.id === "4_5") ? "4:5" : formats[0]?.id === "9_16" ? "9:16" : formats[0]?.id === "1_1" ? "1:1" : adaptation.aspect;
  const productRefIds = count > 0 ? refIds.filter((id) => read().assets[id]?.kind === "product_ref") : [];
  if (count > 0 && productRefIds.length === 0) throw new Error(NO_PHOTOS);
  const productImgs = await Promise.all(productRefIds.slice(0, 4).map(async (id) => toDataUri(await D.normalize(await readAssetBuffer(id)))));
  const base = revising ? await readAssetBuffer(prevJob.sceneIds![0]) : referenceAd!;
  const baseUri = toDataUri(await D.normalize(base));
  const promptFor = (fix?: string) =>
    revising
      ? [
          `Edit the FIRST image (our current LEAFS ad). Keep everything that is not mentioned exactly as it is — layout, text, colours, product.`,
          `Change: ${feedback}`,
          fix ? `Also correct: ${fix}` : "",
          `Rules that must stay true: text only from this list, spelled exactly: ${adaptation.elements.map((e) => `"${e.leafs}"`).join(", ")}. Colours only ${adaptation.palette.background}, ${adaptation.palette.surface}, ${adaptation.palette.text_on_background}, ${adaptation.palette.text_on_surface}, ${adaptation.palette.accent}. Keep the logo spot empty. The boxers must keep matching the other reference images.`,
        ].filter(Boolean).join("\n\n")
      : recreatePrompt(adaptation, { productCount: count, colors, aspect, fix });
  const prompt = promptFor();
  await mutate((db) => {
    const j = db.jobs[jobId];
    if (j.plan) j.plan.prompt = prompt;
  });
  let renders = await step(async (pr) => {
    const r = await aiEdit([baseUri, ...productImgs], prompt, n, { aspect, onProgress: pr });
    if (r.fellBack) qa.push({ id: "fallback", label: "Model fallback", kind: "technical", result: "info", detail: `Nano Banana 3 could not make this; ${r.model} was used instead.` });
    return r.images;
  });

  // 3. Art-director check, one corrective pass per variation that fails.
  const reviews = await step(async (pr) => {
    const out: Awaited<ReturnType<typeof reviewRecreatedAd>>[] = [];
    for (let i = 0; i < renders.length; i++) {
      pr(`Checking ${i + 1}/${renders.length}`);
      let rv = await reviewRecreatedAd({ image: renders[i], reference: referenceAd ?? base, adaptation, productCount: count }).catch(() => null);
      if (rv && !rv.pass && rv.fix_instructions) {
        pr(`Fixing ${i + 1}: ${rv.issues[0]?.slice(0, 60) ?? ""}`);
        try {
          const fixed = await aiEdit([toDataUri(renders[i]), ...productImgs], `Edit the FIRST image. Keep everything else exactly as it is and only correct: ${rv.fix_instructions}\nAll text must stay exactly: ${adaptation.elements.map((e) => `"${e.leafs}"`).join(", ")}. Keep the logo spot empty.`, 1, { aspect });
          const rv2 = await reviewRecreatedAd({ image: fixed.images[0], reference: referenceAd ?? base, adaptation, productCount: count }).catch(() => null);
          if (!rv2 || rv2.score >= rv.score) {
            renders[i] = fixed.images[0];
            rv = rv2 ?? rv;
          }
        } catch {
          /* keep the first render */
        }
      }
      out.push(rv ?? { pass: true, score: 0, issues: ["Automatic check unavailable — check the ad yourself."], fix_instructions: "", logo_box: null, logo_on: "light" });
    }
    return out;
  });
  renders = [...renders];
  reviews.forEach((rv, i) =>
    qa.push({
      id: `review_${i}`,
      label: `Art-director check${renders.length > 1 ? ` ${i + 1}` : ""}`,
      kind: "creative",
      result: rv.pass ? "pass" : "warn",
      detail: `${rv.score ? `${rv.score}/10. ` : ""}${rv.issues.length ? rv.issues.join(" · ") : "Text, colours and product match the brief."}`,
    }),
  );

  const sceneIds: string[] = [];
  for (const r of renders) {
    const m = await D.meta(r);
    sceneIds.push((await saveAsset(r, { kind: "intermediate", filename: "recreated-ad.png", mime: "image/png", width: m.width, height: m.height, projectId: job.projectId, productIds: b.product_ids, sourceAssetIds: productRefIds })).id);
  }

  // 4. Official logo + formats.
  const logos = brandLogos();
  const logoBufs: { on_light?: Buffer; on_dark?: Buffer } = {};
  if (logos.on_light) logoBufs.on_light = await readAssetBuffer(logos.on_light.id);
  if (logos.on_dark) logoBufs.on_dark = await readAssetBuffer(logos.on_dark.id);
  let logoInfo: { placed: boolean; contrast?: number; variant?: string } = { placed: false };
  const composed = await step(async () => {
    const res: { buf: Buffer; format: (typeof formats)[number]; variation: number }[] = [];
    for (let v = 0; v < renders.length; v++) {
      const withLogo = await placeLogoInBox(renders[v], logoBufs, reviews[v]?.logo_box ?? null);
      if (v === 0) logoInfo = withLogo;
      for (const f of formats) res.push({ buf: await fitToFormat(withLogo.buffer, f.width, f.height), format: f, variation: v });
    }
    return res;
  });
  const encoded = await step(async () => Promise.all(composed.map((c) => D.encode(c.buf, b.output.format, b.output.quality))));

  const checks = await step(async () => {
    qa.push({ id: "formats", label: "Formats", kind: "technical", result: "pass", detail: `${formats.map((f) => `${f.width}×${f.height}`).join(", ")} — rendered at ${aspect}, other formats extended in the ad's own background colour (nothing cropped)` });
    const maxKb = Math.max(...encoded.map((e) => e.length / 1024));
    qa.push({ id: "size", label: "File size", kind: "technical", result: maxKb <= 30 * 1024 ? "pass" : "warn", detail: `Largest ${maxKb.toFixed(0)} KB` });
    qa.push(
      logoInfo.placed
        ? { id: "logo", label: "Logo", kind: "technical", result: (logoInfo.contrast ?? 0) >= 3 ? "pass" : "warn", detail: `Official ${logoInfo.variant === "on_dark" ? "white" : "black"} logo file placed in the logo spot, contrast ${(logoInfo.contrast ?? 0).toFixed(1)}:1` }
        : { id: "logo", label: "Logo", kind: "technical", result: "warn", detail: "No logo uploaded — add it on the Brand rules tab." },
    );
    const allCopy = adaptation.elements.map((e) => e.leafs).join(" ").toLowerCase();
    const flags = COPY_RED_FLAGS.filter((f) => allCopy.includes(f));
    qa.push({ id: "voice", label: "Brand voice (copy)", kind: "creative", result: flags.length ? "warn" : "pass", detail: flags.length ? `Possibly salesy/exaggerated: ${flags.join(", ")}` : "No exaggerated or salesy terms found" });
    qa.push({ id: "review", label: "Creative review", kind: "creative", result: "info", detail: "AI-made text can still contain a wrong letter: read every word and check the boxers before using it. Feedback below edits this version." });
    return qa;
  });

  const ext = b.output.format;
  const mime = ext === "jpg" ? "image/jpeg" : `image/${ext}`;
  const slug = b.project_name.replace(/[^a-z0-9]+/gi, "-").toLowerCase();
  const saved: Asset[] = [];
  for (let i = 0; i < encoded.length; i++) {
    const c = composed[i];
    saved.push(
      await saveAsset(encoded[i], {
        kind: "output",
        filename: `${slug}-v${job.versionNumber}-${c.format.id.replace("_", "x")}${renders.length > 1 ? `-${c.variation + 1}` : ""}.${ext}`,
        mime,
        width: c.format.width,
        height: c.format.height,
        projectId: job.projectId,
        sourceAssetIds: [sceneIds[c.variation], ...(b.ad.reference_ad_asset_id ? [b.ad.reference_ad_asset_id] : [])].filter(Boolean) as string[],
        productIds: b.product_ids,
        tags: [c.format.id],
      }),
    );
  }
  const headline = adaptation.elements.find((e) => e.role === "headline")?.leafs ?? "";
  await mutate((db) => {
    const j = db.jobs[jobId];
    const prev = Object.values(db.versions).filter((v) => v.projectId === j.projectId).sort((a, c) => c.number - a.number)[0];
    const v: Version = {
      id: newId(),
      projectId: j.projectId,
      number: j.versionNumber,
      jobId,
      parentVersionId: prev?.id,
      instructions: feedback || headline,
      outputAssetIds: saved.map((x) => x.id),
      selectedAssetId: saved[0]?.id,
      createdAt: new Date().toISOString(),
    };
    db.versions[v.id] = v;
    j.qa = checks;
    j.outputAssetIds = v.outputAssetIds;
    j.sceneIds = sceneIds;
    j.adaptation = adaptation as unknown as Record<string, unknown>;
    j.brief.ad = { ...j.brief.ad, instructions: "" };
    j.status = "succeeded";
    j.finishedAt = new Date().toISOString();
    const p = db.projects[j.projectId];
    if (p) {
      p.updatedAt = j.finishedAt;
      if (p.approval === "approved") p.approval = "draft";
    }
  });
}
