import type { Metadata } from "next";
import { getAdminData, getAuditLog } from "@/lib/data";
import { requirePermission } from "@/lib/session";

export const metadata: Metadata = { title: "Audit log" };

const ACTION: Record<string, string> = { insert: "added", update: "changed", delete: "removed" };
const ENTITY: Record<string, string> = {
  user_roles: "a role assignment", role_permissions: "a role permission", roles: "a role",
  profiles: "a profile", invitations: "an invitation",
};

export default async function AuditPage() {
  await requirePermission("admin.audit.read");
  const [entries, { profiles }] = await Promise.all([getAuditLog(), getAdminData()]);
  const who = new Map(profiles.map((p) => [p.id, p.full_name ?? p.email]));

  const describe = (e: (typeof entries)[number]) => {
    const target = (e.after?.user_id ?? e.before?.user_id ?? e.after?.id ?? e.before?.id) as string | undefined;
    const email = (e.after?.email ?? e.before?.email) as string | undefined;
    const subject = email ?? (target ? who.get(target) : undefined);
    return `${ACTION[e.action] ?? e.action} ${ENTITY[e.entity_type] ?? e.entity_type}${subject ? ` for ${subject}` : ""}`;
  };

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-ink-2">Every change to accounts, roles and invitations, newest first. Entries cannot be edited or deleted.</p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] border-collapse text-sm">
          <thead>
            <tr className="text-left text-xs text-ink-2">
              <th className="border-b border-line py-2 pr-4 font-medium">When</th>
              <th className="border-b border-line py-2 pr-4 font-medium">Who</th>
              <th className="border-b border-line py-2 font-medium">What</th>
            </tr>
          </thead>
          <tbody>
            {entries.length === 0 && (
              <tr><td colSpan={3} className="py-4 text-ink-2">No changes recorded yet.</td></tr>
            )}
            {entries.map((e) => (
              <tr key={e.id}>
                <td className="whitespace-nowrap border-b border-line py-2.5 pr-4 text-ink-2">
                  {new Date(e.created_at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Amsterdam" })}
                </td>
                <td className="border-b border-line py-2.5 pr-4">{e.actor_id ? who.get(e.actor_id) ?? "Unknown" : "System"}</td>
                <td className="border-b border-line py-2.5">{describe(e)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
