import type { Creative, CreativeChannel, CreativeFormat, ReviewStatus } from "@/lib/types";

export const STAGES: { id: Creative["stage"]; label: string }[] = [
  { id: "idea", label: "Idea" },
  { id: "brief", label: "Brief" },
  { id: "production", label: "Production" },
  { id: "review", label: "Review" },
  { id: "approved", label: "Approved" },
  { id: "live", label: "Live" },
];

export const FORMAT_LABEL: Record<CreativeFormat, string> = { video: "Video", static: "Static", ugc: "UGC", carousel: "Carousel", other: "Other" };
export const CHANNEL_LABEL: Record<CreativeChannel, string> = { meta: "Meta", tiktok: "TikTok", email: "Email", website: "Website", other: "Other" };
export const REVIEW_LABEL: Record<ReviewStatus, string> = { pending: "Waiting for review", approved: "Approved", changes_requested: "Changes requested" };

export const STAGE_DOT: Record<Creative["stage"], string> = {
  idea: "bg-ink-2/40", brief: "bg-[#3b6fb6]", production: "bg-[#b37a00]", review: "bg-[#8a4fbf]",
  approved: "bg-brand", live: "bg-brand", archived: "bg-ink-2/30",
};

export const creativeId = (n: number) => `CR-${n}`;

/** "1:07" for 67.3 seconds. */
export function timecode(sec: number) {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function fileSize(bytes: number | null) {
  if (!bytes) return "";
  return bytes > 1_000_000 ? `${(bytes / 1_000_000).toFixed(1)} MB` : `${Math.round(bytes / 1000)} kB`;
}

/** Products a creative can be about (stored as text, so older free-text values keep working). */
export const PRODUCT_OPTIONS = ["Boxer — Black", "Boxer — Green", "Boxer — Black & Green", "Multipack", "Brand (no specific product)"] as const;

/** What needs to happen next, in plain words — shown on the creative page and in the lists. */
export function nextStep(c: Pick<Creative, "stage" | "assignee_id" | "version_count" | "latest_review" | "brief" | "live_url">): { text: string; who: "maker" | "reviewer" | "owner" } {
  switch (c.stage) {
    case "idea":
      return { text: c.brief.trim() ? "Brief is written — move it to Brief" : "Write the brief", who: "owner" };
    case "brief":
      return c.assignee_id ? { text: "Maker starts production", who: "maker" } : { text: "Assign a maker", who: "owner" };
    case "production":
      if (c.latest_review === "changes_requested") return { text: `Upload v${c.version_count + 1} with the changes`, who: "maker" };
      return c.version_count ? { text: `Send v${c.version_count} to review`, who: "maker" } : { text: "Upload the first version", who: "maker" };
    case "review":
      if (c.latest_review === "changes_requested") return { text: `Upload v${c.version_count + 1} with the changes`, who: "maker" };
      return c.version_count ? { text: `Review v${c.version_count}`, who: "reviewer" } : { text: "Upload a version to review", who: "maker" };
    case "approved":
      return { text: "Put it live and add the live link", who: "owner" };
    case "live":
      return { text: c.live_url ? "Live" : "Add the live ad link", who: "owner" };
    default:
      return { text: "Archived", who: "owner" };
  }
}
