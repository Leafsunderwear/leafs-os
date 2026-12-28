// Structured LEAFS brand rules, extracted from "LEAFS Underwear Brand Book 2026".
// status: confirmed = stated in the brandbook. missing = brandbook says pending.
// Nothing is inferred. Update this file (or the Brand rules tab) when the brandbook changes.

export type RuleStatus = "confirmed" | "missing";
export type RuleScope = "all" | "photo" | "website" | "ads" | "email" | "social" | "copy" | "video";

export interface BrandRule {
  id: string;
  group: string;
  rule: string;
  status: RuleStatus;
  scopes: RuleScope[];
  source: string; // brandbook page
}

export const BRAND_COLORS = {
  leafs_green: { name: "Leafs Green", hex: "#005c28", role: "Brand color" },
  midnight_black: { name: "Midnight Black", hex: "#1a1a1a", role: "Text color" },
  pure_white: { name: "Pure White", hex: "#ffffff", role: "Background color" },
} as const;
export type BrandColorId = keyof typeof BRAND_COLORS;

export const BRAND_TYPOGRAPHY = { family: "Mont", weights: ["Light", "Regular", "Bold"] };

export const BRAND_RULES: BrandRule[] = [
  { id: "id.tagline", group: "Identity", rule: 'Brand line: "The Unseen Standard®".', status: "confirmed", scopes: ["copy"], source: "p.2–3" },
  { id: "id.core", group: "Identity", rule: "Core message: the best underwear is the pair you never have to think about.", status: "confirmed", scopes: ["copy"], source: "p.1–2" },
  { id: "id.product", group: "Identity", rule: "Premium bamboo essentials for men, engineered to reduce friction, chafing and sweat and deliver a better fit.", status: "confirmed", scopes: ["copy"], source: "p.2, p.4" },

  { id: "color.palette", group: "Color", rule: "Use only Leafs Green #005c28 (brand), Midnight Black #1a1a1a (text) and Pure White #ffffff (background). The palette is intentionally minimal.", status: "confirmed", scopes: ["all"], source: "p.7" },

  { id: "type.font", group: "Typography", rule: "Manrope for text in images, ads and video (default); Mont (Light, Regular, Bold) is the website font and is used in images only when the design asks for it.", status: "confirmed", scopes: ["website", "ads", "email", "social", "video"], source: "p.8, p.13" },
  { id: "type.consistency", group: "Typography", rule: "Keep font weights, spacing and hierarchy consistent across touchpoints.", status: "confirmed", scopes: ["website", "ads", "email", "social"], source: "p.13" },

  { id: "logo.versions", group: "Logo", rule: "Two approved logo versions: white on Leafs Green, Midnight Black on white. Always use the version with the highest contrast.", status: "confirmed", scopes: ["all"], source: "p.5–6" },
  { id: "logo.clearspace", group: "Logo", rule: "Maintain clear space around the logo.", status: "confirmed", scopes: ["all"], source: "p.5" },
  { id: "logo.integrity", group: "Logo", rule: "Never stretch, recolor, distort or recreate the logo, typography or official brand elements.", status: "confirmed", scopes: ["all"], source: "p.12–13" },
  { id: "logo.measure", group: "Logo", rule: "When an image has a logo, it must be clearly visible and legible. Size and clear space are decided per image; there are no fixed measurements.", status: "confirmed", scopes: ["all"], source: "Mitch, Dec 2026" },

  { id: "design.minimal", group: "Design", rule: "Premium and minimal: lots of whitespace, remove unnecessary elements, clean and natural — an Apple / Dyson-like feel.", status: "confirmed", scopes: ["all"], source: "p.12" },
  { id: "design.purpose", group: "Design", rule: "Every visual element must support the message.", status: "confirmed", scopes: ["all"], source: "p.12" },
  { id: "design.no_overdesign", group: "Design", rule: "No busy layouts, excessive effects, unnecessary graphics or decorative elements.", status: "confirmed", scopes: ["all"], source: "p.12" },
  { id: "photo.quality", group: "Photography", rule: "No low-quality, heavily edited or off-brand photography.", status: "confirmed", scopes: ["photo", "website", "ads", "email", "social"], source: "p.12" },
  { id: "photo.style", group: "Photography", rule: "No fixed photography style: follow the instructions and the reference image for each image. Only apply hard style criteria when the instructions ask for them.", status: "confirmed", scopes: ["photo"], source: "Mitch, Dec 2026" },
  { id: "photo.examples", group: "Photography", rule: "Good use of photography examples.", status: "missing", scopes: ["photo"], source: "p.12 (pending)" },
  { id: "pack.design", group: "Applications", rule: "Packaging design and brand applications.", status: "missing", scopes: ["all"], source: "p.10 (pending)" },

  { id: "voice.tone", group: "Voice & Tone", rule: "Professional yet friendly. Reliable, Premium, Confident, Straightforward, Intentional, Functional.", status: "confirmed", scopes: ["copy"], source: "p.11" },
  { id: "voice.avoid", group: "Voice & Tone", rule: "Never Salesy, Complicated, Trend-driven, Loud, Gimmicky or Corporate.", status: "confirmed", scopes: ["copy"], source: "p.11" },
  { id: "voice.claims", group: "Voice & Tone", rule: "No clichés, exaggerated claims or empty buzzwords. Specific, honest, concise.", status: "confirmed", scopes: ["copy"], source: "p.12" },
  { id: "voice.consistent", group: "Voice & Tone", rule: "Avoid communications that contradict or obscure the brand message.", status: "confirmed", scopes: ["copy"], source: "p.12" },

  { id: "gov.approval", group: "Governance", rule: "Always ask for approval before creating or publishing new branded materials.", status: "confirmed", scopes: ["all"], source: "p.13" },
];

/** Retrieve rules relevant to a task — photo edits prioritize photography/fidelity, layouts prioritize type & logo. */
export function rulesFor(scopes: RuleScope[]): BrandRule[] {
  return BRAND_RULES.filter(
    (r) => r.status === "confirmed" && (r.scopes.includes("all") || r.scopes.some((s) => scopes.includes(s))),
  );
}

export function scopesForUse(intendedUse: string, hasText: boolean): RuleScope[] {
  const base: RuleScope[] = ["photo"];
  if (["website", "product_page", "homepage"].includes(intendedUse)) base.push("website");
  if (["meta_ads", "google_ads", "tiktok", "instagram"].includes(intendedUse)) base.push("ads");
  if (intendedUse === "email") base.push("email");
  if (["social", "instagram", "tiktok"].includes(intendedUse)) base.push("social");
  if (hasText) base.push("copy");
  return base;
}

/** Words that conflict with "no exaggerated claims / not salesy / not loud". Used for copy checks without an LLM. */
export const COPY_RED_FLAGS = [
  "best ever", "revolutionary", "game changer", "game-changer", "miracle", "guaranteed", "100%", "!!!",
  "limited time only", "act now", "buy now!!", "insane", "crazy", "unbelievable", "nummer 1", "number 1",
  "beste ooit", "ongelooflijk", "revolutionair", "gegarandeerd", "wereldwijd de beste",
];

/** Product facts the AI may use in copy (from Operations → Customer Success → Product Knowledge). Nothing else may be claimed. */
export const PRODUCT_FACTS = [
  "LEAFS Bamboe Boxer Brief: men's boxer brief for all-day comfort (work, sport, travel, long days sitting or moving). One model, slightly shorter cut.",
  "Material: 95% bamboo viscose, 5% elastane. Soft, smooth, breathable, moisture-wicking (stays dry and fresh). Never say '100% bamboo'.",
  "Doesn't ride up (kruipt niet omhoog): close-fitting legs that stay in place, no pulling them down all day.",
  "Anti-chafe panels (anti-schuurpanelen): a separate smooth panel between the legs along the inner thighs, reduces friction between the thighs.",
  "Waistband that doesn't curl (tailleband krult niet om): soft, flat, stays flat even after 50+ washes (tested).",
  "Comfortable pouch: double layer at the front, support without squeezing (not a lead message).",
  "Colours black and green, sizes S–XL. Each pair individually sealed. Wash at 30°C.",
  "Packs: 1 (Probeer LEAFS, zonder risico), 3 (+ wash bag), 7 (+ wash bag, free shipping), 15 (+ wash bag, bamboo socks, surprise gift, free shipping).",
  "No medical claims: not anti-bacterial, not hypoallergenic, does not treat or prevent eczema, rashes or irritation.",
];
