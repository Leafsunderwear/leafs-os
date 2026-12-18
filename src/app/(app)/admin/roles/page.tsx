import type { Metadata } from "next";
import { RoleMatrix } from "./role-matrix";
import { getAdminData, getRolePermissions } from "@/lib/data";
import { getSession } from "@/lib/session";

export const metadata: Metadata = { title: "Roles & permissions" };

export default async function RolesPage() {
  const [session, { roles }, grants] = await Promise.all([getSession(), getAdminData(), getRolePermissions()]);
  const canEdit = session.preview || session.access.isSuperAdmin;
  return (
    <div className="flex flex-col gap-4">
      <p className="max-w-3xl text-sm leading-relaxed text-ink-2">
        What each role may do. Tick a box to allow it — it applies to everyone with that role at once, and the database enforces it on every request.
        A role given with a department only applies inside that department. Every change is recorded in the audit log.
        {canEdit ? " Only Super Admins can change this, signed in with their second step." : " Only Super Admins can change this."}
      </p>
      <RoleMatrix roles={roles} grants={grants} canEdit={canEdit} />
    </div>
  );
}
