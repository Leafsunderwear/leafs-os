/** Demonstration data for the wiki and Creative Studio (preview mode only, always labelled). */
import { demoProfiles } from "@/lib/demo";
import { addDays, localDate } from "@/lib/time";
import type { Creative, CreativeComment, CreativeVersion, Person, WikiPage, WikiVersion } from "@/lib/types";

const P = (id: string): Person => {
  const p = demoProfiles.find((x) => x.id === id)!;
  return { id: p.id, full_name: p.full_name, email: p.email, avatar_url: null };
};
const ago = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
const today = localDate();

const page = (id: string, title: string, parent: string | null, body: string, dept: string | null = null, pos = 0, min = 120): WikiPage => ({
  id, title, parent_id: parent, body, department_id: dept, position: pos, updated_at: ago(min),
  created_by: "u-mitch", updated_by: "u-mitch", editor: P("u-mitch"),
});

export const demoWikiPages: WikiPage[] = [
  page("w1", "Company handbook", null, `LEAFS makes underwear that you forget you're wearing. This handbook is where we write down how we work.

## How we work
- **Async first.** Write it down in LEAFS OS, not in a DM.
- **One owner per task.** If two people own it, nobody does.
- **Customer language over our language.** Check the databank before writing copy.

## Tools
| What | Where |
| --- | --- |
| Tasks & projects | LEAFS OS → Projects |
| Creatives & review | LEAFS OS → Creative Studio |
| Support | Commslayer |

- [x] Read the brand rules
- [ ] Set up your profile photo`, null, 0, 60 * 26),
  page("w2", "Brand rules", "w1", "## Tone of voice\nCalm, confident, never shouting. We say *boxer*, not *boxershort*.\n\n## Colours\nForest green, off-white, black.", null, 0, 60 * 50),
  page("w3", "Shipping & returns", "w1", "Free shipping from €50 in NL and BE, €4.95 below that. Returns within 30 days.", null, 1, 60 * 5),
  page("w4", "Creative SOP", null, `## From idea to live
1. **Idea** — angle and hook in one sentence.
2. **Brief** — product, angle, hook, references, deadline.
3. **Production** — editor delivers v1 in Creative Studio.
4. **Review** — comments on the timeline, max two rounds.
5. **Approved → Live** — media buyer launches and pastes the ad link.

> Every version goes through Creative Studio. No more Frame.io links in WhatsApp.`, "d-cre", 1, 90),
  page("w5", "Hook library", "w4", "- *\"I forgot I was wearing them\"*\n- *\"50 washes later\"*\n- *\"The waistband test\"*", "d-cre", 0, 60 * 30),
  page("w6", "Customer Success macros", null, "Templates for refunds, sizing and delivery questions live in Commslayer. This page explains when to use which.", "d-cs", 2, 60 * 72),
];

export const demoWikiVersions: WikiVersion[] = [
  { id: "wv1", title: "Company handbook", body: "First draft.", created_at: ago(60 * 24 * 3), editor: P("u-nick") },
  { id: "wv2", title: "Company handbook", body: "Second draft with tools table.", created_at: ago(60 * 24 * 2), editor: P("u-mitch") },
];

const cr = (number: number, title: string, stage: Creative["stage"], format: Creative["format"], assignee: string | null, due: number | null, versions: number, review: Creative["latest_review"], extra: Partial<Creative> = {}): Creative => ({
  id: `c${number}`, number, title, stage, format, channel: "meta", product: "Boxer — Forest green", angle: null, hook: null, brief: "",
  department_id: "d-cre", project_id: null, owner_id: "u-mitch", assignee_id: assignee, owner: P("u-mitch"), assignee: assignee ? P(assignee) : null,
  due_date: due === null ? null : addDays(today, due), live_url: null, created_by: "u-mitch", created_at: ago(60 * 24 * 4), updated_at: ago(number * 37),
  version_count: versions, latest_review: review, ...extra,
});

export const demoCreatives: Creative[] = [
  cr(14, "Waistband after 50 washes", "review", "video", "u-jordy", 1, 2, "pending", {
    angle: "Durability", hook: "\"50 washes later — still flat\"",
    brief: "**Goal:** show the waistband does not roll after 50 washes.\n\n- 0–3s: hook on screen, hands stretching waistband\n- 3–12s: wash counter montage\n- 12–20s: close-up, logo, CTA *Try one pair*\n\nFormat 9:16, captions burned in, max 20s.",
  }),
  cr(15, "Feels like nothing — static", "production", "static", "u-jordy", 3, 0, null, { angle: "Comfort", hook: "\"You'll forget you're wearing them\"", campaign_id: "cp-1" }),
  cr(16, "Founder UGC: why we started", "brief", "ugc", null, 6, 0, null, { channel: "tiktok", campaign_id: "cp-1" }),
  cr(17, "3 openers for the sweat test", "idea", "video", null, null, 0, null),
  cr(12, "Belgium launch — free shipping", "approved", "static", "u-jordy", -1, 3, "approved"),
  cr(9, "Green boxer restock teaser", "live", "video", "u-jordy", -6, 2, "approved", { live_url: "https://www.facebook.com/ads/library/" }),
  cr(18, "Size guide carousel", "idea", "carousel", null, null, 0, null, { channel: "website" }),
];

export const demoVersions: CreativeVersion[] = [
  { id: "v2", version: 2, storage_path: null, external_url: null, file_name: "LF-0142_v2.mp4", mime_type: "video/mp4", size_bytes: 18_400_000, note: "Shorter intro, captions added.", review_status: "pending", decided_at: null, decider: null, uploader: P("u-jordy"), created_at: ago(25), url: null },
  { id: "v1", version: 1, storage_path: null, external_url: null, file_name: "LF-0142_v1.mp4", mime_type: "video/mp4", size_bytes: 21_100_000, note: null, review_status: "changes_requested", decided_at: ago(60 * 20), decider: P("u-mitch"), uploader: P("u-jordy"), created_at: ago(60 * 26), url: null },
];

export const demoCreativeComments: CreativeComment[] = [
  { id: "cc1", version_id: "v2", body: "Hook text two frames later, it covers the hands.", timecode: 1.4, pos_x: null, pos_y: null, resolved_at: null, created_at: ago(18), author: P("u-mitch") },
  { id: "cc2", version_id: "v2", body: "Wash counter is great. Make it a bit bigger on mobile.", timecode: 7.8, pos_x: null, pos_y: null, resolved_at: null, created_at: ago(15), author: P("u-mitch") },
  { id: "cc3", version_id: "v2", body: "Logo is on screen too short.", timecode: 16.2, pos_x: null, pos_y: null, resolved_at: ago(5), created_at: ago(14), author: P("u-nick") },
];
