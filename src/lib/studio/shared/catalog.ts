// Creative type catalog — single source of truth for the dropdown, the dynamic
// form and the tool router. Shared between client and server.

export type ProductionMode = "create_new" | "edit_existing" | "create_variations";

export type CategoryId =
  | "photo"
  | "generation"
  | "website"
  | "ads"
  | "video"
  | "email"
  | "social"
  | "design";

export type EditingOperation =
  | "add_object"
  | "remove_object"
  | "replace_object"
  | "replace_background"
  | "remove_background"
  | "adjust_lighting"
  | "adjust_colors"
  | "retouch_product"
  | "improve_quality"
  | "extend_image"
  | "resize_reframe"
  | "reposition_element"
  | "combine_images"
  | "add_text"
  | "add_logo"
  | "optimize_export"
  | "generate_image"
  | "ad_layout"
  | "custom_edit";

/** Which development phase makes a type usable. Only "available" types can be submitted. */
export type Availability = "available" | "phase_3" | "phase_4" | "phase_5";

export interface CreativeType {
  id: string;
  label: string;
  category: CategoryId;
  /** Default operation preselected in the form. null = user must pick. */
  defaultOperation: EditingOperation | null;
  /** Modes in which this type makes sense. */
  modes: ProductionMode[];
  availability: Availability;
  /** Default intended use, used for presets & QA. */
  intendedUse?: IntendedUse;
}

export type IntendedUse =
  | "website"
  | "product_page"
  | "homepage"
  | "meta_ads"
  | "instagram"
  | "tiktok"
  | "google_ads"
  | "email"
  | "social"
  | "internal"
  | "other";

export const CATEGORIES: { id: CategoryId; label: string; studio: string }[] = [
  { id: "photo", label: "Photo & Image Editing", studio: "photo" },
  { id: "generation", label: "Image Generation", studio: "photo" },
  { id: "website", label: "Website Images & Design", studio: "website" },
  { id: "ads", label: "Advertising Creatives", studio: "ads" },
  { id: "video", label: "Video Production", studio: "video" },
  { id: "email", label: "Email Marketing", studio: "email" },
  { id: "social", label: "Social Media", studio: "social" },
  { id: "design", label: "General Design", studio: "design" },
];

const E: ProductionMode[] = ["edit_existing"];
const N: ProductionMode[] = ["create_new"];
const V: ProductionMode[] = ["create_variations"];
const EV: ProductionMode[] = ["edit_existing", "create_variations"];
const ALL: ProductionMode[] = ["create_new", "edit_existing", "create_variations"];

function t(
  category: CategoryId,
  label: string,
  defaultOperation: EditingOperation | null,
  modes: ProductionMode[],
  availability: Availability = "available",
  intendedUse?: IntendedUse,
): CreativeType {
  const id = label
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
  return { id: `${category}.${id}`, label, category, defaultOperation, modes, availability, intendedUse };
}

export const CREATIVE_TYPES: CreativeType[] = [
  // PHOTO & IMAGE EDITING
  t("photo", "Edit Existing Photo", null, E),
  t("photo", "Add Object to Photo", "add_object", E),
  t("photo", "Remove Object from Photo", "remove_object", E),
  t("photo", "Replace Photo Background", "replace_background", EV),
  t("photo", "Remove Photo Background", "remove_background", E),
  t("photo", "Change Colors in Photo", "adjust_colors", E),
  t("photo", "Improve Photo Quality", "improve_quality", E),
  t("photo", "Retouch Product Photo", "retouch_product", E),
  t("photo", "Change Lighting / Shadows", "adjust_lighting", E),
  t("photo", "Extend / Expand Image", "extend_image", E),
  t("photo", "Resize / Reframe Image", "resize_reframe", EV),
  t("photo", "Combine Multiple Photos", "combine_images", E),
  t("photo", "Replace Element in Photo", "replace_object", E),
  t("photo", "Add Text / Logo to Photo", "add_text", E),
  t("photo", "Create Image Variations", "custom_edit", V),
  t("photo", "Batch Edit Photos", null, E, "phase_5"),
  t("photo", "Custom Photo Editing Request", "custom_edit", E),

  // IMAGE GENERATION
  t("generation", "Generate New Product Image", "generate_image", N),
  t("generation", "Generate Lifestyle Product Image", "generate_image", N),
  t("generation", "Generate Campaign Image", "generate_image", N),
  t("generation", "Generate Product Scene", "generate_image", N),
  t("generation", "Generate Social Media Image", "generate_image", N, "available", "social"),
  t("generation", "Generate Background", "generate_image", N),
  t("generation", "Generate Creative Concept Image", "generate_image", N),
  t("generation", "Custom Image Generation", "generate_image", N),

  // WEBSITE
  t("website", "Edit Existing Website Image", null, E, "available", "website"),
  t("website", "Create Website Hero Image", "generate_image", N, "available", "homepage"),
  t("website", "Create Website Hero Banner", null, N, "phase_3", "homepage"),
  t("website", "Create Product Page Image", "generate_image", N, "available", "product_page"),
  t("website", "Create Collection Page Image", "generate_image", N, "available", "website"),
  t("website", "Create Category Image", "generate_image", N, "available", "website"),
  t("website", "Create Website Promotional Banner", null, N, "phase_3", "website"),
  t("website", "Create Homepage Section Image", "generate_image", N, "available", "homepage"),
  t("website", "Create Lifestyle Website Image", "generate_image", N, "available", "website"),
  t("website", "Create Mobile Website Image", "resize_reframe", E, "available", "website"),
  t("website", "Resize Image for Website", "resize_reframe", E, "available", "website"),
  t("website", "Optimize Existing Website Image", "optimize_export", E, "available", "website"),
  t("website", "Create Website Image Variations", "custom_edit", V, "available", "website"),
  t("website", "Custom Website Image Request", "custom_edit", ALL, "available", "website"),

  // ADS
  t("ads", "Recreate Reference Ad", "ad_layout", N, "available", "meta_ads"),
  t("ads", "Create Static Meta Ad", "ad_layout", N, "available", "meta_ads"),
  t("ads", "Edit Existing Ad Creative", null, E, "available", "meta_ads"),
  t("ads", "Create Instagram Ad", "ad_layout", N, "available", "instagram"),
  t("ads", "Create Facebook Ad", "ad_layout", N, "available", "meta_ads"),
  t("ads", "Create TikTok Ad Creative", null, N, "phase_3", "tiktok"),
  t("ads", "Create Google Display Banner", null, N, "phase_3", "google_ads"),
  t("ads", "Create Retargeting Ad", null, N, "phase_3", "meta_ads"),
  t("ads", "Create Product Launch Ad", "ad_layout", N, "available", "meta_ads"),
  t("ads", "Create Promotional Ad", "ad_layout", N, "available", "meta_ads"),
  t("ads", "Create Ad Variations", "custom_edit", V, "available", "meta_ads"),
  t("ads", "Resize Ad for Different Platforms", "resize_reframe", EV, "available", "meta_ads"),
  t("ads", "Custom Advertising Creative", null, ALL, "phase_3", "meta_ads"),

  // VIDEO (Phase 4)
  ...[
    "Edit Existing Video",
    "Edit Raw Video Footage",
    "Create Video Advertisement",
    "Create Instagram Reel",
    "Create TikTok Video",
    "Create YouTube Short",
    "Create Product Video",
    "Create Lifestyle Video",
    "Create UGC Video Ad",
    "Add Subtitles to Video",
    "Add Music to Video",
    "Improve Video Audio",
    "Change Video Hook",
    "Create Video Variations",
    "Resize / Reframe Video",
    "Add Motion Graphics",
    "Custom Video Editing Request",
  ].map((l) => t("video", l, null, ALL, "phase_4")),

  // EMAIL
  t("email", "Create Email Header Image", null, N, "phase_3", "email"),
  t("email", "Create Email Marketing Banner", null, N, "phase_3", "email"),
  t("email", "Edit Existing Email Banner", null, E, "available", "email"),
  t("email", "Create Product Launch Email Image", null, N, "phase_3", "email"),
  t("email", "Create Promotional Email Image", null, N, "phase_3", "email"),
  t("email", "Create Newsletter Image", "generate_image", N, "available", "email"),
  t("email", "Create Email Product Graphic", null, N, "phase_3", "email"),
  t("email", "Resize Email Image", "resize_reframe", E, "available", "email"),
  t("email", "Custom Email Creative", null, ALL, "phase_3", "email"),

  // SOCIAL
  t("social", "Create Instagram Post", "generate_image", N, "available", "instagram"),
  t("social", "Create Instagram Story", "generate_image", N, "available", "instagram"),
  t("social", "Create Instagram Carousel", null, N, "phase_3", "instagram"),
  t("social", "Edit Existing Social Media Image", null, E, "available", "social"),
  t("social", "Create Social Media Campaign", null, N, "phase_5", "social"),
  t("social", "Create Social Media Variations", "custom_edit", V, "available", "social"),
  t("social", "Custom Social Media Creative", null, ALL, "phase_3", "social"),

  // GENERAL DESIGN
  t("design", "Create Promotional Banner", null, N, "phase_3"),
  t("design", "Edit Existing Banner", null, E),
  t("design", "Create Product Comparison Graphic", null, N, "phase_3"),
  t("design", "Create Infographic", null, N, "phase_3"),
  t("design", "Create Campaign Visual", "generate_image", N),
  t("design", "Add Text to Existing Design", "add_text", E),
  t("design", "Replace Text in Existing Design", "replace_object", E),
  t("design", "Resize Existing Design", "resize_reframe", E),
  t("design", "Create Design Variations", "custom_edit", V),
  t("design", "Custom Design Request", "custom_edit", ALL),
];

export const AVAILABILITY_LABEL: Record<Availability, string> = {
  available: "Available",
  phase_3: "Phase 3 — templates",
  phase_4: "Phase 4 — video",
  phase_5: "Phase 5 — automation",
};

export function getCreativeType(id: string): CreativeType | undefined {
  return CREATIVE_TYPES.find((c) => c.id === id);
}

// ---------------------------------------------------------------------------
// Operations

export type Engine = "deterministic" | "ai" | "hybrid";

export interface OperationDef {
  id: EditingOperation;
  label: string;
  /** How the work is done. deterministic = exact pixel ops (no API needed). */
  engine: Engine;
  /** Whether a painted mask is required / supported. */
  mask: "required" | "optional" | "none";
  /** Short honest description of what is preserved. */
  preservation: string;
  requiresSource: boolean;
}

export const OPERATIONS: OperationDef[] = [
  { id: "add_object", label: "Add Object", engine: "hybrid", mask: "required", requiresSource: true,
    preservation: "Pixels outside the painted area are copied back from the original — guaranteed unchanged." },
  { id: "remove_object", label: "Remove Object", engine: "hybrid", mask: "required", requiresSource: true,
    preservation: "Pixels outside the painted area are copied back from the original — guaranteed unchanged." },
  { id: "replace_object", label: "Replace Object / Element", engine: "hybrid", mask: "required", requiresSource: true,
    preservation: "Pixels outside the painted area are copied back from the original — guaranteed unchanged." },
  { id: "replace_background", label: "Replace Background", engine: "hybrid", mask: "none", requiresSource: true,
    preservation: "The product is cut out and pasted back pixel-for-pixel on top of the new background." },
  { id: "remove_background", label: "Remove Background", engine: "ai", mask: "none", requiresSource: true,
    preservation: "Segmentation model only — product pixels are not regenerated." },
  { id: "adjust_lighting", label: "Adjust Lighting", engine: "hybrid", mask: "optional", requiresSource: true,
    preservation: "Slider adjustments are exact. Text instructions use AI and may alter details." },
  { id: "adjust_colors", label: "Adjust Colors", engine: "hybrid", mask: "optional", requiresSource: true,
    preservation: "Slider adjustments are exact. Text instructions use AI and may alter details." },
  { id: "retouch_product", label: "Retouch Product", engine: "ai", mask: "optional", requiresSource: true,
    preservation: "AI retouch — with a mask, only the painted area changes." },
  { id: "improve_quality", label: "Improve Image Quality / Upscale", engine: "ai", mask: "none", requiresSource: true,
    preservation: "Upscaler may add fine detail; composition is kept." },
  { id: "extend_image", label: "Extend Image (Outpaint)", engine: "hybrid", mask: "none", requiresSource: true,
    preservation: "The original image is pasted back unchanged; only the new border area is generated." },
  { id: "resize_reframe", label: "Resize / Reframe", engine: "deterministic", mask: "none", requiresSource: true,
    preservation: "Exact crop/resize — no pixels are generated (unless 'Extend with AI' is selected)." },
  { id: "reposition_element", label: "Reposition Element", engine: "ai", mask: "required", requiresSource: true,
    preservation: "AI edit of the painted area and its target position." },
  { id: "combine_images", label: "Combine Images", engine: "ai", mask: "none", requiresSource: true,
    preservation: "AI composition from multiple sources — details may change." },
  { id: "add_text", label: "Add Text", engine: "deterministic", mask: "none", requiresSource: true,
    preservation: "Text is rendered on top — the image itself is untouched." },
  { id: "add_logo", label: "Add Logo", engine: "deterministic", mask: "none", requiresSource: true,
    preservation: "The official logo file is placed on top — never redrawn." },
  { id: "optimize_export", label: "Optimize / Convert", engine: "deterministic", mask: "none", requiresSource: true,
    preservation: "Re-encode only." },
  { id: "generate_image", label: "Generate New Image", engine: "ai", mask: "none", requiresSource: false,
    preservation: "New image. Use product reference photos for product accuracy." },
  { id: "ad_layout", label: "Ad Layout (product + text)", engine: "hybrid", mask: "none", requiresSource: false,
    preservation: "AI only creates the product visual from your product photos. Background, logo, headline and CTA are placed exactly in brand colors and Mont." },
  { id: "custom_edit", label: "Custom Edit", engine: "ai", mask: "optional", requiresSource: true,
    preservation: "AI edit — with a mask, pixels outside it are copied back from the original." },
];

export function getOperation(id: EditingOperation): OperationDef {
  const op = OPERATIONS.find((o) => o.id === id);
  if (!op) throw new Error(`Unknown operation ${id}`);
  return op;
}

// ---------------------------------------------------------------------------
// Form options

export const PROTECTED_ELEMENTS = [
  { id: "product", label: "Product" },
  { id: "product_logo", label: "Product Logo" },
  { id: "product_packaging", label: "Product Packaging" },
  { id: "product_colors", label: "Product Colors" },
  { id: "background", label: "Background" },
  { id: "existing_objects", label: "Existing Objects" },
  { id: "composition", label: "Composition" },
  { id: "text", label: "Text" },
  { id: "lighting", label: "Lighting" },
  { id: "everything_except_edit", label: "Everything Except Requested Edit" },
] as const;
export type ProtectedElement = (typeof PROTECTED_ELEMENTS)[number]["id"];

export const INTENDED_USES: { id: IntendedUse; label: string }[] = [
  { id: "website", label: "Website" },
  { id: "product_page", label: "Product Page" },
  { id: "homepage", label: "Homepage" },
  { id: "meta_ads", label: "Meta Ads" },
  { id: "instagram", label: "Instagram" },
  { id: "tiktok", label: "TikTok" },
  { id: "google_ads", label: "Google Ads" },
  { id: "email", label: "Email Marketing" },
  { id: "social", label: "Social Media" },
  { id: "internal", label: "Internal Design" },
  { id: "other", label: "Other" },
];

export const STYLES = [
  "leafs_default",
  "premium",
  "minimalistic",
  "lifestyle",
  "product_focused",
  "clean_studio",
  "natural",
  "editorial",
  "promotional",
  "custom_reference",
] as const;
export type CreativeStyle = (typeof STYLES)[number];
export const STYLE_LABEL: Record<CreativeStyle, string> = {
  leafs_default: "LEAFS Default",
  premium: "Premium",
  minimalistic: "Minimalistic",
  lifestyle: "Lifestyle",
  product_focused: "Product-Focused",
  clean_studio: "Clean Studio",
  natural: "Natural",
  editorial: "Editorial",
  promotional: "Promotional",
  custom_reference: "Custom Reference",
};

export interface DimensionPreset {
  id: string;
  label: string;
  width?: number;
  height?: number;
}

export const DIMENSION_PRESETS: DimensionPreset[] = [
  { id: "original", label: "Original Dimensions" },
  { id: "1_1", label: "1:1 — 1080 × 1080", width: 1080, height: 1080 },
  { id: "4_5", label: "4:5 — 1080 × 1350", width: 1080, height: 1350 },
  { id: "9_16", label: "9:16 — 1080 × 1920", width: 1080, height: 1920 },
  { id: "16_9", label: "16:9 — 1920 × 1080", width: 1920, height: 1080 },
  { id: "website_desktop", label: "Website Desktop — 2400 × 1000", width: 2400, height: 1000 },
  { id: "website_mobile", label: "Website Mobile — 1080 × 1350", width: 1080, height: 1350 },
  { id: "email_banner", label: "Email Banner — 1200 × 600", width: 1200, height: 600 },
  { id: "custom", label: "Custom Dimensions" },
];

export const OUTPUT_FORMATS = ["png", "jpg", "webp"] as const;
export type OutputFormat = (typeof OUTPUT_FORMATS)[number];

export const QUALITY_LEVELS = [
  { id: "preview", label: "Preview" },
  { id: "production", label: "Production Quality" },
  { id: "maximum", label: "Maximum Supported Quality" },
] as const;
export type QualityLevel = (typeof QUALITY_LEVELS)[number]["id"];

export const REALISM_LEVELS = [
  { id: "photorealistic", label: "Photorealistic" },
  { id: "natural", label: "Natural" },
  { id: "stylized", label: "Stylized" },
  { id: "match_original", label: "Match Original" },
] as const;

export const REFRAME_METHODS = [
  { id: "smart_crop", label: "Smart crop (exact pixels)" },
  { id: "fit_pad", label: "Fit inside + brand-color padding" },
  { id: "extend_ai", label: "Extend with AI (outpaint)" },
] as const;
export type ReframeMethod = (typeof REFRAME_METHODS)[number]["id"];

export const POSITIONS = [
  "top_left",
  "top_center",
  "top_right",
  "center_left",
  "center",
  "center_right",
  "bottom_left",
  "bottom_center",
  "bottom_right",
] as const;
export type Position = (typeof POSITIONS)[number];
export const POSITION_LABEL: Record<Position, string> = {
  top_left: "Top left",
  top_center: "Top center",
  top_right: "Top right",
  center_left: "Center left",
  center: "Center",
  center_right: "Center right",
  bottom_left: "Bottom left",
  bottom_center: "Bottom center",
  bottom_right: "Bottom right",
};

/** How the LEAFS boxer is built: sent with every image prompt that shows the product. */
export const LEAFS_BOXER_CONSTRUCTION =
  "LEAFS boxer construction: (1) soft elastic waistband with the 'Leafs.' wordmark printed in light grey at the front centre; " +
  "(2) a front pouch exactly as in the product reference photos; " +
  "(3) an anti-chafe panel: a separate, smooth piece of fabric between the legs directly below the pouch that continues along the inner side of both legs, with clear seams where it joins the leg fabric (same colour as the boxer); " +
  "(4) mid-length legs with clean hemmed openings.";

export const PRODUCTS = [
  { id: "boxer_green", label: "LEAFS Boxer — Green", note: "" },
  { id: "boxer_black", label: "LEAFS Boxer — Black", note: "Black panel on black variant" },
] as const;

export const AD_LAYOUTS = [
  { id: "auto", label: "Auto — copy structure of reference ad" },
  { id: "text_top_product_bottom", label: "Text top · product bottom" },
  { id: "text_left_product_right", label: "Text left · product right" },
  { id: "text_top_product_center", label: "Text top · product centered" },
  { id: "product_top_text_bottom", label: "Product top · text bottom" },
] as const;
export type AdLayout = (typeof AD_LAYOUTS)[number]["id"];

export const AD_FORMATS = [
  { id: "9_16", label: "9:16 Story / Reels", width: 1080, height: 1920 },
  { id: "4_5", label: "4:5 Feed", width: 1080, height: 1350 },
  { id: "1_1", label: "1:1 Square", width: 1080, height: 1080 },
] as const;
export type AdFormat = (typeof AD_FORMATS)[number]["id"];
