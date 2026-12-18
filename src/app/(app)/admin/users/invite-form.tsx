"use client";

import { useActionState, useState } from "react";
import { inviteUser, type AdminState } from "../actions";
import { LinkBox } from "./copy-link";
import { buttonClass, inputClass } from "@/components/ui/primitives";
import type { Department, Role } from "@/lib/types";

/** Role templates: picking a role fills in the department that role belongs to and says what they will see. */
const TEMPLATES: Record<string, { dept?: string; extra?: string[]; sees: string }> = {
  video_editor: { dept: "creative", extra: ["marketing"], sees: "Their own Home, Tasks, Calendar, projects of Creative and Marketing, their own creatives, the AI Studio, logos/product photos/designs in Assets and the Creative & video editors hub in Operations." },
  cs_agent: { dept: "customer-success", sees: "Their own Home, Tasks, Calendar and the Customer Success hub in Operations." },
  freelancer: { sees: "Only the tasks and creatives assigned to them." },
  employee: { sees: "Projects of their department, creatives, the Wiki and campaigns (read)." },
  department_manager: { sees: "Everything of their department, including its budget and approvals." },
  creative_strategist: { dept: "creative", sees: "All creatives with approvals, briefs and the Wiki." },
  media_buyer: { dept: "marketing", sees: "Creatives, campaigns and marketing figures in Data." },
  founder: { sees: "Everything, including Finance and Admin. Needs two-step sign-in." },
};

export function InviteForm({ roles, departments }: { roles: Role[]; departments: Department[] }) {
  const [state, action, pending] = useActionState<AdminState, FormData>(inviteUser, { ok: false, message: "" });
  const firstRole = roles.find((r) => r.key === "video_editor") ?? roles.find((r) => r.key === "employee") ?? roles[0];
  const [roleId, setRoleId] = useState(firstRole?.id ?? "");
  const deptFor = (id: string) => {
    const slug = TEMPLATES[roles.find((r) => r.id === id)?.key ?? ""]?.dept;
    return departments.find((d) => d.slug === slug)?.id ?? "";
  };
  const [deptId, setDeptId] = useState(deptFor(firstRole?.id ?? ""));
  const role = roles.find((r) => r.id === roleId);
  const tpl = TEMPLATES[role?.key ?? ""];
  const extra = (tpl?.extra ?? []).map((slug) => departments.find((d) => d.slug === slug)).filter((d): d is Department => !!d && d.id !== deptId);
  const [delivery, setDelivery] = useState<"link" | "email">("link");

  return (
    <form action={action} className="flex flex-col gap-3 rounded-xl border border-line bg-bg-subtle p-4">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex min-w-[220px] flex-[2] flex-col gap-1.5 text-xs font-medium text-ink-2">
          Email
          <input name="email" type="email" required placeholder="name@example.com" className={inputClass} />
        </label>
        <label className="flex min-w-[180px] flex-1 flex-col gap-1.5 text-xs font-medium text-ink-2">
          Role
          <select name="role_id" value={roleId} onChange={(e) => { setRoleId(e.target.value); setDeptId(deptFor(e.target.value)); }} className={inputClass}>
            {roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        </label>
        <label className="flex min-w-[160px] flex-1 flex-col gap-1.5 text-xs font-medium text-ink-2">
          Department
          <select name="department_id" value={deptId} onChange={(e) => setDeptId(e.target.value)} className={inputClass}>
            <option value="">Company-wide</option>
            {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </label>
        <input type="hidden" name="extra_department_ids" value={extra.map((d) => d.id).join(",")} />
        <input type="hidden" name="delivery" value={delivery} />
        <button type="submit" disabled={pending} className={buttonClass.primary}>{pending ? "Working…" : delivery === "link" ? "Create invite link" : "Send email"}</button>
      </div>
      <div className="flex flex-wrap items-center gap-4 text-xs text-ink-body" role="radiogroup" aria-label="How to invite">
        <label className="flex items-center gap-1.5"><input type="radio" checked={delivery === "link"} onChange={() => setDelivery("link")} />Copy a personal link (send it yourself)</label>
        <label className="flex items-center gap-1.5"><input type="radio" checked={delivery === "email"} onChange={() => setDelivery("email")} />Email (needs Resend set up)</label>
      </div>
      <p className="text-xs text-ink-body">
        <span className="font-medium">{role?.name}{extra.length ? ` (also in ${extra.map((d) => d.name).join(", ")})` : ""} will see: </span>{tpl?.sees ?? role?.description ?? ""}
        <span className="text-ink-2"> The link is valid 14 days and works once; after that they stay signed in on that device.</span>
      </p>
      {state.link ? <LinkBox state={state} /> : state.message && <p role="status" className={`text-sm ${state.ok ? "text-positive" : "text-danger"}`}>{state.message}</p>}
    </form>
  );
}
