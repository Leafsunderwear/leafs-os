import type { Brief } from "./brief";

export type AssetKind = "upload" | "output" | "mask" | "brand_logo" | "brand_font" | "product_ref" | "intermediate";

export interface Asset {
  id: string;
  kind: AssetKind;
  filename: string;
  mime: string;
  width?: number;
  height?: number;
  bytes: number;
  createdAt: string;
  projectId?: string;
  /** Lineage: which assets this was produced from. */
  sourceAssetIds?: string[];
  tags?: string[];
  productIds?: string[];
  /** Hidden from libraries (e.g. removed product reference). Files are never deleted. */
  archived?: boolean;
  /** Brand logo variant, for kind=brand_logo. */
  logoVariant?: "on_light" | "on_dark";
}

export type JobStatus = "queued" | "running" | "succeeded" | "failed";

export interface JobStep {
  name: string;
  status: "pending" | "running" | "done" | "failed" | "skipped";
  detail?: string;
  engine?: "deterministic" | "ai" | "claude";
}

export interface QaCheck {
  id: string;
  label: string;
  kind: "technical" | "creative";
  result: "pass" | "warn" | "fail" | "info";
  detail: string;
}

export interface ProductionPlan {
  summary: string;
  steps: { tool: string; purpose: string; engine: "deterministic" | "ai" | "claude" }[];
  prompt?: string;
  brandRuleIds: string[];
  limitations: string[];
  plannedBy: "claude" | "rules";
}

export interface Job {
  id: string;
  projectId: string;
  versionNumber: number;
  brief: Brief;
  /** Asset this job edits (latest version output for revisions, upload for first run). */
  inputAssetId?: string;
  status: JobStatus;
  plan?: ProductionPlan;
  steps: JobStep[];
  qa: QaCheck[];
  outputAssetIds: string[];
  /** Ad jobs: product cutouts that later revisions can reuse without new AI cost. */
  productCutoutIds?: string[];
  /** Ad jobs (lifestyle): full scene images, reusable by revisions. */
  sceneIds?: string[];
  /** Recreated ads: the reference → LEAFS translation (copy, palette, layout), reused by revisions. */
  adaptation?: Record<string, unknown>;
  error?: string;
  createdAt: string;
  finishedAt?: string;
}

export type ApprovalStatus = "draft" | "in_review" | "approved" | "rejected";

export interface Version {
  id: string;
  projectId: string;
  number: number;
  jobId: string;
  parentVersionId?: string;
  instructions: string;
  outputAssetIds: string[];
  selectedAssetId?: string;
  createdAt: string;
}

export interface Project {
  id: string;
  name: string;
  brief: Brief;
  createdAt: string;
  updatedAt: string;
  approval: ApprovalStatus;
  approvalNote?: string;
}

export interface ProjectDetail extends Project {
  versions: Version[];
  jobs: Job[];
  assets: Record<string, Asset>;
}

export interface ProviderStatus {
  fal: boolean;
  claude: boolean;
  logo: { on_light: boolean; on_dark: boolean };
  font: boolean;
}

export interface AdConcept {
  id: string;
  angle: string;
  rationale: string;
  headline: string;
  proof_line: string;
  subline: string;
  cta: string;
  style: "studio" | "lifestyle" | "creative";
  layout: "text_top_product_bottom" | "text_left_product_right" | "text_top_product_center" | "product_top_text_bottom";
  background: "leafs_green" | "pure_white" | "midnight_black";
  scene: string;
  arrangement: string;
  product_count: number;
}
