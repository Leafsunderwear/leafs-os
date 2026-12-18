"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { isPreview, siteUrl } from "@/lib/env";
import { getSession, requirePermission } from "@/lib/session";
import { ALL_PERMISSION_KEYS } from "@/lib/permission-catalog";
import { newInviteToken } from "@/lib/invite-links";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export interface AdminState {
  ok: boolean;
  message: string;
  /** A personal link to send yourself (WhatsApp, Slack…) when email is not set up. */
  link?: string;
}

const PREVIEW: AdminState = { ok: false, message: "Preview mode: nothing is saved." };
const uuid = z.string().uuid();

const Invite = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address"),
  role_id: uuid,
  department_id: z.union([z.literal(""), uuid]),
  extra_department_ids: z.string().optional().transform((v) => (v ? v.split(",").filter((x) => uuid.safeParse(x).success) : [])),
  delivery: z.enum(["link", "email"]).default("link"),
});

/**
 * Records the invitation (RLS checks admin.users.manage), then asks Supabase Auth to email the link.
 * On first sign-in the database grants the invited role (app.handle_new_user).
 */
export async function inviteUser(_prev: AdminState, form: FormData): Promise<AdminState> {
  const parsed = Invite.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message };
  if (isPreview) return PREVIEW;
  const session = await requirePermission("admin.users.manage");
  const supabase = await createClient();

  const { data: existing } = await supabase.from("profiles").select("id").eq("email", parsed.data.email).maybeSingle();
  if (existing) return { ok: false, message: "This person already has an account. Give them a role in the list below." };

  const link = parsed.data.delivery === "link" ? newInviteToken() : null;
  const { error } = await supabase.from("invitations").insert({
    email: parsed.data.email,
    role_id: parsed.data.role_id,
    department_id: parsed.data.department_id || null,
    extra_department_ids: parsed.data.extra_department_ids,
    invited_by: session.profile.id,
    ...(link ? { link_token_hash: link.hash } : {}),
  });
  if (error) {
    if (error.code === "23505") return { ok: false, message: "There is already an open invitation for this address — use “Send again”." };
    if (error.code === "42501") return { ok: false, message: session.aal2 ? "Limit reached: at most 20 invitations per hour." : "Sign in with your second step first." };
    return { ok: false, message: "The invitation could not be saved." };
  }

  revalidatePath("/admin/users");
  if (link) return { ok: true, message: `Invite link for ${parsed.data.email} — send it yourself. Valid 14 days, works once.`, link: link.url };

  const { error: mailError } = await createAdminClient().auth.admin.inviteUserByEmail(parsed.data.email, {
    redirectTo: `${siteUrl}/auth/callback?next=/home`,
  });
  if (mailError) return { ok: false, message: `Invitation saved, but the email failed: ${mailError.message}. Use “Copy invite link” instead.` };
  return { ok: true, message: `Invitation sent to ${parsed.data.email}.` };
}

export async function revokeInvitation(id: string) {
  if (isPreview) return;
  await requirePermission("admin.users.manage");
  const supabase = await createClient();
  await supabase.from("invitations").update({ status: "revoked" }).eq("id", uuid.parse(id));
  revalidatePath("/admin/users");
}

/** Deactivation takes effect in the database at once (RLS) and blocks new sign-ins at the auth level. */
export async function setUserStatus(userId: string, status: "active" | "deactivated"): Promise<AdminState> {
  if (isPreview) return PREVIEW;
  const session = await requirePermission("admin.users.manage");
  const id = uuid.parse(userId);
  if (id === session.profile.id && status === "deactivated") return { ok: false, message: "You cannot deactivate yourself." };

  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update({ status }).eq("id", id);
  if (error) return { ok: false, message: error.message.includes("Super Admin") ? error.message : "The status could not be changed." };

  await createAdminClient().auth.admin.updateUserById(id, { ban_duration: status === "deactivated" ? "876000h" : "none" });
  revalidatePath("/admin/users");
  return { ok: true, message: status === "deactivated" ? "Account deactivated." : "Account reactivated." };
}

const AddRole = z.object({ user_id: uuid, role_id: uuid, department_id: z.union([z.literal(""), uuid]) });

export async function addRole(form: FormData) {
  if (isPreview) return;
  const session = await requirePermission("admin.roles.manage");
  const parsed = AddRole.parse(Object.fromEntries(form));
  const supabase = await createClient();
  await supabase.from("user_roles").insert({
    user_id: parsed.user_id, role_id: parsed.role_id,
    department_id: parsed.department_id || null, granted_by: session.profile.id,
  });
  revalidatePath("/admin/users");
}

export async function removeRole(userRoleId: string) {
  if (isPreview) return;
  await requirePermission("admin.roles.manage");
  const supabase = await createClient();
  await supabase.from("user_roles").delete().eq("id", uuid.parse(userRoleId));
  revalidatePath("/admin/users");
}

const DepartmentInput = z.object({ user_id: uuid, department_id: z.union([z.literal(""), uuid]) });

export async function setDepartment(form: FormData) {
  if (isPreview) return;
  await requirePermission("admin.users.manage");
  const parsed = DepartmentInput.parse(Object.fromEntries(form));
  const supabase = await createClient();
  await supabase.from("profiles").update({ department_id: parsed.department_id || null }).eq("id", parsed.user_id);
  revalidatePath("/admin/users");
}

const TogglePermission = z.object({ role_id: uuid, permission_key: z.enum(ALL_PERMISSION_KEYS as [string, ...string[]]), on: z.boolean() });

/** Super Admin only (and two-step signed in — the database checks both). Every change lands in the audit log. */
export async function setRolePermission(input: { role_id: string; permission_key: string; on: boolean }): Promise<AdminState> {
  const parsed = TogglePermission.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Unknown permission." };
  if (isPreview) return PREVIEW;
  const session = await getSession();
  if (!session.access.isSuperAdmin) return { ok: false, message: "Only a Super Admin can change what a role may do." };
  const supabase = await createClient();
  const { data: role } = await supabase.from("roles").select("key").eq("id", parsed.data.role_id).single();
  if (role?.key === "founder") return { ok: false, message: "The Founder role always has every permission." };
  const { error } = parsed.data.on
    ? await supabase.from("role_permissions").upsert({ role_id: parsed.data.role_id, permission_key: parsed.data.permission_key }, { ignoreDuplicates: true })
    : await supabase.from("role_permissions").delete().eq("role_id", parsed.data.role_id).eq("permission_key", parsed.data.permission_key);
  if (error) return { ok: false, message: session.aal2 ? "The change was refused." : "Sign in with your second step first." };
  revalidatePath("/admin/roles");
  revalidatePath("/admin/access");
  return { ok: true, message: "Saved." };
}

/** Send the invitation email again (link expired, landed in spam…). Counts towards the hourly limit. */
export async function resendInvitation(id: string): Promise<AdminState> {
  if (isPreview) return PREVIEW;
  await requirePermission("admin.users.manage");
  const supabase = await createClient();
  const { data: inv } = await supabase.from("invitations").select("id, email, send_count, last_sent_at").eq("id", uuid.parse(id)).eq("status", "pending").single();
  if (!inv) return { ok: false, message: "This invitation is no longer open." };
  if (Date.now() - new Date(inv.last_sent_at).getTime() < 60_000) return { ok: false, message: "Just sent — wait a minute before sending again." };
  const { error } = await supabase.from("invitations")
    .update({ last_sent_at: new Date().toISOString(), send_count: inv.send_count + 1, expires_at: new Date(Date.now() + 14 * 864e5).toISOString() })
    .eq("id", inv.id);
  if (error) return { ok: false, message: "Could not update the invitation." };
  const { error: mailError } = await createAdminClient().auth.admin.inviteUserByEmail(inv.email, { redirectTo: `${siteUrl}/auth/callback?next=/home` });
  if (mailError) {
    return { ok: false, message: mailError.message.includes("already been registered")
      ? `${inv.email} already has an account: they can sign in on the login page with their email (magic link) or Google.`
      : `The email failed: ${mailError.message}` };
  }
  revalidatePath("/admin/users");
  return { ok: true, message: `Sent again to ${inv.email}.` };
}

/** New personal invite link for an open invitation (the old link stops working). */
export async function createInviteLink(id: string): Promise<AdminState> {
  if (isPreview) return { ...PREVIEW, link: `${siteUrl}/join?t=preview-example-token` };
  await requirePermission("admin.users.manage");
  const supabase = await createClient();
  const link = newInviteToken();
  const { data, error } = await supabase.from("invitations")
    .update({ link_token_hash: link.hash, link_used_at: null, last_sent_at: new Date().toISOString(), expires_at: new Date(Date.now() + 14 * 864e5).toISOString() })
    .eq("id", uuid.parse(id)).eq("status", "pending").select("email").single();
  if (error || !data) return { ok: false, message: "This invitation is no longer open." };
  revalidatePath("/admin/users");
  return { ok: true, message: `New link for ${data.email}. Valid 14 days, works once; the previous link no longer works.`, link: link.url };
}

/**
 * One-time sign-in link for someone who already has an account (no email set up yet, new laptop…).
 * Supabase keeps it valid for its OTP lifetime (1 hour by default).
 */
export async function createSignInLink(userId: string): Promise<AdminState> {
  if (isPreview) return { ...PREVIEW, link: `${siteUrl}/auth/confirm?token_hash=preview&type=magiclink` };
  const session = await requirePermission("admin.users.manage");
  if (!session.aal2) return { ok: false, message: "Sign in with your second step first." };
  const supabase = await createClient();
  const { data: p } = await supabase.from("profiles").select("email, status").eq("id", uuid.parse(userId)).single();
  if (!p) return { ok: false, message: "Unknown user." };
  if (p.status !== "active") return { ok: false, message: "This account is deactivated." };
  const { data, error } = await createAdminClient().auth.admin.generateLink({ type: "magiclink", email: p.email });
  if (error || !data.properties?.hashed_token) return { ok: false, message: "Could not make a link." };
  return { ok: true, message: `Sign-in link for ${p.email} — works once, within 1 hour.`, link: `${siteUrl}/auth/confirm?token_hash=${data.properties.hashed_token}&type=magiclink` };
}
