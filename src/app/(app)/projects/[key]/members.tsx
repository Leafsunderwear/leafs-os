"use client";

import { useState } from "react";
import { addMember, removeMember } from "../actions";
import { AvatarStack, personName } from "@/components/people";
import { buttonClass, cn, inputClass } from "@/components/ui/primitives";
import type { Person } from "@/lib/types";

type Member = { person: Person; role: "owner" | "editor" | "viewer" };

export function Members({ projectId, projectKey, members, people, canManage }: {
  projectId: string; projectKey: string; members: Member[]; people: Person[]; canManage: boolean;
}) {
  const [open, setOpen] = useState(false);
  const outside = people.filter((p) => !members.some((m) => m.person.id === p.id));

  return (
    <div className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className={cn(buttonClass.secondary, "gap-2.5")}>
        <AvatarStack people={members.map((m) => m.person)} size={20} max={4} />
        Members
      </button>
      {open && (
        <div className="absolute right-0 top-11 z-30 flex w-80 flex-col gap-3 rounded-lg border border-line bg-bg p-3 shadow-xl">
          <ul className="flex flex-col gap-2">
            {members.map((m) => (
              <li key={m.person.id} className="flex items-center justify-between gap-2 text-sm">
                <span className="truncate">{personName(m.person)}</span>
                <span className="flex items-center gap-2">
                  <span className="text-xs text-ink-2">{m.role}</span>
                  {canManage && m.role !== "owner" && (
                    <button type="button" onClick={() => removeMember(projectId, projectKey, m.person.id)} className="text-xs text-ink-2 hover:text-danger">Remove</button>
                  )}
                </span>
              </li>
            ))}
          </ul>
          {canManage && outside.length > 0 && (
            <form action={addMember} className="flex flex-col gap-2 border-t border-line pt-3">
              <input type="hidden" name="project_id" value={projectId} />
              <input type="hidden" name="project_key" value={projectKey} />
              <div className="flex gap-2">
                <select name="user_id" aria-label="Person" className={cn(inputClass, "h-8 flex-1 text-xs")}>
                  {outside.map((p) => <option key={p.id} value={p.id}>{personName(p)}</option>)}
                </select>
                <select name="member_role" defaultValue="editor" aria-label="Role" className={cn(inputClass, "h-8 w-24 text-xs")}>
                  <option value="editor">Editor</option><option value="viewer">Viewer</option><option value="owner">Owner</option>
                </select>
              </div>
              <button type="submit" className={cn(buttonClass.primary, "h-8")}>Add member</button>
              <p className="text-xs text-ink-2">Members can see this project even when it is not visible to their department. Freelancers only see projects they are a member of.</p>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
