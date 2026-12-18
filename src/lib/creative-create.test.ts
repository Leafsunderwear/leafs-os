import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/navigation", () => ({ redirect: () => {} }));
vi.mock("@/lib/env", () => ({ isPreview: true }));
vi.mock("@/lib/session", () => ({ getSession: async () => ({}) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({}) }));

describe("new creative form", () => {
  it("accepts the short form (no angle, hook or campaign fields)", async () => {
    const { createCreative } = await import("@/app/(app)/creative/actions");
    const fd = new FormData();
    for (const [k, v] of Object.entries({ department_id: "", title: "LF-0142", product: "Boxer — Black", format: "video", channel: "meta", assignee_id: "", due_date: "" })) fd.set(k, v);
    const r = await createCreative({ ok: false, message: "" }, fd);
    expect(r.message).toBe("Preview mode: nothing is saved.");
  });
});
