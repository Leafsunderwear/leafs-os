"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { companyEmailDomain, isConfigured, siteUrl } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

async function origin() {
  const h = await headers();
  return h.get("origin") ?? siteUrl;
}

const safeNext = (next: unknown) => (typeof next === "string" && next.startsWith("/") && !next.startsWith("//") ? next : "/home");

export async function signInWithGoogle(form: FormData) {
  if (!isConfigured) redirect("/login?error=not-configured");
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${await origin()}/auth/callback?next=${encodeURIComponent(safeNext(form.get("next")))}`,
      queryParams: { hd: companyEmailDomain, prompt: "select_account" },
    },
  });
  if (error || !data.url) redirect("/login?error=google");
  redirect(data.url);
}

export interface MagicLinkState {
  sent: boolean;
  error: string;
}

/** Magic links only work for accounts that already exist, i.e. people who were invited. */
export async function sendMagicLink(_prev: MagicLinkState, form: FormData): Promise<MagicLinkState> {
  const email = z.string().trim().toLowerCase().email().safeParse(form.get("email"));
  if (!email.success) return { sent: false, error: "Enter a valid email address." };
  if (!isConfigured) return { sent: false, error: "Login is not configured yet." };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email: email.data,
    options: { shouldCreateUser: false, emailRedirectTo: `${await origin()}/auth/callback?next=${encodeURIComponent(safeNext(form.get("next")))}` },
  });
  // The mail service's hourly limit applies to everyone, so saying so reveals nothing about accounts.
  if (error?.status === 429) {
    return { sent: false, error: "Too many sign-in emails were sent in the last hour. Try again later." };
  }
  // Otherwise the same answer whether or not the address exists, so the form cannot be used to discover accounts.
  return { sent: true, error: "" };
}
