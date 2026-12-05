import type { Metadata } from "next";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { Avatar, buttonClass, inputClass } from "@/components/ui/primitives";
import { isPreview } from "@/lib/env";
import { getSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Profile" };

const ProfileInput = z.object({
  full_name: z.string().trim().min(1).max(120),
  title: z.string().trim().max(120),
});

async function saveProfile(form: FormData) {
  "use server";
  if (isPreview) return;
  const session = await getSession();
  const parsed = ProfileInput.parse(Object.fromEntries(form));
  const supabase = await createClient();
  // RLS + trigger allow only name, title and avatar for the user's own row.
  await supabase.from("profiles").update({ full_name: parsed.full_name, title: parsed.title || null }).eq("id", session.profile.id);
  revalidatePath("/", "layout");
}

export default async function ProfilePage() {
  const { profile, roleNames } = await getSession();
  const name = profile.full_name ?? profile.email;
  return (
    <div className="flex max-w-xl flex-col gap-8">
      <div className="flex items-center gap-4">
        <Avatar name={name} src={profile.avatar_url} size={56} />
        <div className="flex flex-col gap-1">
          <h1 className="text-[26px] font-semibold tracking-[-0.02em]">{name}</h1>
          <p className="text-sm text-ink-2">{profile.email} · {roleNames.join(", ") || "No role yet"}</p>
        </div>
      </div>
      <form action={saveProfile} className="flex flex-col gap-4">
        <label className="flex flex-col gap-1.5 text-xs font-medium text-ink-2">
          Full name
          <input name="full_name" required defaultValue={profile.full_name ?? ""} className={inputClass} />
        </label>
        <label className="flex flex-col gap-1.5 text-xs font-medium text-ink-2">
          Job title
          <input name="title" defaultValue={profile.title ?? ""} className={inputClass} />
        </label>
        <p className="text-sm text-ink-2">Your profile picture comes from your Google account. Department and role are set by an admin.</p>
        <div><button type="submit" className={buttonClass.primary}>Save</button></div>
      </form>
    </div>
  );
}
