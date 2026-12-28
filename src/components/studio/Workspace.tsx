"use client";
import { SendToReview } from "./SendToReview";
import { cloneElement, isValidElement, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  DIMENSION_PRESETS, INTENDED_USES, OPERATIONS, OUTPUT_FORMATS, POSITIONS, POSITION_LABEL, PRODUCTS,
  PROTECTED_ELEMENTS, QUALITY_LEVELS, REALISM_LEVELS, REFRAME_METHODS, STYLES, STYLE_LABEL,
  AD_FORMATS, AD_LAYOUTS,
  getCreativeType, getOperation, type CategoryId, type EditingOperation, type ProductionMode,
} from "@/lib/studio/shared/catalog";
import { BriefSchema, type Brief } from "@/lib/studio/shared/brief";
import { BRAND_RULES } from "@/lib/studio/shared/brand";
import type { AdConcept, Asset, Job, ProjectDetail, ProviderStatus, Version } from "@/lib/studio/shared/models";
import { TypePicker } from "./TypePicker";
import { Uploader, uploadFile } from "./Uploader";
import { MaskPainter, type MaskPainterHandle, type MaskTool } from "./MaskPainter";
import { CompareSlider, SideBySide } from "./CompareView";
import { ApprovalBadge } from "./ProjectCard";
import { getTask, type QuickTask } from "@/lib/studio/shared/tasks";
import Link from "next/link";

function deepMerge<T>(base: T, patch?: Record<string, unknown>): T {
  if (!patch) return base;
  const out = { ...(base as Record<string, unknown>) };
  for (const [k, v] of Object.entries(patch)) {
    const b = out[k];
    out[k] = v && typeof v === "object" && !Array.isArray(v) && b && typeof b === "object" && !Array.isArray(b) ? deepMerge(b, v as Record<string, unknown>) : v;
  }
  return out as T;
}

function TaskIcon({ path, size = 22 }: { path: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={path} />
    </svg>
  );
}

type View = "edit" | "result" | "compare" | "side";
type Issue = { path: string; message: string };

const PLACEHOLDERS: Partial<Record<EditingOperation, string>> = {
  add_object: "Add a realistic glass object on the right side. Keep the product, background and lighting unchanged.",
  remove_object: "Remove the object in the background.",
  replace_object: "Replace this object with a different decorative element.",
  replace_background: "Replace the background with a premium, minimal lifestyle setting in soft daylight.",
  adjust_lighting: "Make the lighting warmer but keep the product unchanged.",
  adjust_colors: "Make the background a softer off-white.",
  retouch_product: "Remove creases and lint on the fabric. Keep color and shape identical.",
  generate_image: "A pair of LEAFS boxers neatly folded on a light oak shelf, soft morning light, lots of negative space.",
  custom_edit: "Keep the entire image identical except for the requested change.",
  extend_image: "Extend the background naturally for a website hero.",
};

const MODE_ACTION: Record<ProductionMode, string> = {
  create_new: "Generate Creative",
  edit_existing: "Edit Creative",
  create_variations: "Generate Variations",
};

function defaultForm(mode: ProductionMode, typeId?: string, task?: QuickTask) {
  const t = typeId ? getCreativeType(typeId) : undefined;
  return {
    task: task?.id as string | undefined,
    project_name: "",
    production_mode: mode,
    creative_type: t?.id ?? "",
    editing_operation: (t?.defaultOperation ?? (mode === "create_new" ? "generate_image" : "custom_edit")) as EditingOperation,
    product_ids: [] as string[],
    instructions: "",
    additional_instructions: "",
    protected_elements: ["product", "product_logo", "product_colors"] as Brief["protected_elements"],
    intended_use: (t?.intendedUse ?? "website") as Brief["intended_use"],
    style: "leafs_default" as Brief["style"],
    realism: "match_original" as Brief["realism"],
    language: "nl" as Brief["language"],
    adjustments: { brightness: 0, contrast: 0, saturation: 0, warmth: 0 },
    text_overlay: { headline: "", subline: "", cta: "", position: "bottom_left", color: "auto", font: "manrope" } as Brief["text_overlay"],
    logo: { enabled: false, variant: "auto", position: "top_left", scale: 14 } as Brief["logo"],
    output: { dimension_preset: "original", reframe_method: "smart_crop", format: "png", quality: "production", variation_count: 1 } as Brief["output"],
    ad: {
      layout: typeId === "ads.recreate_reference_ad" ? "auto" : "text_top_product_bottom",
      background: "leafs_green", product_count: 3, arrangement: "", proof_line: "", formats: ["9_16", "4_5"], reuse_product: false,
      product_mode: "new", instructions: "", product_scale: 1, text_scale: 1, product_offset_x: 0, product_offset_y: 0,
      style: typeId === "ads.recreate_reference_ad" ? "creative" : "studio", scene: "", concept_angle: "",
    } as Brief["ad"],
  };
}
type Form = ReturnType<typeof defaultForm>;

export function Workspace({
  projectId,
  initialMode = "edit_existing",
  initialType,
  category,
  taskId,
}: {
  projectId?: string;
  initialMode?: ProductionMode;
  initialType?: string;
  category?: CategoryId;
  taskId?: string;
}) {
  const router = useRouter();
  const [task, setTask] = useState<QuickTask | undefined>(() => getTask(taskId));
  const [form, setForm] = useState<Form>(() => {
    const t = getTask(taskId);
    if (!t) return defaultForm(initialMode, initialType);
    const f = defaultForm(t.mode, t.creativeType, t);
    return deepMerge(f, { ...(t.defaults ?? {}), ...(t.intendedUse ? { intended_use: t.intendedUse } : {}) });
  });
  const [showMore, setShowMore] = useState(false);
  const simple = !!task;
  const adv = !simple || showMore;
  const [source, setSource] = useState<Asset>();
  const [refs, setRefs] = useState<Asset[]>([]);
  const [project, setProject] = useState<ProjectDetail>();
  const [status, setStatus] = useState<ProviderStatus>();
  const [view, setView] = useState<View>("edit");
  const [tool, setTool] = useState<MaskTool>("brush");
  const [brush, setBrush] = useState(6);
  const [hasMask, setHasMask] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [issues, setIssues] = useState<Issue[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [submitErr, setSubmitErr] = useState<string>();
  const [selVersionId, setSelVersionId] = useState<string>();
  const [selAssetId, setSelAssetId] = useState<string>();
  const [reviseFrom, setReviseFrom] = useState<"latest" | "original">("latest");
  const [exportFmt, setExportFmt] = useState<"" | "png" | "jpg" | "webp">("");
  const [note, setNote] = useState("");
  const [productRefCount, setProductRefCount] = useState<Record<string, number>>({});
  const [refAd, setRefAd] = useState<Asset>();
  const [feedback, setFeedback] = useState("");
  const [ideaMode, setIdeaMode] = useState<"manual" | "ai">("manual");
  const [idea, setIdea] = useState({ direction: "", style: "any" as "any" | "studio" | "lifestyle", count: 3 });
  const [concepts, setConcepts] = useState<(AdConcept & { selected: boolean })[]>([]);
  const [conceptBusy, setConceptBusy] = useState(false);
  const [conceptErr, setConceptErr] = useState<string>();
  const [writing, setWriting] = useState<string>();
  const [copyErr, setCopyErr] = useState<string>();
  type CopyF = "headline" | "proof_line" | "subline" | "cta";
  const writeCopy = async (fields: CopyF[]) => {
    setCopyErr(undefined);
    setWriting(fields.length > 1 ? "all" : fields[0]);
    try {
      const r = await fetch("/api/studio/copy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fields,
          current: { headline: form.text_overlay.headline, proof_line: form.ad.proof_line, subline: form.text_overlay.subline, cta: form.text_overlay.cta },
          product_ids: form.product_ids,
          product_count: form.ad.product_count,
          direction: form.ad.instructions,
          language: form.language === "en" ? "en" : "nl",
          style: form.ad.style,
          scene: form.ad.scene,
          reference_ad_asset_id: refAd?.id,
        }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      const c = j.copy as Record<CopyF, string>;
      setForm((f) => ({ ...f, text_overlay: { ...f.text_overlay, headline: c.headline, subline: c.subline, cta: c.cta }, ad: { ...f.ad, proof_line: c.proof_line } }));
    } catch (e) {
      setCopyErr((e as Error).message);
    } finally {
      setWriting(undefined);
    }
  };
  const [feedbackMode, setFeedbackMode] = useState<"auto" | "keep" | "new">("auto");
  const painter = useRef<MaskPainterHandle>(null);
  const isRevision = !!projectId;

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));
  const setNested = <K extends "adjustments" | "text_overlay" | "logo" | "output">(k: K, patch: Partial<Form[K]>) =>
    setForm((f) => ({ ...f, [k]: { ...f[k], ...patch } }));

  useEffect(() => {
    fetch("/api/studio/status").then((r) => r.json()).then(setStatus).catch(() => {});
    fetch("/api/studio/assets?kind=product_ref").then((r) => r.json()).then((list: Asset[]) => {
      const c: Record<string, number> = {};
      for (const a of list) for (const pid of a.productIds ?? []) c[pid] = (c[pid] ?? 0) + 1;
      setProductRefCount(c);
    }).catch(() => {});
  }, []);

  const load = useCallback(async () => {
    if (!projectId) return;
    const r = await fetch(`/api/studio/projects/${projectId}`);
    if (!r.ok) return;
    const p = (await r.json()) as ProjectDetail;
    setProject(p);
    setNote(p.approvalNote ?? "");
    return p;
  }, [projectId]);

  // Initial project load → prefill the revision form from the last brief.
  useEffect(() => {
    if (!projectId) return;
    load().then((p) => {
      if (!p) return;
      const last = p.jobs[p.jobs.length - 1]?.brief ?? p.brief;
      if (p.brief.task) setTask(getTask(p.brief.task));
      setForm((f) => ({
        ...f,
        ...last,
        project_name: p.name,
        instructions: "",
        additional_instructions: "",
        // A revision edits the chosen image, so a created image is revised in edit mode.
        production_mode: last.production_mode === "create_new" && last.editing_operation !== "ad_layout" ? "edit_existing" : last.production_mode,
        editing_operation: last.editing_operation === "generate_image" ? "custom_edit" : last.editing_operation,
        ad: { ...last.ad, reuse_product: false, instructions: "", product_mode: last.editing_operation === "ad_layout" ? "auto" : "new" },
        creative_type: last.editing_operation === "generate_image" || (last.production_mode === "create_new" && last.editing_operation !== "ad_layout") ? "photo.custom_photo_editing_request" : last.creative_type,
      } as Form));
      if (last.ad?.reference_ad_asset_id && p.assets[last.ad.reference_ad_asset_id]) setRefAd(p.assets[last.ad.reference_ad_asset_id]);
      const v = p.versions[p.versions.length - 1];
      if (v) {
        setSelVersionId(v.id);
        setSelAssetId(v.selectedAssetId ?? v.outputAssetIds[0]);
        setView("compare");
      }
    });
  }, [projectId, load]);

  const activeJob: Job | undefined = project?.jobs.filter((j) => j.status === "queued" || j.status === "running").slice(-1)[0];
  const lastJob: Job | undefined = project?.jobs[project.jobs.length - 1];
  const [liveJob, setLiveJob] = useState<Job>();

  // Poll the running job.
  useEffect(() => {
    if (!activeJob) return;
    let stop = false;
    const tick = async () => {
      const r = await fetch(`/api/studio/jobs/${activeJob.id}?project=${activeJob.projectId}`);
      if (!r.ok || stop) return;
      const j = (await r.json()) as Job;
      setLiveJob(j);
      if (j.status === "succeeded" || j.status === "failed") {
        const p = await load();
        if (j.status === "succeeded" && p) {
          const v = p.versions.find((x) => x.jobId === j.id);
          if (v) {
            setSelVersionId(v.id);
            setSelAssetId(v.selectedAssetId ?? v.outputAssetIds[0]);
            setView("compare");
            set("instructions", "");
            if (j.brief.editing_operation === "ad_layout") setForm((f) => ({ ...f, ad: { ...f.ad, ...j.brief.ad, instructions: "", reuse_product: false, product_mode: "auto" } }));
            setFeedback("");
            painter.current?.clear();
          }
        }
        return;
      }
      setTimeout(tick, 1200);
    };
    tick();
    return () => {
      stop = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeJob?.id]);

  const shownJob = liveJob && liveJob.id === (activeJob?.id ?? lastJob?.id) ? liveJob : activeJob ?? lastJob;
  const selVersion: Version | undefined = project?.versions.find((v) => v.id === selVersionId);
  const selJob = selVersion ? project?.jobs.find((j) => j.id === selVersion.jobId) : undefined;
  const asset = (id?: string) => (id && project ? project.assets[id] : undefined);

  // The image the next edit applies to (and the mask is painted on).
  const latestVersion = project?.versions[project.versions.length - 1];
  const editTarget: Asset | undefined = isRevision
    ? reviseFrom === "latest" && latestVersion
      ? asset(latestVersion.selectedAssetId ?? latestVersion.outputAssetIds[0])
      : asset(project?.brief.source_asset_ids[0])
    : source;
  const beforeAsset = selJob?.inputAssetId ? asset(selJob.inputAssetId) : undefined;
  const afterAsset = asset(selAssetId);
  const sameAspect = !!(beforeAsset && afterAsset && beforeAsset.width && afterAsset.width &&
    Math.abs(beforeAsset.width / beforeAsset.height! - afterAsset.width / afterAsset.height!) < 0.02);
  useEffect(() => {
    if (view === "compare" && beforeAsset && afterAsset && !sameAspect) setView("side");
  }, [view, sameAspect, beforeAsset, afterAsset]);

  const type = getCreativeType(form.creative_type);
  const op = getOperation(form.editing_operation);
  const isAd = form.editing_operation === "ad_layout";
  const opsForMode = OPERATIONS.filter((o) =>
    isAd ? o.id === "ad_layout" : form.production_mode === "create_new" && !isRevision ? !o.requiresSource : o.requiresSource,
  );
  const needsAiKey = useMemo(() => {
    if (op.engine === "ai") return true;
    if (op.engine === "deterministic") return form.editing_operation === "resize_reframe" && form.output.reframe_method === "extend_ai";
    // hybrid: sliders-only adjustments are exact
    if (form.editing_operation === "adjust_colors" || form.editing_operation === "adjust_lighting") return form.instructions.trim().length >= 3;
    return true;
  }, [op, form.editing_operation, form.output.reframe_method, form.instructions]);

  const onTypeChange = (id: string) => {
    const t = getCreativeType(id)!;
    setForm((f) => ({
      ...f,
      creative_type: id,
      editing_operation: t.defaultOperation ?? (f.production_mode === "create_new" ? "generate_image" : f.editing_operation === "generate_image" ? "custom_edit" : f.editing_operation),
      intended_use: t.intendedUse ?? f.intended_use,
      output: {
        ...f.output,
        dimension_preset:
          t.defaultOperation === "resize_reframe" && f.output.dimension_preset === "original"
            ? t.intendedUse === "email" ? "email_banner" : t.intendedUse === "website" ? "website_mobile" : "9_16"
            : f.output.dimension_preset,
      },
      ad: { ...f.ad, layout: id === "ads.recreate_reference_ad" ? "auto" : f.ad.layout === "auto" ? "text_top_product_bottom" : f.ad.layout },
      project_name: f.project_name || t.label,
    }));
  };

  const onModeChange = (m: ProductionMode) => {
    const t = getCreativeType(form.creative_type);
    setForm((f) => ({
      ...f,
      production_mode: m,
      creative_type: t && t.modes.includes(m) ? f.creative_type : "",
      editing_operation: m === "create_new" ? "generate_image" : f.editing_operation === "generate_image" ? "custom_edit" : f.editing_operation,
      output: { ...f.output, variation_count: m === "create_variations" ? Math.max(3, f.output.variation_count) : f.output.variation_count },
    }));
    if (m === "create_new") setSource(undefined);
  };

  const adWithRef = () => ({ ...form.ad, reference_ad_asset_id: refAd?.id });
  const buildBrief = async () => {
    let mask_asset_id: string | undefined;
    if (hasMask && op.mask !== "none") {
      const blob = await painter.current?.exportMask();
      if (blob) mask_asset_id = (await uploadFile(blob, "mask", projectId ? { projectId } : {}, "mask.png")).id;
    }
    return {
      ...form,
      project_name: form.project_name || type?.label || "Untitled creative",
      source_asset_ids: isRevision ? (editTarget ? [editTarget.id] : []) : source ? [source.id] : [],
      reference_asset_ids: refs.map((r) => r.id),
      mask_asset_id,
      ad: adWithRef(),
    };
  };

  const submit = async () => {
    setSubmitErr(undefined);
    setIssues([]);
    // Validate first without uploading the mask, so errors show instantly.
    const pre = BriefSchema.safeParse({
      ...form,
      project_name: form.project_name || type?.label || "Untitled creative",
      source_asset_ids: isRevision ? (editTarget ? [editTarget.id] : []) : source ? [source.id] : [],
      reference_asset_ids: refs.map((r) => r.id),
      mask_asset_id: hasMask && op.mask !== "none" ? "pending" : undefined,
      ad: adWithRef(),
    });
    if (!pre.success) {
      const list = pre.error.issues.map((i) => ({ path: i.path.join("."), message: i.message }));
      setIssues(list);
      if (simple && list.some((i) => ["output", "reference_asset_ids", "project_name", "intended_use"].some((p) => i.path.startsWith(p)))) setShowMore(true);
      return;
    }
    setSubmitting(true);
    try {
      const brief = await buildBrief();
      if (!isRevision) {
        const r = await fetch("/api/studio/projects", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ brief }) });
        const j = await r.json();
        if (!r.ok) {
          setIssues(j.issues ?? []);
          throw new Error(j.error);
        }
        router.push(`/studio/projects/${j.project.id}`);
      } else {
        const { source_asset_ids: _s, project_name: _n, ...overrides } = brief;
        void _s; void _n;
        const r = await fetch(`/api/studio/projects/${projectId}/revise`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ brief: overrides, from: reviseFrom }),
        });
        const j = await r.json();
        if (!r.ok) {
          setIssues(j.issues ?? []);
          throw new Error(j.error);
        }
        setLiveJob(j.job);
        await load();
      }
    } catch (e) {
      setSubmitErr((e as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const patchProject = async (body: object) => {
    await fetch(`/api/studio/projects/${projectId}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    await load();
  };

  const applyFeedback = async () => {
    if (!projectId || feedback.trim().length < 3) return;
    setSubmitErr(undefined);
    setSubmitting(true);
    try {
      const body = isAd
        ? { brief: { ...form, ad: { ...form.ad, reference_ad_asset_id: refAd?.id, instructions: feedback.trim(), product_mode: feedbackMode, reuse_product: false } }, from: "latest" }
        : {
            brief: {
              editing_operation: "custom_edit",
              creative_type: "photo.custom_photo_editing_request",
              production_mode: "edit_existing",
              instructions: feedback.trim(),
              mask_asset_id: undefined,
              protected_elements: form.protected_elements,
              output: { ...form.output, dimension_preset: "original", variation_count: 1 },
            },
            from: "latest",
          };
      const r = await fetch(`/api/studio/projects/${projectId}/revise`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.issues?.map((i: Issue) => i.message).join(" ") || j.error);
      setLiveJob(j.job);
      await load();
    } catch (e) {
      setSubmitErr((e as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const suggestIdeas = async () => {
    setConceptErr(undefined);
    setConceptBusy(true);
    try {
      const r = await fetch("/api/studio/concepts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          direction: idea.direction,
          product_ids: form.product_ids,
          reference_ad_asset_id: refAd?.id,
          count: idea.count,
          style: idea.style,
          language: form.language === "en" ? "en" : "nl",
          fixed: { headline: form.text_overlay.headline, proof_line: form.ad.proof_line, subline: form.text_overlay.subline, cta: form.text_overlay.cta },
        }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      setConcepts((j.concepts as AdConcept[]).map((c, i) => ({ ...c, selected: i === 0 })));
    } catch (e) {
      setConceptErr((e as Error).message);
    } finally {
      setConceptBusy(false);
    }
  };

  const createFromConcepts = async () => {
    const chosen = concepts.filter((c) => c.selected);
    if (!chosen.length) return;
    setSubmitErr(undefined);
    setSubmitting(true);
    try {
      const ids: string[] = [];
      for (const c of chosen) {
        const brief = {
          ...form,
          project_name: `${c.angle || "Ad concept"}`.slice(0, 110),
          production_mode: "create_new",
          source_asset_ids: [],
          reference_asset_ids: [],
          text_overlay: { ...form.text_overlay, headline: c.headline, subline: c.subline, cta: c.cta },
          ad: {
            ...form.ad,
            reference_ad_asset_id: refAd?.id,
            layout: c.layout,
            background: c.background,
            style: c.style,
            scene: c.scene,
            arrangement: c.arrangement,
            product_count: c.product_count,
            proof_line: c.proof_line,
            concept_angle: c.angle,
            instructions: "",
          },
        };
        const r = await fetch("/api/studio/projects", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ brief }) });
        const j = await r.json();
        if (!r.ok) throw new Error(j.issues?.map((i: Issue) => i.message).join(" ") || j.error);
        ids.push(j.project.id);
      }
      router.push(`/studio/projects/${ids[0]}`);
    } catch (e) {
      setSubmitErr((e as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const issueFor = (p: string) => issues.filter((i) => i.path.startsWith(p)).map((i) => i.message);
  const Err = ({ p }: { p: string }) => <>{issueFor(p).map((m) => <div key={m} className="field-error">{m}</div>)}</>;
  const url = (a?: Asset, w?: number) => (a ? `/api/studio/assets/${a.id}${w ? `?w=${w}` : ""}` : "");
  const running = !!activeJob || submitting;
  const showMaskTools = view === "edit" && !!editTarget && op.mask !== "none";
  const actionLabel = isRevision ? "Apply Revision" : MODE_ACTION[form.production_mode];
  const usedRules = shownJob?.plan ? BRAND_RULES.filter((r) => shownJob.plan!.brandRuleIds.includes(r.id)) : [];

  // ------------------------------------------------------------------- render
  return (
    <div className="ws">
      {/* LEFT — inputs */}
      <section className="ws-left stack-lg">
        <div className="stack" style={{ gap: 4 }}>
          {isRevision ? (
            <>
              <div className="row between">
                <h2 style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{project?.name ?? "…"}</h2>
                {project && <ApprovalBadge a={project.approval} />}
              </div>
              <p className="muted small">Request a targeted change. Previous versions are kept.</p>
            </>
          ) : simple && task ? (
            <>
              <div className="row between">
                <div className="row" style={{ gap: 8, color: "var(--green)" }}>
                  <TaskIcon path={task.icon} />
                  <h2 style={{ color: "var(--black)" }}>{task.title}</h2>
                </div>
                <Link href={`/studio/create?type=${form.creative_type}`} className="small muted">All options →</Link>
              </div>
              <p className="muted small">{task.description}</p>
            </>
          ) : (
            <>
              <h2>New creative</h2>
              <p className="muted small">Fill in the fields — no prompt writing needed.</p>
            </>
          )}
        </div>

        {simple && !isRevision ? null : isRevision && isAd ? null : isRevision ? (
          <div className="field">
            <span className="label">Revise from</span>
            <div className="seg">
              <button className={reviseFrom === "latest" ? "on" : ""} onClick={() => setReviseFrom("latest")} disabled={!latestVersion}>Latest version</button>
              <button className={reviseFrom === "original" ? "on" : ""} onClick={() => setReviseFrom("original")} disabled={!project?.brief.source_asset_ids.length}>Original upload</button>
            </div>
          </div>
        ) : (
          <div className="field">
            <span className="label">Production mode</span>
            <div className="seg">
              {(["create_new", "edit_existing", "create_variations"] as ProductionMode[]).map((m) => (
                <button key={m} className={form.production_mode === m ? "on" : ""} onClick={() => onModeChange(m)}>
                  {m === "create_new" ? "Create New" : m === "edit_existing" ? "Edit Existing" : "Variations"}
                </button>
              ))}
            </div>
          </div>
        )}

        {simple ? (
          <>
            <Err p="creative_type" />
            <Err p="production_mode" />
          </>
        ) : (
        <div className="field">
          <span className="label">What do you want to do?</span>
          <TypePicker value={form.creative_type} mode={isRevision && form.production_mode === "create_new" && !isAd ? "edit_existing" : form.production_mode} onChange={onTypeChange} category={category} />
          <Err p="creative_type" />
          <Err p="production_mode" />
        </div>
        )}

        {simple && !isRevision && task?.id === "product" && (
          <div className="field">
            <span className="label">What do you want?</span>
            <div className="seg">
              <button className={form.production_mode === "create_new" ? "on" : ""} onClick={() => {
                setSource(undefined);
                setForm((f) => ({ ...f, production_mode: "create_new", editing_operation: "generate_image", creative_type: "generation.generate_lifestyle_product_image", product_ids: f.product_ids.length ? f.product_ids : ["boxer_black"] }));
              }}>Make a new image</button>
              <button className={form.production_mode === "edit_existing" ? "on" : ""} onClick={() => {
                setForm((f) => ({ ...f, production_mode: "edit_existing", editing_operation: "custom_edit", creative_type: "photo.custom_photo_editing_request", product_ids: [] }));
              }}>Edit my image</button>
            </div>
            <p className="muted small">
              {form.production_mode === "edit_existing"
                ? "Your image stays the same — only what you describe changes. Text in the image is kept."
                : "Makes a brand-new image. An uploaded image is only used as inspiration."}
            </p>
          </div>
        )}

        {type && (
          <>
            {simple ? (
              <div className="field">
                {task?.actions && (
                  <>
                    <span className="label">What do you want to do?</span>
                    <div className="seg">
                      {task.actions.map((a) => (
                        <button key={a.op} className={form.editing_operation === a.op ? "on" : ""}
                          onClick={() => setForm((f) => ({ ...f, editing_operation: a.op, creative_type: a.type }))}>{a.label}</button>
                      ))}
                    </div>
                  </>
                )}
                {op.engine === "deterministic" && <span className="badge badge-green" style={{ alignSelf: "flex-start" }}>Exact — no AI</span>}
                {needsAiKey && status && !status.fal && (
                  <div className="alert alert-warn small">Needs the fal.ai key (AI Studio → Connections). Until then it stops at the AI step.</div>
                )}
              </div>
            ) : (
            <div className="field">
              <span className="label">Editing operation</span>
              <select className="select" value={form.editing_operation} onChange={(e) => set("editing_operation", e.target.value as EditingOperation)}>
                {opsForMode.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
              </select>
              <div className="row wrap" style={{ gap: 6, marginTop: 2 }}>
                <span className={`badge ${op.engine === "deterministic" ? "badge-green" : op.engine === "hybrid" ? "badge-dark" : ""}`}>
                  {op.engine === "deterministic" ? "Exact — no AI" : op.engine === "hybrid" ? "AI + exact preservation" : "AI model"}
                </span>
                {op.mask === "required" && <span className="badge badge-warn">Paint edit area</span>}
              </div>
              <p className="muted small">{op.preservation}</p>
              {needsAiKey && status && !status.fal && (
                <div className="alert alert-warn small">This operation needs the fal.ai key (AI Studio → Connections). Until then it will stop at the AI step and generate nothing.</div>
              )}
            </div>
            )}

            {!isRevision && op.requiresSource && (
              <div className="field">
                <span className="label">Original image <span className="muted">required</span></span>
                {source ? (
                  <div className="row">
                    <div className="thumb sel"><img src={url(source, 160)} alt="" /></div>
                    <div className="stack" style={{ gap: 2, minWidth: 0 }}>
                      <span className="small" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{source.filename}</span>
                      <span className="muted small">{source.width} × {source.height}px</span>
                      <button className="btn btn-sm" onClick={() => setSource(undefined)}>Replace</button>
                    </div>
                  </div>
                ) : (
                  <Uploader onUploaded={(a) => { setSource(a); setView("edit"); setForm((f) => ({ ...f, project_name: f.project_name || a.filename.replace(/\.[^.]+$/, "") })); }} />
                )}
                <Err p="source_asset_ids" />
              </div>
            )}

            {(!simple || op.engine !== "deterministic") && !isAd && (
            <div className="field">
              <span className="label">{isAd ? "Product in ad" : "Product"} <span className="muted">{isAd ? "" : "optional"}</span></span>
              {isAd && (
                <div className="seg" style={{ marginBottom: 4 }}>
                  {[0, 1, 2, 3].map((n) => (
                    <button key={n} className={form.ad.product_count === n ? "on" : ""} onClick={() => setForm((f) => ({ ...f, ad: { ...f.ad, product_count: n }, product_ids: n === 0 ? [] : f.product_ids.length ? f.product_ids : ["boxer_black"] }))}>
                      {n === 0 ? "None" : n}
                    </button>
                  ))}
                </div>
              )}
              {!(isAd && form.ad.product_count === 0) && PRODUCTS.map((p) => (
                <label key={p.id} className="check">
                  <input type="checkbox" checked={form.product_ids.includes(p.id)} onChange={(e) => set("product_ids", e.target.checked ? [...form.product_ids, p.id] : form.product_ids.filter((x) => x !== p.id))} />
                  <span>{p.label}</span>
                  <span className="muted small" style={{ marginLeft: "auto" }}>{productRefCount[p.id] ? `${Math.min(5, productRefCount[p.id])} photo${productRefCount[p.id] > 1 ? "s" : ""} sent as reference` : "no photos — add on Products"}</span>
                </label>
              ))}
              <Err p="product_ids" />
            </div>
            )}

            {isAd && (
              <AdFields form={form} setForm={setForm} refAd={refAd} setRefAd={setRefAd} isRevision={isRevision} err={<><Err p="ad" /><Err p="text_overlay" /></>}
                productPicker={<ProductPicker form={form} setForm={setForm} counts={productRefCount} err={<Err p="product_ids" />} />}
                ideaMode={isRevision ? "manual" : ideaMode} setIdeaMode={setIdeaMode} idea={idea} setIdea={setIdea}
                onSuggest={suggestIdeas} suggesting={conceptBusy} conceptErr={conceptErr} claudeOn={!!status?.claude}
                onWrite={writeCopy} writing={writing} copyErr={copyErr} />
            )}

            {!isAd && form.editing_operation !== "add_text" && form.editing_operation !== "add_logo" && form.editing_operation !== "optimize_export" && form.editing_operation !== "resize_reframe" && (
              <div className="field">
                <span className="label">{form.production_mode === "create_new" && !isRevision ? "What should be created?" : "What should be changed?"}</span>
                <textarea
                  className={`textarea ${form.production_mode !== "create_new" ? "prominent" : ""}`}
                  placeholder={PLACEHOLDERS[form.editing_operation] ?? "Describe the desired change…"}
                  value={form.instructions}
                  onChange={(e) => set("instructions", e.target.value)}
                />
                <Err p="instructions" />
              </div>
            )}

            {(form.editing_operation === "adjust_colors" || form.editing_operation === "adjust_lighting") && (
              <div className="field">
                <span className="label">Exact adjustments <span className="muted">no AI</span></span>
                {(["brightness", "contrast", "saturation", "warmth"] as const).map((k) => (
                  <div key={k} className="stack" style={{ gap: 2 }}>
                    <div className="row between small"><span style={{ textTransform: "capitalize" }}>{k}</span><span className="muted">{form.adjustments[k]}</span></div>
                    <input type="range" min={-100} max={100} value={form.adjustments[k]} onChange={(e) => setNested("adjustments", { [k]: Number(e.target.value) })} />
                  </div>
                ))}
                <p className="muted small">Optional: paint an area to adjust only that part.</p>
                <Err p="adjustments" />
              </div>
            )}

            {(form.editing_operation === "add_text") && <TextFields form={form} setNested={setNested} err={<Err p="text_overlay" />} />}
            {(form.editing_operation === "add_text") && <LogoFields form={form} setNested={setNested} status={status} />}
            {(form.editing_operation === "add_logo") && <LogoFields form={form} setNested={setNested} status={status} forceOn />}

            {simple && task?.channels && (
              <div className="field">
                <span className="label">Where is it for?</span>
                <div className="row wrap" style={{ gap: 6 }}>
                  {task.channels.map((c) => (
                    <button key={c.id} type="button" className={`btn btn-sm ${form.output.dimension_preset === c.preset ? "btn-dark" : ""}`}
                      onClick={() => setForm((f) => ({ ...f, intended_use: c.use, output: { ...f.output, dimension_preset: c.preset as Form["output"]["dimension_preset"], format: c.format } }))}>
                      {c.label}
                    </button>
                  ))}
                </div>
                <Err p="output" />
              </div>
            )}
            {(!simple || !task?.channels || showMore) && (form.editing_operation === "resize_reframe" || form.editing_operation === "extend_image") && (
              <OutputDims form={form} setNested={setNested} showMethod={form.editing_operation === "resize_reframe"} err={<Err p="output" />} />
            )}

            {op.mask !== "none" && (
              <div className="field">
                <span className="label">Edit area <span className="muted">{op.mask}</span></span>
                <p className="small" style={{ color: hasMask ? "var(--green)" : undefined }}>
                  {hasMask ? "✓ Area painted. Only this area will change." : editTarget ? "Paint the area on the image in the center (brush or rectangle)." : "Upload an image first."}
                </p>
                <Err p="mask_asset_id" />
              </div>
            )}

            {simple && (
              <button type="button" className="btn btn-sm" style={{ alignSelf: "flex-start" }} onClick={() => setShowMore((v) => !v)}>
                {showMore ? "Fewer options ▴" : isAd ? "Logo, project name & export ▾" : "More options ▾"}
              </button>
            )}

            {adv && op.engine !== "deterministic" && !isAd && (
              <div className="field">
                <span className="label">
                  {form.editing_operation === "generate_image" ? "Product reference photos" : "Reference images"}
                  <span className="muted">{form.editing_operation === "combine_images" ? "required" : "optional"}</span>
                </span>
                {refs.length > 0 && (
                  <div className="thumbs">
                    {refs.map((r) => (
                      <div key={r.id} className="thumb">
                        <img src={url(r, 160)} alt="" />
                        <button className="x" onClick={() => setRefs(refs.filter((x) => x.id !== r.id))}>×</button>
                      </div>
                    ))}
                  </div>
                )}
                <Uploader multiple onUploaded={(a) => setRefs((rs) => [...rs, a])} label="Add reference" hint={form.editing_operation === "generate_image" ? "Real product photos keep the product accurate" : "Style or object references"} />
                <Err p="reference_asset_ids" />
              </div>
            )}

            {adv && op.requiresSource && !["resize_reframe", "optimize_export", "add_text", "add_logo"].includes(form.editing_operation) && (
              <div className="field">
                <span className="label">What must stay unchanged?</span>
                <div className="checks-2">
                  {PROTECTED_ELEMENTS.map((p) => (
                    <label key={p.id} className="check">
                      <input type="checkbox" checked={form.protected_elements.includes(p.id)} onChange={(e) => set("protected_elements", e.target.checked ? [...form.protected_elements, p.id] : form.protected_elements.filter((x) => x !== p.id))} />
                      <span>{p.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}


            {adv && !isAd && form.editing_operation !== "resize_reframe" && form.editing_operation !== "extend_image" && (
              <details className="section" open={form.production_mode !== "edit_existing" || form.editing_operation === "generate_image"}>
                <summary>Output</summary>
                <div className="stack">
                  <OutputDims form={form} setNested={setNested} showMethod={form.output.dimension_preset !== "original"} err={<Err p="output" />} />
                </div>
              </details>
            )}

            {adv && (
            <details className="section" open>
              <summary>Format & use</summary>
              <div className="stack">
                <div className="field">
                  <span className="label">Intended use</span>
                  <select className="select" value={form.intended_use} onChange={(e) => set("intended_use", e.target.value as Form["intended_use"])}>
                    {INTENDED_USES.map((u) => <option key={u.id} value={u.id}>{u.label}</option>)}
                  </select>
                </div>
                <div className="row">
                  <div className="field" style={{ flex: 1 }}>
                    <span className="label">File format</span>
                    <select className="select" value={form.output.format} onChange={(e) => setNested("output", { format: e.target.value as Form["output"]["format"] })}>
                      {OUTPUT_FORMATS.map((f) => <option key={f} value={f}>{f.toUpperCase()}</option>)}
                    </select>
                  </div>
                  <div className="field" style={{ flex: 1 }}>
                    <span className="label">Quality</span>
                    <select className="select" value={form.output.quality} onChange={(e) => setNested("output", { quality: e.target.value as Form["output"]["quality"] })}>
                      {QUALITY_LEVELS.map((q) => <option key={q.id} value={q.id}>{q.label}</option>)}
                    </select>
                  </div>
                </div>
                {op.engine !== "deterministic" && (
                  <div className="field">
                    <span className="label">{isAd ? "Product image variations" : "Number of variations"}</span>
                    <input className="input" type="number" min={1} max={8} value={form.output.variation_count} onChange={(e) => setNested("output", { variation_count: Math.max(1, Math.min(8, Number(e.target.value) || 1)) })} />
                  </div>
                )}
              </div>
            </details>
            )}

            {adv && op.engine !== "deterministic" && !isAd && (
              <details className="section">
                <summary>Style</summary>
                <div className="stack">
                  <div className="field">
                    <span className="label">Creative style</span>
                    <select className="select" value={form.style} onChange={(e) => set("style", e.target.value as Form["style"])}>
                      {STYLES.map((s) => <option key={s} value={s}>{STYLE_LABEL[s]}</option>)}
                    </select>
                  </div>
                  <div className="field">
                    <span className="label">Realism</span>
                    <select className="select" value={form.realism} onChange={(e) => set("realism", e.target.value as Form["realism"])}>
                      {REALISM_LEVELS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                    </select>
                  </div>
                  <div className="field">
                    <span className="label">Additional instructions <span className="muted">optional</span></span>
                    <textarea className="textarea" style={{ minHeight: 60 }} value={form.additional_instructions} onChange={(e) => set("additional_instructions", e.target.value)} />
                  </div>
                </div>
              </details>
            )}

            {adv && !isAd && form.editing_operation !== "add_text" && form.editing_operation !== "add_logo" && (
              <details className="section">
                <summary>Text & logo overlay</summary>
                <div className="stack">
                  <TextFields form={form} setNested={setNested} />
                  <LogoFields form={form} setNested={setNested} status={status} />
                  <div className="field">
                    <span className="label">Copy language</span>
                    <select className="select" value={form.language} onChange={(e) => set("language", e.target.value as Form["language"])}>
                      <option value="nl">Dutch</option>
                      <option value="en">English</option>
                      <option value="custom">Custom</option>
                    </select>
                  </div>
                </div>
              </details>
            )}

            <div className="section stack">
              {!isRevision && adv && (
                <div className="field">
                  <span className="label">Project name</span>
                  <input className="input" value={form.project_name} placeholder={type.label} onChange={(e) => set("project_name", e.target.value)} />
                </div>
              )}
              <div className="row between small" style={{ display: simple && !showMore ? "none" : undefined }}>
                <span className="muted">Brand compliance</span>
                <span className="badge badge-green">LEAFS Brandbook — Enforced</span>
              </div>
              {issues.filter((i) => !["creative_type", "production_mode", "instructions", "source_asset_ids", "mask_asset_id", "adjustments", "text_overlay", "output", "reference_asset_ids", "product_ids", "ad"].some((p) => i.path.startsWith(p))).map((i) => (
                <div key={i.path + i.message} className="field-error">{i.message}</div>
              ))}
              {issues.length > 0 && <div className="alert alert-fail small">Fix {issues.length} field{issues.length > 1 ? "s" : ""} above.</div>}
              {submitErr && issues.length === 0 && <div className="alert alert-fail small">{submitErr}</div>}
              {!(isAd && ideaMode === "ai" && !isRevision) && <button className="btn btn-primary btn-lg btn-block" disabled={running} onClick={submit}>
                {submitting ? "Starting…" : activeJob ? "Working…" : simple && task && !isRevision ? task.title : actionLabel}
              </button>}
            </div>
          </>
        )}
      </section>

      {/* CENTER — preview */}
      <section className="ws-center">
        <div className="ws-toolbar">
          <div className="seg" style={{ width: 380 }}>
            <button className={view === "edit" ? "on" : ""} onClick={() => setView("edit")}>Edit area</button>
            <button className={view === "result" ? "on" : ""} onClick={() => setView("result")} disabled={!afterAsset}>Result</button>
            <button className={view === "compare" ? "on" : ""} onClick={() => setView("compare")} disabled={!afterAsset || !beforeAsset || !sameAspect} title={!sameAspect ? "Different aspect ratio — use side by side" : undefined}>Before / After</button>
            <button className={view === "side" ? "on" : ""} onClick={() => setView("side")} disabled={!afterAsset || !beforeAsset}>Side by side</button>
          </div>
          {showMaskTools ? (
            <div className="row" style={{ gap: 6 }}>
              <button className={`icon-btn ${tool === "brush" ? "active" : ""}`} title="Brush mask" onClick={() => setTool("brush")}>✎</button>
              <button className={`icon-btn ${tool === "rect" ? "active" : ""}`} title="Draw selection" onClick={() => setTool("rect")}>▭</button>
              <button className={`icon-btn ${tool === "erase" ? "active" : ""}`} title="Erase mask" onClick={() => setTool("erase")}>⌫</button>
              <input type="range" min={1} max={25} value={brush} onChange={(e) => setBrush(Number(e.target.value))} style={{ width: 90 }} title="Brush size" />
              <button className="icon-btn" title="Undo" onClick={() => painter.current?.undo()}>↶</button>
              <button className="icon-btn" title="Redo" onClick={() => painter.current?.redo()}>↷</button>
              <button className="btn btn-sm" onClick={() => painter.current?.clear()}>Clear</button>
            </div>
          ) : (
            <div className="row" style={{ gap: 6 }}>
              <button className="icon-btn" title="Zoom out" onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))}>−</button>
              <span className="small muted" style={{ width: 40, textAlign: "center" }}>{Math.round(zoom * 100)}%</span>
              <button className="icon-btn" title="Zoom in" onClick={() => setZoom((z) => Math.min(4, z + 0.25))}>+</button>
              {afterAsset && (
                <>
                  <select className="select" style={{ width: 92, padding: "6px 8px" }} value={exportFmt} onChange={(e) => setExportFmt(e.target.value as typeof exportFmt)}>
                    <option value="">{afterAsset.filename.split(".").pop()?.toUpperCase()}</option>
                    {OUTPUT_FORMATS.map((f) => <option key={f} value={f}>{f.toUpperCase()}</option>)}
                  </select>
                  <a className="btn btn-dark btn-sm" href={`/api/studio/assets/${afterAsset.id}?download=1${exportFmt ? `&format=${exportFmt}` : ""}`}>Download</a>
                  <SendToReview assetIds={[afterAsset.id]} defaultTitle={project?.name ?? "AI Studio creative"} />
                </>
              )}
            </div>
          )}
        </div>

        <div className="ws-stage">
          <div className="stage-zoom" style={{ transform: view === "edit" ? undefined : `scale(${zoom})` }}>
            {view === "edit" && editTarget && (
              <MaskPainter
                ref={painter}
                src={url(editTarget)}
                width={editTarget.width ?? 1024}
                height={editTarget.height ?? 1024}
                tool={tool}
                brush={brush}
                enabled={op.mask !== "none"}
                onChange={setHasMask}
              />
            )}
            {view === "edit" && !editTarget && !project && isAd && ideaMode === "ai" && concepts.length > 0 && (
              <ConceptBoard concepts={concepts} setConcepts={setConcepts} onCreate={createFromConcepts} busy={submitting} err={submitErr} />
            )}
            {view === "edit" && !editTarget && !(isAd && ideaMode === "ai" && concepts.length > 0 && !project) && (
              <div className="empty-stage">
                {form.production_mode === "create_new" && !isRevision ? (
                  <>
                    <h2 style={{ marginBottom: 8 }}>{isAd ? (ideaMode === "ai" ? (conceptBusy ? "Thinking of ideas…" : "Let AI suggest ideas") : form.ad.layout === "auto" ? "Recreate an ad" : "Build an ad") : "Create something new"}</h2>
                    <p>{isAd ? (ideaMode === "ai" ? "Give a direction (or leave it empty) and click Suggest ideas. Concepts appear here — edit them, pick the best, then create." : (form.ad.layout === "auto" ? "Upload the ad you want to recreate, choose the product and (optionally) your copy, then create. Every chosen format appears here." : "Choose the product, layout and copy, then create. Every chosen format appears here.")) : "Pick a creative type, describe it and add product reference photos. The result appears here."}</p>
                  </>
                ) : (
                  <>
                    <h2 style={{ marginBottom: 8 }}>Upload a photo to start</h2>
                    <p>Choose what you want to do on the left, upload the original image, then paint the area you want to change.</p>
                  </>
                )}
              </div>
            )}
            {view === "result" && afterAsset && (
              <div className="stage-inner">
                { }
                <img src={url(afterAsset)} alt="Result" />
              </div>
            )}
            {view === "compare" && afterAsset && beforeAsset && <CompareSlider before={url(beforeAsset)} after={url(afterAsset)} />}
            {view === "compare" && afterAsset && !beforeAsset && (
              <div className="stage-inner"><img src={url(afterAsset)} alt="Result" /></div>
            )}
            {view === "side" && afterAsset && beforeAsset && <SideBySide before={url(beforeAsset, 1200)} after={url(afterAsset, 1200)} />}
          </div>
        </div>

        {project && project.versions.length > 0 && (
          <div className="ws-strip">
            <div className="row" style={{ gap: 6 }}>
              <span className="small muted" style={{ fontWeight: 600 }}>VERSIONS</span>
              {project.versions.map((v) => (
                <button key={v.id} className={`btn btn-sm ${v.id === selVersionId ? "btn-dark" : ""}`} title={v.instructions || getOperation(project.jobs.find((j) => j.id === v.jobId)?.brief.editing_operation ?? "custom_edit").label}
                  onClick={() => { setSelVersionId(v.id); setSelAssetId(v.selectedAssetId ?? v.outputAssetIds[0]); if (view === "edit") setView("compare"); }}>
                  v{v.number}
                </button>
              ))}
            </div>
            {selVersion && selVersion.outputAssetIds.length > 1 && (
              <div className="row" style={{ gap: 6 }}>
                <span className="small muted" style={{ fontWeight: 600 }}>VARIATIONS</span>
                {selVersion.outputAssetIds.map((id, i) => (
                  <div key={id} className={`thumb ${id === selAssetId ? "sel" : ""}`} style={{ width: 48, height: 48 }} title={`Variation ${i + 1}`}
                    onClick={() => { setSelAssetId(id); patchProject({ select: { versionId: selVersion.id, assetId: id } }); }}>
                    <img src={url(asset(id), 120)} alt="" />
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* RIGHT — assistant */}
      <section className="ws-right stack-lg">
        <div className="stack">
          <h3>Production</h3>
          {!shownJob && <p className="muted small">The production plan, progress and quality checks appear here after you start.</p>}
          {shownJob && (
            <>
              <div className="row between small">
                <span>Version {shownJob.versionNumber}</span>
                <span className={`badge ${shownJob.status === "succeeded" ? "badge-green" : shownJob.status === "failed" ? "badge-fail" : "badge-warn"}`}>{shownJob.status}</span>
              </div>
              <div className="steps">
                {shownJob.steps.map((s, i) => (
                  <div key={i} className={`step ${s.status}`}>
                    <span className="step-ico">{s.status === "done" ? "✓" : s.status === "failed" ? "!" : ""}</span>
                    <div>
                      <div>{s.name} {s.engine === "ai" && <span className="badge" style={{ marginLeft: 4 }}>AI</span>}</div>
                      {s.detail && <div className="muted small" style={{ wordBreak: "break-word" }}>{s.detail}</div>}
                    </div>
                  </div>
                ))}
              </div>
              {shownJob.status === "failed" && <div className="alert alert-fail small">{shownJob.error}</div>}
            </>
          )}
        </div>

        {shownJob?.qa && shownJob.qa.length > 0 && (
          <div className="stack">
            <h3>Quality checks</h3>
            <div className="qa">
              {shownJob.qa.map((q) => (
                <QaRow key={q.id} q={q} />
              ))}
            </div>
          </div>
        )}

        {project && project.versions.length > 0 && (
          <div className="stack">
            <h3>Feedback</h3>
            <textarea className="textarea" style={{ minHeight: 80, background: "#fff" }}
              placeholder={isAd ? "e.g. Maak de boxers groter zodat ze de lege ruimte vullen, en de headline iets kleiner." : "e.g. Make the shadow softer and the background a bit lighter."}
              value={feedback} onChange={(e) => setFeedback(e.target.value)} />
            {isAd && (
              <select className="select" value={feedbackMode} onChange={(e) => setFeedbackMode(e.target.value as typeof feedbackMode)}>
                <option value="auto">Product image: decide from feedback</option>
                <option value="keep">Keep product image (no AI cost)</option>
                <option value="new">New product image</option>
              </select>
            )}
            <button className="btn btn-primary btn-block" disabled={running || feedback.trim().length < 3} onClick={applyFeedback}>
              {activeJob ? "Working…" : "Apply feedback → new version"}
            </button>
            {isAd && status && !status.claude && <p className="muted small">Without the Claude API only simple feedback is understood (bigger/smaller, left/right, up/down, background color). Everything else is sent to the product image.</p>}
            {submitErr && <div className="alert alert-fail small">{submitErr}</div>}
          </div>
        )}

        {shownJob?.plan && (
          <div className="stack">
            <h3>Plan</h3>
            <p className="small">{shownJob.plan.summary}</p>
            <span className="muted small">Planned by {shownJob.plan.plannedBy === "claude" ? "Claude" : shownJob.plan.limitations.some((l) => l.startsWith("Claude planning unavailable")) ? "rules (Claude planning failed — see Plan)" : "rules (Claude API not connected)"}</span>
            {shownJob.plan.limitations.length > 0 && (
              <ul className="small muted" style={{ margin: 0, paddingLeft: 16, lineHeight: 1.5 }}>
                {shownJob.plan.limitations.map((l) => <li key={l}>{l}</li>)}
              </ul>
            )}
            {shownJob.plan.prompt && (
              <details>
                <summary className="small" style={{ cursor: "pointer", fontWeight: 600 }}>Model instruction</summary>
                <p className="small muted" style={{ marginTop: 6 }}>{shownJob.plan.prompt}</p>
              </details>
            )}
          </div>
        )}

        {usedRules.length > 0 && (
          <details className="stack">
            <summary className="small" style={{ cursor: "pointer", fontWeight: 700, textTransform: "uppercase", letterSpacing: ".06em", color: "var(--grey-600)" }}>Brand rules applied ({usedRules.length})</summary>
            <ul className="small" style={{ margin: "8px 0 0", paddingLeft: 16, lineHeight: 1.5 }}>
              {usedRules.map((r) => <li key={r.id}>{r.rule}</li>)}
            </ul>
          </details>
        )}

        {project && project.versions.length > 0 && (
          <div className="stack">
            <h3>Approval</h3>
            <div className="row wrap" style={{ gap: 6 }}>
              <button className="btn btn-sm" onClick={() => patchProject({ approval: "in_review", approvalNote: note })}>Send to review</button>
              <button className="btn btn-sm btn-primary" onClick={() => patchProject({ approval: "approved", approvalNote: note })}>Approve</button>
              <button className="btn btn-sm" onClick={() => patchProject({ approval: "rejected", approvalNote: note })}>Reject</button>
            </div>
            <textarea className="textarea" style={{ minHeight: 56 }} placeholder="Note for Nick / Mitch…" value={note} onChange={(e) => setNote(e.target.value)} onBlur={() => note !== (project.approvalNote ?? "") && patchProject({ approvalNote: note })} />
            <p className="muted small">Nothing is published automatically. Approved files are downloaded and placed by you.</p>
          </div>
        )}

        {shownJob && (
          <details>
            <summary className="small" style={{ cursor: "pointer", fontWeight: 700, textTransform: "uppercase", letterSpacing: ".06em", color: "var(--grey-600)" }}>Production brief (JSON)</summary>
            <pre className="json" style={{ marginTop: 8 }}>{JSON.stringify(shownJob.brief, null, 2)}</pre>
          </details>
        )}
      </section>
    </div>
  );
}

function QaRow({ q }: { q: Job["qa"][number] }) {
  const cls = q.result === "pass" ? "badge-green" : q.result === "warn" ? "badge-warn" : q.result === "fail" ? "badge-fail" : "";
  return (
    <>
      <span className={`badge ${cls}`}>{q.result}</span>
      <div>
        <div style={{ fontWeight: 600 }}>{q.label} <span className="muted small" style={{ fontWeight: 400 }}>· {q.kind}</span></div>
        <div className="muted small">{q.detail}</div>
      </div>
    </>
  );
}

type SetNested = <K extends "adjustments" | "text_overlay" | "logo" | "output">(k: K, patch: Partial<Form[K]>) => void;

function FontSelect({ value, onChange }: { value: Form["text_overlay"]["font"]; onChange: (v: Form["text_overlay"]["font"]) => void }) {
  return (
    <div className="field">
      <span className="label">Font</span>
      <select className="select" value={value ?? "manrope"} onChange={(e) => onChange(e.target.value as Form["text_overlay"]["font"])}>
        <option value="manrope">Manrope (default for images)</option>
        <option value="mont">Mont (website font)</option>
      </select>
    </div>
  );
}

function TextFields({ form, setNested, err }: { form: Form; setNested: SetNested; err?: React.ReactNode }) {
  const t = form.text_overlay;
  return (
    <div className="stack">
      <div className="field">
        <span className="label">Headline</span>
        <input className="input" value={t.headline} maxLength={120} onChange={(e) => setNested("text_overlay", { headline: e.target.value })} placeholder="e.g. The Unseen Standard" />
      </div>
      <div className="field">
        <span className="label">Supporting text <span className="muted">optional</span></span>
        <input className="input" value={t.subline} maxLength={200} onChange={(e) => setNested("text_overlay", { subline: e.target.value })} />
      </div>
      <div className="row">
        <div className="field" style={{ flex: 1 }}>
          <span className="label">CTA</span>
          <input className="input" value={t.cta} maxLength={40} onChange={(e) => setNested("text_overlay", { cta: e.target.value })} placeholder="Shop nu" />
        </div>
        <div className="field" style={{ flex: 1 }}>
          <span className="label">Text color</span>
          <select className="select" value={t.color} onChange={(e) => setNested("text_overlay", { color: e.target.value as Form["text_overlay"]["color"] })}>
            <option value="auto">Auto (contrast)</option>
            <option value="midnight_black">Midnight Black</option>
            <option value="pure_white">Pure White</option>
            <option value="leafs_green">Leafs Green</option>
          </select>
        </div>
      </div>
      <FontSelect value={t.font} onChange={(v) => setNested("text_overlay", { font: v })} />
      <div className="field">
        <span className="label">Text position</span>
        <select className="select" value={t.position} onChange={(e) => setNested("text_overlay", { position: e.target.value as Form["text_overlay"]["position"] })}>
          {POSITIONS.map((p) => <option key={p} value={p}>{POSITION_LABEL[p]}</option>)}
        </select>
      </div>
      {err}
    </div>
  );
}

function LogoFields({ form, setNested, status, forceOn }: { form: Form; setNested: SetNested; status?: ProviderStatus; forceOn?: boolean }) {
  const l = form.logo;
  const hasLogo = status ? status.logo.on_light || status.logo.on_dark : true;
  return (
    <div className="stack">
      {!forceOn && (
        <label className="check">
          <input type="checkbox" checked={l.enabled} onChange={(e) => setNested("logo", { enabled: e.target.checked })} />
          <span>Add LEAFS logo</span>
        </label>
      )}
      {(l.enabled || forceOn) && (
        <>
          {!hasLogo && <div className="alert alert-warn small">No logo uploaded yet — add the official files on the Brand rules tab.</div>}
          <div className="row">
            <div className="field" style={{ flex: 1 }}>
              <span className="label">Logo version</span>
              <select className="select" value={l.variant} onChange={(e) => setNested("logo", { variant: e.target.value as Form["logo"]["variant"] })}>
                <option value="auto">Auto (highest contrast)</option>
                <option value="on_light">Black (on light)</option>
                <option value="on_dark">White (on dark)</option>
              </select>
            </div>
            <div className="field" style={{ flex: 1 }}>
              <span className="label">Position</span>
              <select className="select" value={l.position} onChange={(e) => setNested("logo", { position: e.target.value as Form["logo"]["position"] })}>
                {POSITIONS.map((p) => <option key={p} value={p}>{POSITION_LABEL[p]}</option>)}
              </select>
            </div>
          </div>
          <div className="field">
            <div className="label">Logo size <span className="muted">{l.scale}% of width</span></div>
            <input type="range" min={5} max={40} value={l.scale} onChange={(e) => setNested("logo", { scale: Number(e.target.value) })} />
          </div>
        </>
      )}
    </div>
  );
}

function OutputDims({ form, setNested, showMethod, err }: { form: Form; setNested: SetNested; showMethod: boolean; err?: React.ReactNode }) {
  const o = form.output;
  return (
    <div className="stack">
      <div className="field">
        <span className="label">Output dimensions</span>
        <select className="select" value={o.dimension_preset} onChange={(e) => setNested("output", { dimension_preset: e.target.value as Form["output"]["dimension_preset"] })}>
          {DIMENSION_PRESETS.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
        </select>
      </div>
      {o.dimension_preset === "custom" && (
        <div className="row">
          <input className="input" type="number" placeholder="Width px" value={o.width ?? ""} onChange={(e) => setNested("output", { width: Number(e.target.value) || undefined })} />
          <span className="muted">×</span>
          <input className="input" type="number" placeholder="Height px" value={o.height ?? ""} onChange={(e) => setNested("output", { height: Number(e.target.value) || undefined })} />
        </div>
      )}
      {showMethod && (
        <div className="field">
          <span className="label">How to fit</span>
          <select className="select" value={o.reframe_method} onChange={(e) => setNested("output", { reframe_method: e.target.value as Form["output"]["reframe_method"] })}>
            {REFRAME_METHODS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
          </select>
        </div>
      )}
      {err}
    </div>
  );
}

type Idea = { direction: string; style: "any" | "studio" | "lifestyle"; count: number };
/** Which products go in the ad, and how many. */
function ProductPicker({ form, setForm, counts, err, colorsOnly }: { form: Form; setForm: React.Dispatch<React.SetStateAction<Form>>; counts: Record<string, number>; err?: React.ReactNode; colorsOnly?: boolean }) {
  // Recreating an ad: the reference decides how many boxers; only the colour is chosen here.
  const n = colorsOnly ? Math.max(1, form.ad.product_count) : form.ad.product_count;
  useEffect(() => {
    if (colorsOnly && (form.ad.product_count === 0 || !form.product_ids.length)) {
      setForm((f) => ({ ...f, ad: { ...f.ad, product_count: Math.max(1, f.ad.product_count) }, product_ids: f.product_ids.length ? f.product_ids : ["boxer_black"] }));
    }
  }, [colorsOnly]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="stack" style={{ gap: 8 }}>
      {!colorsOnly && <div className="seg">
        {[0, 1, 2, 3].map((k) => (
          <button key={k} className={n === k ? "on" : ""} onClick={() => setForm((f) => ({ ...f, ad: { ...f.ad, product_count: k }, product_ids: k === 0 ? [] : f.product_ids.length ? f.product_ids : ["boxer_black"] }))}>
            {k === 0 ? "None" : k}
          </button>
        ))}
      </div>}
      {n > 0 && (
        <div className="chips">
          {PRODUCTS.map((p) => {
            const on = form.product_ids.includes(p.id);
            return (
              <button key={p.id} type="button" className={`chip ${on ? "on" : ""}`}
                onClick={() => setForm((f) => ({ ...f, product_ids: on ? f.product_ids.filter((x) => x !== p.id) : [...f.product_ids, p.id] }))}>
                <span className="swatch" style={{ background: p.id.includes("green") ? "#005c28" : "#1a1a1a" }} />
                {p.label.replace(/^LEAFS Boxer — /, "")}
              </button>
            );
          })}
        </div>
      )}
      {n > 0 && form.product_ids.some((id) => !counts[id]) && (
        <p className="muted small">No product photos for {PRODUCTS.filter((p) => form.product_ids.includes(p.id) && !counts[p.id]).map((p) => p.label.replace(/^LEAFS Boxer — /, "")).join(" and ")} yet — the AI then works from the description only. <a href="/assets?s=products" className="link">Add photos in Assets</a></p>
      )}
      {err}
    </div>
  );
}

/** A numbered block of the ad form, so it is clear what to fill in and in which order. */
function Step({ n, title, hint, children, aside }: { n: number; title: string; hint?: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <section className="step">
      <header className="step-head">
        <span className="step-num">{n}</span>
        <span className="stack" style={{ gap: 1, flex: 1 }}><strong>{title}</strong>{hint && <span className="muted small">{hint}</span>}</span>
        {aside}
      </header>
      {children}
    </section>
  );
}

type StartMode = "recreate" | "scratch" | "ai";

function AdFields({ form, setForm, refAd, setRefAd, isRevision, err, ideaMode, setIdeaMode, idea, setIdea, onSuggest, suggesting, conceptErr, claudeOn, onWrite, writing, copyErr, productPicker }: {
  form: Form; setForm: React.Dispatch<React.SetStateAction<Form>>; refAd?: Asset; setRefAd: (a?: Asset) => void; isRevision: boolean; err?: React.ReactNode;
  ideaMode: "manual" | "ai"; setIdeaMode: (m: "manual" | "ai") => void; idea: Idea; setIdea: (i: Idea) => void;
  onSuggest: () => void; suggesting: boolean; conceptErr?: string; claudeOn: boolean;
  onWrite: (f: ("headline" | "proof_line" | "subline" | "cta")[]) => void; writing?: string; copyErr?: string;
  productPicker: React.ReactNode;
}) {
  const ad = form.ad;
  const setAd = (patch: Partial<Form["ad"]>) => setForm((f) => ({ ...f, ad: { ...f.ad, ...patch } }));
  const setText = (patch: Partial<Form["text_overlay"]>) => setForm((f) => ({ ...f, text_overlay: { ...f.text_overlay, ...patch } }));
  const t = form.text_overlay;
  const ai = ideaMode === "ai";
  // A recreated ad stays "recreate" in revisions (older versions stored a concrete layout).
  const mode: StartMode = ai ? "ai" : ad.layout === "auto" || ad.style === "creative" ? "recreate" : "scratch";
  const setMode = (m: StartMode) => {
    setIdeaMode(m === "ai" ? "ai" : "manual");
    if (m === "recreate") setAd({ layout: "auto", style: "creative" });
    if (m === "scratch") setAd({ ...(ad.layout === "auto" ? { layout: "text_top_product_bottom" } : {}), ...(ad.style === "creative" ? { style: "studio" } : {}) });
  };
  // "Follow the reference" only exists when recreating an ad.
  useEffect(() => {
    if (mode !== "recreate" && ad.style === "creative") setAd({ style: "studio" });
  }, [mode, ad.style]); // eslint-disable-line react-hooks/exhaustive-deps
  let n = 0;
  const step = () => ++n;

  const reference = (
    refAd ? (
      <div className="ref-card">
        <img src={`/api/studio/assets/${refAd.id}?w=320`} alt="Reference ad" />
        <div className="stack" style={{ gap: 6 }}>
          <strong style={{ fontSize: 13 }}>Reference added</strong>
          <span className="muted small">We keep its format and structure and translate everything else to LEAFS: our copy and pain points, our colours, our boxers. Never their brand or claims.</span>
          <button className="btn btn-sm" style={{ alignSelf: "flex-start" }} onClick={() => setRefAd(undefined)}>Replace</button>
        </div>
      </div>
    ) : (
      <Uploader onUploaded={setRefAd} label="Drop the ad here or click to upload" hint="Screenshot or image of the ad · JPG, PNG, WebP, HEIC · max 50 MB" />
    )
  );

  const formats = (
    <div className="chips">
      {AD_FORMATS.map((f) => {
        const on = ad.formats.includes(f.id);
        return (
          <button key={f.id} type="button" className={`chip ${on ? "on" : ""}`} onClick={() => setAd({ formats: on ? ad.formats.filter((x) => x !== f.id) : [...ad.formats, f.id] })}>
            <span className="ratio" style={{ aspectRatio: `${f.width} / ${f.height}` }} />{f.label}
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="stack" style={{ gap: 14 }}>
      {!isRevision && (
        <Step n={step()} title="How do you want to start?">
          <div className="start-cards">
            {([
              ["recreate", "Recreate an ad", "Upload a competitor or inspiration ad — we rebuild it for LEAFS"],
              ["scratch", "Build from scratch", "Choose the layout, style and copy yourself"],
              ["ai", "AI suggests ideas", "Give a direction and pick from concepts"],
            ] as const).map(([id, title, hint]) => (
              <button key={id} type="button" className={`start-card ${mode === id ? "on" : ""}`} onClick={() => setMode(id)}>
                <strong>{title}</strong><span>{hint}</span>
              </button>
            ))}
          </div>
        </Step>
      )}

      {mode === "recreate" && (
        <Step n={step()} title="The ad to recreate" hint="From any brand or niche — we keep its format and translate the rest to LEAFS.">
          {reference}
        </Step>
      )}

      {mode === "recreate"
        ? <Step n={step()} title="Product in the ad" hint="Which colour(s). How many boxers follows the reference ad.">{isValidElement<{ colorsOnly?: boolean }>(productPicker) ? cloneElement(productPicker, { colorsOnly: true }) : productPicker}</Step>
        : <Step n={step()} title="Product in the ad" hint="How many boxers, and which colours.">{productPicker}</Step>}

      {ai ? (
        <>
          <Step n={step()} title="Direction" hint="Optional — leave empty and AI picks angles from the brand rules.">
            {!claudeOn && <div className="alert alert-warn small">AI ideas need the Claude API key.</div>}
            <textarea className="textarea prominent" value={idea.direction} onChange={(e) => setIdea({ ...idea, direction: e.target.value })}
              placeholder="e.g. Launch ad for the black boxer, for men who are annoyed by underwear riding up. Calm and premium." />
            <div className="row">
              <div className="field" style={{ flex: 2 }}>
                <span className="label">Style</span>
                <div className="seg">
                  {(["any", "studio", "lifestyle"] as const).map((st) => (
                    <button key={st} className={idea.style === st ? "on" : ""} onClick={() => setIdea({ ...idea, style: st })}>{st === "any" ? "Mix" : st === "studio" ? "Studio" : "Lifestyle"}</button>
                  ))}
                </div>
              </div>
              <div className="field" style={{ flex: 1 }}>
                <span className="label">Ideas</span>
                <select className="select" value={idea.count} onChange={(e) => setIdea({ ...idea, count: Number(e.target.value) })}>
                  {[2, 3, 4, 5].map((k) => <option key={k} value={k}>{k}</option>)}
                </select>
              </div>
            </div>
            <details className="section">
              <summary>Use a reference ad or my own copy</summary>
              <div className="stack">
                {reference}
                <input className="input" placeholder="Headline (leave empty = AI writes it)" value={t.headline} onChange={(e) => setText({ headline: e.target.value })} />
                <input className="input" placeholder="Small line (e.g. 30 dagen retour)" value={ad.proof_line} onChange={(e) => setAd({ proof_line: e.target.value })} />
                <input className="input" placeholder="CTA (e.g. Shop nu)" value={t.cta} onChange={(e) => setText({ cta: e.target.value })} />
                <FontSelect value={t.font} onChange={(v) => setText({ font: v })} />
              </div>
            </details>
          </Step>
          <Step n={step()} title="Formats">{formats}</Step>
          {conceptErr && <div className="alert alert-fail small">{conceptErr}</div>}
          <button className="btn btn-primary btn-lg btn-block" disabled={suggesting || !claudeOn} onClick={onSuggest}>
            {suggesting ? "Thinking…" : "Suggest ideas"}
          </button>
          <p className="muted small">Ideas only use the approved claims from the brand rules. Ideas cost almost nothing — you only pay for images of the ideas you create.</p>
        </>
      ) : (
        <>
          <Step n={step()} title="Look" hint={mode === "recreate" ? "By default the AI keeps the reference's format and makes it LEAFS — no choices needed." : undefined}>
            <div className="field">
              <span className="label">Style <span className="muted">{ad.style === "creative" ? "the reference's format in LEAFS colours, copy and boxers" : ad.style === "studio" ? "product on a brand colour" : "a photo scene"}</span></span>
              <div className="seg">
                {mode === "recreate" && (
                  <button className={ad.style === "creative" ? "on" : ""} onClick={() => setAd({ style: "creative" })} title="The AI builds the whole image in the style of the reference ad">✨ Like reference</button>
                )}
                <button className={ad.style === "studio" ? "on" : ""} onClick={() => setAd({ style: "studio" })} title="Product on a brand colour">Studio</button>
                <button className={ad.style === "lifestyle" ? "on" : ""} onClick={() => setAd({ style: "lifestyle" })} title="A photo scene with a person or setting">Lifestyle</button>
              </div>
            </div>
            {ad.style === "creative" && !isRevision && (
              <div className="field">
                <span className="label">Direction <span className="muted">optional</span></span>
                <textarea className="textarea" value={ad.scene} onChange={(e) => setAd({ scene: e.target.value })}
                  placeholder="Leave empty and the AI reads the style from the reference. Or steer it, e.g. 'boxers floating in a blue sky with glossy green jelly shapes'" />
              </div>
            )}
            {ad.style === "lifestyle" && (
              <div className="field">
                <span className="label">Scene</span>
                <textarea className="textarea" value={ad.scene} onChange={(e) => setAd({ scene: e.target.value })}
                  placeholder="e.g. A man walking through a sunny city park in the morning, white t-shirt, relaxed, calm sky at the top for text" />
              </div>
            )}
            {mode === "scratch" && (
              <div className="field">
                <span className="label">Layout</span>
                <div className="layout-grid">
                  {AD_LAYOUTS.filter((l) => l.id !== "auto").map((l) => (
                    <button key={l.id} type="button" className={`layout-opt ${ad.layout === l.id ? "on" : ""}`} onClick={() => setAd({ layout: l.id })} title={l.label}>
                      <LayoutGlyph id={l.id} />
                      <span>{l.label.replace(" · ", " / ")}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            {ad.style === "studio" && (
              <div className="field">
                <span className="label">Background</span>
                <div className="row" style={{ gap: 8, width: "100%" }}>
                  {([["leafs_green", "#005c28", "Leafs Green"], ["pure_white", "#ffffff", "White"], ["midnight_black", "#1a1a1a", "Black"]] as const).map(([id, hex, label]) => (
                    <button key={id} type="button" title={label} onClick={() => setAd({ background: id })}
                      style={{ flex: 1, height: 36, borderRadius: 8, background: hex, border: ad.background === id ? "2px solid var(--green)" : "1px solid var(--grey-200)", outline: ad.background === id ? "2px solid #fff" : "none", outlineOffset: -4, cursor: "pointer", color: id === "pure_white" ? "#1a1a1a" : "#fff", fontSize: 11, fontWeight: 600 }}>
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </Step>

          <Step n={step()} title="Copy" hint={ad.style === "creative" ? "All optional. Leave empty and the AI translates the reference text into LEAFS copy." : "All optional. Leave a field empty and AI writes it."}
            aside={<button type="button" className="btn btn-sm" disabled={!claudeOn || !!writing} onClick={() => onWrite(["headline", "proof_line", "subline", "cta"])} title={claudeOn ? "" : "Needs the Claude API key"}>
              {writing === "all" ? "Writing…" : "✨ Write all"}
            </button>}>
            {([
              ["headline", "Headline", t.headline, (v: string) => setText({ headline: v }), "e.g. Het ondergoed dat je vergeet", 120],
              ["proof_line", "Small line under headline", ad.proof_line, (v: string) => setAd({ proof_line: v }), "e.g. 30 dagen retour", 80],
              ["subline", "Supporting text", t.subline, (v: string) => setText({ subline: v }), "", 200],
              ["cta", "Button (CTA)", t.cta, (v: string) => setText({ cta: v }), "Shop nu", 40],
            ] as const).map(([key, label, value, onChange, ph, max]) => (
              <div key={key} className="field">
                <span className="label">
                  {label}
                  <button type="button" className="link-btn" disabled={!claudeOn || !!writing} onClick={() => onWrite([key])}>
                    {writing === key ? "Writing…" : "✨ Write"}
                  </button>
                </span>
                <input className="input" value={value} maxLength={max} placeholder={ad.ai_copy && !value ? "Leave empty — AI writes it" : ph} onChange={(e) => onChange(e.target.value)} />
              </div>
            ))}
            <label className="check">
              <input type="checkbox" checked={ad.ai_copy} disabled={!claudeOn} onChange={(e) => setAd({ ai_copy: e.target.checked })} />
              <span>AI fills empty fields when creating</span>
            </label>
            <FontSelect value={t.font} onChange={(v) => setText({ font: v })} />
            {copyErr && <div className="alert alert-fail small">{copyErr}</div>}
          </Step>

          <Step n={step()} title="Formats" hint="Every format you pick is made.">{formats}</Step>

          <details className="section">
            <summary>Layout, arrangement & fine-tune</summary>
            <div className="stack">
              {mode === "recreate" && (
                <div className="field">
                  <span className="label">Layout</span>
                  <select className="select" value={ad.layout} onChange={(e) => setAd({ layout: e.target.value as Form["ad"]["layout"] })}>
                    {AD_LAYOUTS.map((l) => <option key={l.id} value={l.id}>{l.id === "auto" ? "Follow the reference ad" : l.label}</option>)}
                  </select>
                </div>
              )}
              {!(isRevision && ad.reuse_product) && ad.style !== "lifestyle" && ad.product_count > 0 && (
                <div className="field">
                  <span className="label">Arrangement</span>
                  <input className="input" value={ad.arrangement} placeholder="e.g. stacked and fanned, cropped right" onChange={(e) => setAd({ arrangement: e.target.value })} />
                </div>
              )}
              <InstructionsToggle value={ad.instructions} onChange={(v) => setAd({ instructions: v })} />
              <span className="label" style={{ marginTop: 6 }}>Fine-tune</span>
              {([
                ["product_scale", "Product size", 0.5, 2, 0.05, (v: number) => `${Math.round(v * 100)}%`],
                ["text_scale", "Text size", 0.6, 1.5, 0.05, (v: number) => `${Math.round(v * 100)}%`],
                ["product_offset_x", "Product left ↔ right", -0.4, 0.4, 0.02, (v: number) => `${Math.round(v * 100)}`],
                ["product_offset_y", "Product up ↕ down", -0.4, 0.4, 0.02, (v: number) => `${Math.round(v * 100)}`],
              ] as const).map(([k, label, min, max, stepv, fmt]) => (
                <div key={k} className="stack" style={{ gap: 2 }}>
                  <div className="row between small"><span>{label}</span><span className="muted">{fmt(ad[k])}</span></div>
                  <input type="range" min={min} max={max} step={stepv} value={ad[k]} onChange={(e) => setAd({ [k]: Number(e.target.value) })} />
                </div>
              ))}
              <button type="button" className="btn btn-sm" style={{ alignSelf: "flex-start" }} onClick={() => setAd({ product_scale: 1, text_scale: 1, product_offset_x: 0, product_offset_y: 0 })}>Reset</button>
            </div>
          </details>
          <p className="muted small">Only offers and claims that are true for LEAFS are used.</p>
        </>
      )}
      {isRevision && (
        <div className="field">
          <span className="label">Product image</span>
          <select className="select" value={ad.product_mode} onChange={(e) => setAd({ product_mode: e.target.value as Form["ad"]["product_mode"] })}>
            <option value="auto">Decide from instructions</option>
            <option value="keep">Keep current product image (no AI cost)</option>
            <option value="new">New product image</option>
          </select>
        </div>
      )}
      {err}
    </div>
  );
}

/** Tiny picture of a layout: grey bars for text, a green block for the product. */
function LayoutGlyph({ id }: { id: string }) {
  const text = <><rect x="4" y="4" width="20" height="3" rx="1" fill="currentColor" opacity=".55" /><rect x="4" y="9" width="14" height="2" rx="1" fill="currentColor" opacity=".35" /></>;
  const prod = (x: number, y: number, w: number, h: number) => <rect x={x} y={y} width={w} height={h} rx="2" fill="#005c28" opacity=".85" />;
  return (
    <svg viewBox="0 0 28 34" width="28" height="34" aria-hidden="true">
      <rect x="0.5" y="0.5" width="27" height="33" rx="3" fill="none" stroke="currentColor" opacity=".25" />
      {id === "text_top_product_bottom" && <>{text}{prod(6, 16, 16, 14)}</>}
      {id === "text_top_product_center" && <>{text}{prod(8, 14, 12, 12)}</>}
      {id === "product_top_text_bottom" && <>{prod(6, 4, 16, 14)}<g transform="translate(0,18)">{text}</g></>}
      {id === "text_left_product_right" && <><rect x="3" y="12" width="10" height="3" rx="1" fill="currentColor" opacity=".55" /><rect x="3" y="17" width="8" height="2" rx="1" fill="currentColor" opacity=".35" />{prod(15, 9, 10, 16)}</>}
    </svg>
  );
}

function InstructionsToggle({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [on, setOn] = useState(!!value);
  return (
    <div className="field">
      <label className="check" style={{ justifyContent: "space-between" }}>
        <span style={{ fontWeight: 600, fontSize: 12 }}>Extra instructions</span>
        <input type="checkbox" checked={on} onChange={(e) => { setOn(e.target.checked); if (!e.target.checked) onChange(""); }} />
      </label>
      {on && (
        <textarea className="textarea" value={value} onChange={(e) => onChange(e.target.value)}
          placeholder="Explain exactly what you want, e.g. 'Boxers groot in beeld, schuin over elkaar zoals in het voorbeeld, deels buiten beeld rechts. Headline kleiner.'" />
      )}
    </div>
  );
}

type Concept = AdConcept & { selected: boolean };
function ConceptBoard({ concepts, setConcepts, onCreate, busy, err }: {
  concepts: Concept[]; setConcepts: React.Dispatch<React.SetStateAction<Concept[]>>; onCreate: () => void; busy: boolean; err?: string;
}) {
  const upd = (id: string, patch: Partial<Concept>) => setConcepts((cs) => cs.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  const n = concepts.filter((c) => c.selected).length;
  const bgHex = { leafs_green: "#005c28", pure_white: "#ffffff", midnight_black: "#1a1a1a" } as const;
  return (
    <div className="concepts">
      <div className="row between" style={{ marginBottom: 12 }}>
        <div>
          <h2>Ideas</h2>
          <p className="muted small">Edit anything, select the ones you like, then create. Each selected idea becomes its own creative.</p>
        </div>
        <button className="btn btn-primary" disabled={!n || busy} onClick={onCreate}>{busy ? "Creating…" : `Create selected (${n})`}</button>
      </div>
      {err && <div className="alert alert-fail small" style={{ marginBottom: 12 }}>{err}</div>}
      <div className="concept-grid">
        {concepts.map((c) => (
          <div key={c.id} className={`card concept ${c.selected ? "sel" : ""}`}>
            <div className="row between">
              <label className="check" style={{ padding: 0 }}>
                <input type="checkbox" checked={c.selected} onChange={(e) => upd(c.id, { selected: e.target.checked })} />
                <strong>{c.angle}</strong>
              </label>
              <span className={`badge ${c.style === "lifestyle" ? "badge-dark" : "badge-green"}`}>{c.style === "lifestyle" ? "Lifestyle" : "Studio"}</span>
            </div>
            <p className="muted small">{c.rationale}</p>
            <div className="concept-preview" style={{ background: c.style === "lifestyle" ? "linear-gradient(180deg,#3a3a38,#8c8780)" : bgHex[c.background], color: c.style === "studio" && c.background === "pure_white" ? "#1a1a1a" : "#fff" }}>
              <div style={{ fontWeight: 700, fontSize: 15, lineHeight: 1.2 }}>{c.headline}</div>
              {c.proof_line && <div style={{ fontSize: 9, letterSpacing: ".08em", fontWeight: 700, textTransform: "uppercase", marginTop: 4 }}>{c.proof_line}</div>}
              {c.subline && <div style={{ fontSize: 11, marginTop: 4, opacity: 0.9 }}>{c.subline}</div>}
              {c.cta && <span style={{ display: "inline-block", marginTop: 8, padding: "3px 10px", borderRadius: 999, fontSize: 10, fontWeight: 700, background: c.style === "studio" && c.background === "leafs_green" ? "#fff" : "#005c28", color: c.style === "studio" && c.background === "leafs_green" ? "#005c28" : "#fff" }}>{c.cta}</span>}
            </div>
            <input className="input" value={c.headline} onChange={(e) => upd(c.id, { headline: e.target.value })} placeholder="Headline" />
            <div className="row">
              <input className="input" value={c.proof_line} onChange={(e) => upd(c.id, { proof_line: e.target.value })} placeholder="Small line" />
              <input className="input" value={c.cta} onChange={(e) => upd(c.id, { cta: e.target.value })} placeholder="CTA" style={{ maxWidth: 120 }} />
            </div>
            <input className="input" value={c.subline} onChange={(e) => upd(c.id, { subline: e.target.value })} placeholder="Supporting text" />
            <textarea className="textarea" style={{ minHeight: 64 }} value={c.style === "lifestyle" ? c.scene : c.arrangement}
              onChange={(e) => upd(c.id, c.style === "lifestyle" ? { scene: e.target.value } : { arrangement: e.target.value })}
              placeholder={c.style === "lifestyle" ? "Scene" : "Product arrangement"} />
            <div className="row">
              <select className="select" value={c.style} onChange={(e) => upd(c.id, { style: e.target.value as Concept["style"] })}>
                <option value="studio">Studio</option>
                <option value="lifestyle">Lifestyle</option>
              </select>
              <select className="select" value={c.layout} onChange={(e) => upd(c.id, { layout: e.target.value as Concept["layout"] })}>
                {AD_LAYOUTS.filter((l) => l.id !== "auto").map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
              </select>
              {c.style === "studio" && (
                <select className="select" value={c.background} onChange={(e) => upd(c.id, { background: e.target.value as Concept["background"] })}>
                  <option value="leafs_green">Green</option>
                  <option value="pure_white">White</option>
                  <option value="midnight_black">Black</option>
                </select>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
