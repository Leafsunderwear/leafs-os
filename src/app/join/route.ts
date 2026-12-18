import { NextResponse, type NextRequest } from "next/server";
import { hashToken } from "@/lib/invite-links";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

/**
 * Opening a personal invite link: checks the invitation (open, not expired, link not used), signs the
 * person in once with the email it was made for, and marks the link used. The token itself is never stored.
 */
export async function GET(request: NextRequest) {
  const origin = request.nextUrl.origin;
  const fail = (reason: string) => NextResponse.redirect(new URL(`/login?error=${reason}`, origin));
  const token = request.nextUrl.searchParams.get("t") ?? "";
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) return fail("invite");

  const admin = createAdminClient();
  const { data: inv } = await admin.from("invitations")
    .select("id, email, status, expires_at, link_used_at")
    .eq("link_token_hash", hashToken(token)).maybeSingle();
  if (!inv) return fail("invite");
  if (inv.link_used_at || inv.status === "accepted") return fail("invite-used");
  if (inv.status !== "pending" || new Date(inv.expires_at) < new Date()) return fail("invite-expired");

  // Claim the link first, so it cannot be used twice at the same moment.
  const { data: claimed } = await admin.from("invitations").update({ link_used_at: new Date().toISOString() })
    .eq("id", inv.id).is("link_used_at", null).select("id");
  if (!claimed?.length) return fail("invite-used");

  // New person → invite; already has an auth account (e.g. invited by email before) → magic link.
  let link = await admin.auth.admin.generateLink({ type: "invite", email: inv.email });
  let type: "invite" | "magiclink" = "invite";
  if (link.error) {
    link = await admin.auth.admin.generateLink({ type: "magiclink", email: inv.email });
    type = "magiclink";
  }
  const hashed = link.data?.properties?.hashed_token;
  if (link.error || !hashed) {
    await admin.from("invitations").update({ link_used_at: null }).eq("id", inv.id);
    return fail("invite");
  }
  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ token_hash: hashed, type });
  if (error) {
    await admin.from("invitations").update({ link_used_at: null }).eq("id", inv.id);
    return fail("invite");
  }
  return NextResponse.redirect(new URL("/home", origin));
}
