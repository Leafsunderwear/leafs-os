import { AdminNav } from "./admin-nav";
import { requirePermission } from "@/lib/session";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requirePermission("admin.users.read");
  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-2">
        <h1 className="text-[26px] font-semibold tracking-[-0.02em]">Admin</h1>
        <p className="text-sm text-ink-2">People, access and the record of every change to it.</p>
      </div>
      <AdminNav />
      {children}
    </div>
  );
}
