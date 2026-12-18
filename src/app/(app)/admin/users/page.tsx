import type { Metadata } from "next";
import { addRole, createInviteLink, createSignInLink, removeRole, revokeInvitation, setDepartment } from "../actions";
import { InviteForm } from "./invite-form";
import { StatusButton } from "./status-button";
import { ResendButton } from "./resend-button";
import { LinkButton } from "./copy-link";
import { Avatar, buttonClass, cn, inputClass, SectionLabel } from "@/components/ui/primitives";
import { getAdminData } from "@/lib/data";
import { getSession } from "@/lib/session";

export const metadata: Metadata = { title: "Users" };

export default async function UsersPage() {
  const session = await getSession();
  const { profiles, roles, departments, userRoles, invitations } = await getAdminData();
  const canManage = session.access.can("admin.users.manage");
  const canRoles = session.access.can("admin.roles.manage");
  const roleName = new Map(roles.map((r) => [r.id, r.name]));
  const deptName = new Map(departments.map((d) => [d.id, d.name]));
  const assignable = roles.filter((r) => r.key !== "founder" || session.access.isSuperAdmin);

  return (
    <div className="flex flex-col gap-10">
      {canManage && (
        <section className="flex flex-col gap-3">
          <SectionLabel>Invite someone</SectionLabel>
          <InviteForm roles={assignable} departments={departments} />
        </section>
      )}

      {invitations.length > 0 && (
        <section className="flex flex-col gap-3">
          <SectionLabel>Waiting to sign in for the first time · {invitations.length}</SectionLabel>
          <ul className="flex flex-col">
            {invitations.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center gap-3 border-t border-line py-3 text-sm">
                <span className="min-w-[220px] flex-1">{i.email}</span>
                <span className="text-ink-2">{roleName.get(i.role_id)}{i.department_id ? ` · ${deptName.get(i.department_id)}` : ""}</span>
                <span className="text-xs text-ink-2">
                  sent {new Date(i.last_sent_at ?? i.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}{(i.send_count ?? 1) > 1 ? ` (${i.send_count}×)` : ""}
                  {" · "}{new Date(i.expires_at) < new Date() ? <span className="text-danger">expired</span> : `expires ${new Date(i.expires_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`}
                </span>
                {canManage && <LinkButton label="Copy invite link" make={createInviteLink.bind(null, i.id)} />}
                {canManage && <ResendButton id={i.id} />}
                {canManage && (
                  <form action={revokeInvitation.bind(null, i.id)}><button type="submit" className={buttonClass.ghost}>Revoke</button></form>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="flex flex-col gap-3">
        <SectionLabel>People · {profiles.length}</SectionLabel>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-sm">
            <thead>
              <tr className="text-left text-xs text-ink-2">
                <th className="border-b border-line py-2 pr-4 font-medium">Person</th>
                <th className="border-b border-line py-2 pr-4 font-medium">Department</th>
                <th className="border-b border-line py-2 pr-4 font-medium">Roles</th>
                <th className="border-b border-line py-2 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {profiles.map((p) => {
                const theirRoles = userRoles.filter((ur) => ur.user_id === p.id);
                return (
                  <tr key={p.id} className="align-top">
                    <td className="border-b border-line py-3 pr-4">
                      <div className="flex items-center gap-3">
                        <Avatar name={p.full_name ?? p.email} src={p.avatar_url} size={30} />
                        <div className="flex flex-col">
                          <span className="font-medium">{p.full_name ?? "—"}</span>
                          <span className="text-xs text-ink-2">{p.email}</span>
                        </div>
                      </div>
                    </td>
                    <td className="border-b border-line py-3 pr-4">
                      {canManage ? (
                        <form action={setDepartment} className="flex items-center gap-2">
                          <input type="hidden" name="user_id" value={p.id} />
                          <select name="department_id" defaultValue={p.department_id ?? ""} aria-label={`Department of ${p.email}`} className={cn(inputClass, "h-8 w-40 text-xs")}>
                            <option value="">None</option>
                            {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                          </select>
                          <button type="submit" className="text-xs text-brand">Save</button>
                        </form>
                      ) : (
                        <span className="text-ink-body">{p.department_id ? deptName.get(p.department_id) : "—"}</span>
                      )}
                    </td>
                    <td className="border-b border-line py-3 pr-4">
                      <div className="flex flex-col gap-1.5">
                        {theirRoles.length === 0 && <span className="text-xs text-ink-2">No role: sees only own work</span>}
                        {theirRoles.map((ur) => (
                          <span key={`${ur.role_id}-${ur.department_id}`} className="flex items-center gap-2">
                            <span className="rounded-full bg-bg-muted px-2.5 py-0.5 text-xs">
                              {roleName.get(ur.role_id)}{ur.department_id ? ` · ${deptName.get(ur.department_id)}` : ""}
                            </span>
                            {canRoles && ur.id && (
                              <form action={removeRole.bind(null, ur.id)}>
                                <button type="submit" aria-label={`Remove ${roleName.get(ur.role_id)}`} className="text-xs text-ink-2 hover:text-danger">Remove</button>
                              </form>
                            )}
                          </span>
                        ))}
                        {canRoles && (
                          <details className="group">
                            <summary className="cursor-pointer list-none text-xs text-brand">+ Add role</summary>
                            <form action={addRole} className="mt-2 flex flex-wrap items-center gap-1.5">
                              <input type="hidden" name="user_id" value={p.id} />
                              <select name="role_id" aria-label={`Role to add for ${p.email}`} className={cn(inputClass, "h-8 w-44 text-xs")}>
                                {assignable.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                              </select>
                              <select name="department_id" aria-label="Scope" className={cn(inputClass, "h-8 w-36 text-xs")}>
                                <option value="">Company-wide</option>
                                {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                              </select>
                              <button type="submit" className="text-xs font-medium text-brand">Add</button>
                            </form>
                          </details>
                        )}
                      </div>
                    </td>
                    <td className="border-b border-line py-3">
                      <div className="flex flex-col items-start gap-1.5">
                        <span className={`text-xs ${p.status === "active" ? "text-positive" : "text-danger"}`}>{p.status === "active" ? "Active" : "Deactivated"}</span>
                        {canManage && p.id !== session.profile.id && <StatusButton userId={p.id} status={p.status} />}
                        {canManage && p.id !== session.profile.id && p.status === "active" && <LinkButton label="Sign-in link" make={createSignInLink.bind(null, p.id)} />}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
