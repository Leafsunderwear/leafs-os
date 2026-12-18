import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { isPreview } from "@/lib/env";
import { Access, type Grant } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import type { Profile } from "@/lib/types";
import { demoSession } from "@/lib/demo";
import { ADMIN_PERMISSIONS } from "@/lib/permission-catalog";

export interface Session {
  profile: Profile;
  roleNames: string[];
  access: Access;
  preview: boolean;
  /** Signed in with a second factor (authenticator app). */
  aal2: boolean;
  /** Holds admin rights but has not done two-step sign-in this session: sent to /two-step. */
  needsTwoStep: boolean;
}

/**
 * The signed-in user's profile and permissions, loaded once per request.
 * Redirects to /login when signed out and to /deactivated when the account is switched off.
 */
export const getSession = cache(async (): Promise<Session> => {
  if (isPreview) return demoSession();

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) redirect("/login");

  // Profile and roles only depend on the user id: fetch them together.
  const [{ data: profile }, { data: rows }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", userId).single<Profile>(),
    supabase.from("user_roles").select("department_id, roles(name, role_permissions(permission_key))").eq("user_id", userId),
  ]);
  if (!profile) redirect("/login");
  if (profile.status !== "active") redirect("/deactivated");

  type Row = { department_id: string | null; roles: { name: string; role_permissions: { permission_key: string }[] } | null };
  const grants: Grant[] = [];
  const roleNames: string[] = [];
  for (const row of (rows ?? []) as unknown as Row[]) {
    if (!row.roles) continue;
    roleNames.push(row.roles.name);
    for (const rp of row.roles.role_permissions) {
      grants.push({ permission: rp.permission_key, departmentId: row.department_id });
    }
  }
  const access = new Access(grants);
  const aal2 = (claims?.claims as { aal?: string } | undefined)?.aal === "aal2";
  const isAdmin = ADMIN_PERMISSIONS.some((p) => (p === "*" ? access.isSuperAdmin : access.canAnywhere(p)));
  return { profile, roleNames, access, preview: false, aal2, needsTwoStep: isAdmin && !aal2 };
});

export async function requirePermission(permission: string) {
  const session = await getSession();
  if (!session.access.canAnywhere(permission)) redirect("/home");
  return session;
}
