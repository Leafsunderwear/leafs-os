// Quick tasks: the 8 things LEAFS does most. Each opens a short form with good defaults.
// The full catalog stays available under "All options".
import type { EditingOperation, IntendedUse, ProductionMode } from "./catalog";

export interface QuickTask {
  id: string;
  title: string;
  description: string;
  icon: string; // inline SVG path data (24x24)
  creativeType: string;
  operation: EditingOperation;
  mode: ProductionMode;
  needsSource: boolean;
  instructionsLabel?: string;
  instructionsPlaceholder?: string;
  intendedUse?: IntendedUse;
  /** Partial form defaults (deep-merged). */
  defaults?: Record<string, unknown>;
  /** Edit Photo: choose between these operations with a simple switch. */
  actions?: { op: EditingOperation; label: string; type: string }[];
  /** Resize: channel chips. */
  channels?: { id: string; label: string; preset: string; use: IntendedUse; format: "png" | "jpg" | "webp" }[];
}

const P = {
  ad: "M4 5h16v14H4zM8 9h8M8 13h5",
  bg: "M4 4h16v16H4zM4 15l5-5 4 4 3-3 4 4",
  edit: "M4 20h4L19 9l-4-4L4 16zM13 7l4 4",
  resize: "M4 9V4h5M20 15v5h-5M4 4l7 7M20 20l-7-7",
  product: "M12 3l8 4v10l-8 4-8-4V7zM4 7l8 4 8-4M12 11v10",
  web: "M3 5h18v14H3zM3 9h18M7 7h.01",
  text: "M5 6h14M12 6v12M9 18h6",
  quality: "M12 3l2.5 5 5.5.8-4 3.9.9 5.5L12 15.8 7.1 18.2 8 12.7 4 8.8 9.5 8z",
};

export const QUICK_TASKS: QuickTask[] = [
  {
    id: "ad",
    title: "Create Ad",
    description: "Recreate a reference ad in LEAFS style, or build one from scratch — 9:16, 4:5 and 1:1",
    icon: P.ad,
    creativeType: "ads.recreate_reference_ad",
    operation: "ad_layout",
    mode: "create_new",
    needsSource: false,
    intendedUse: "meta_ads",
    defaults: { ad: { layout: "text_top_product_bottom" }, product_ids: ["boxer_black"] },
  },
  {
    id: "background",
    title: "Replace Background",
    description: "Product stays exactly the same, new scene",
    icon: P.bg,
    creativeType: "photo.replace_photo_background",
    operation: "replace_background",
    mode: "edit_existing",
    needsSource: true,
    instructionsLabel: "What should the new background be?",
    instructionsPlaceholder: "e.g. Light oak shelf with soft morning daylight, lots of space on the left",
  },
  {
    id: "edit",
    title: "Edit Photo",
    description: "Add, remove or change something with a brush",
    icon: P.edit,
    creativeType: "photo.remove_object_from_photo",
    operation: "remove_object",
    mode: "edit_existing",
    needsSource: true,
    instructionsLabel: "What should change?",
    actions: [
      { op: "remove_object", label: "Remove", type: "photo.remove_object_from_photo" },
      { op: "add_object", label: "Add", type: "photo.add_object_to_photo" },
      { op: "replace_object", label: "Replace", type: "photo.replace_element_in_photo" },
      { op: "custom_edit", label: "Change", type: "photo.custom_photo_editing_request" },
    ],
  },
  {
    id: "resize",
    title: "Resize for Channel",
    description: "Instagram, website or email — exact, no AI",
    icon: P.resize,
    creativeType: "photo.resize_reframe_image",
    operation: "resize_reframe",
    mode: "edit_existing",
    needsSource: true,
    channels: [
      { id: "story", label: "Instagram Story 9:16", preset: "9_16", use: "instagram", format: "jpg" },
      { id: "feed", label: "Instagram Feed 4:5", preset: "4_5", use: "instagram", format: "jpg" },
      { id: "square", label: "Square 1:1", preset: "1_1", use: "social", format: "jpg" },
      { id: "web_desktop", label: "Website desktop", preset: "website_desktop", use: "website", format: "webp" },
      { id: "web_mobile", label: "Website mobile", preset: "website_mobile", use: "website", format: "webp" },
      { id: "email", label: "Email banner", preset: "email_banner", use: "email", format: "jpg" },
    ],
    defaults: { output: { dimension_preset: "9_16", format: "jpg" }, intended_use: "instagram" },
  },
  {
    id: "product",
    title: "New Website Image",
    description: "Product, studio or lifestyle image of the boxers for the website and product pages",
    icon: P.product,
    creativeType: "generation.generate_lifestyle_product_image",
    operation: "generate_image",
    mode: "create_new",
    needsSource: false,
    instructionsLabel: "Describe the image",
    instructionsPlaceholder: "e.g. The black boxer folded on a white linen bed, soft daylight, minimal, lots of negative space",
    defaults: { product_ids: ["boxer_black"], output: { dimension_preset: "4_5", variation_count: 2 }, intended_use: "website" },
  },
  {
    id: "website",
    title: "Website Banner",
    description: "Hero with headline and CTA, desktop size",
    icon: P.web,
    creativeType: "photo.add_text_logo_to_photo",
    operation: "add_text",
    mode: "edit_existing",
    needsSource: true,
    intendedUse: "homepage",
    defaults: {
      output: { dimension_preset: "website_desktop", reframe_method: "smart_crop", format: "webp" },
      text_overlay: { position: "center_left" },
      logo: { enabled: true, position: "top_left" },
    },
  },
  {
    id: "text",
    title: "Add Text / Logo",
    description: "Exact in Mont with the official logo",
    icon: P.text,
    creativeType: "photo.add_text_logo_to_photo",
    operation: "add_text",
    mode: "edit_existing",
    needsSource: true,
    defaults: { logo: { enabled: true } },
  },
  {
    id: "quality",
    title: "Improve Quality",
    description: "Upscale and sharpen a photo",
    icon: P.quality,
    creativeType: "photo.improve_photo_quality",
    operation: "improve_quality",
    mode: "edit_existing",
    needsSource: true,
  },
];

export function getTask(id?: string) {
  return QUICK_TASKS.find((t) => t.id === id);
}
