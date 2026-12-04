"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { isPreview, siteUrl } from "@/lib/env";
import { requirePermission } from "@/lib/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export interface AdminState {
  ok: boolean;
  message: string;
}

const PREVIEW: AdminState = { ok: false, message: "Preview mode: nothing is saved." };
const uuid = z.string().uuid();

const Invite = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address"),
  role_id: uuid,
  department_id: z.union([z.literal(""), uuid]),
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

  const { error } = await supabase.from("invitations").insert({
    email: parsed.data.email,
    role_id: parsed.data.role_id,
    department_id: parsed.data.department_id || null,
    invited_by: session.profile.id,
  });
  if (error) {
    return { ok: false, message: error.code === "23505" ? "There is already an open invitation for this address." : "The invitation could not be saved." };
  }

  const { error: mailError } = await createAdminClient().auth.admin.inviteUserByEmail(parsed.data.email, {
    redirectTo: `${siteUrl}/auth/callback?next=/home`,
  });
  if (mailError) return { ok: false, message: `Invitation saved, but the email failed: ${mailError.message}` };

  revalidatePath("/admin/users");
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
