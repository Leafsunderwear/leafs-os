import type { Metadata } from "next";
import { Logo } from "@/components/shell/logo";
import { buttonClass } from "@/components/ui/primitives";
import { signInWithGoogle } from "./actions";
import { MagicLinkForm } from "./magic-link-form";

export const metadata: Metadata = { title: "Sign in" };

const ERRORS: Record<string, string> = {
  google: "Google sign-in did not start. Try again.",
  callback: "That sign-in link is invalid or has expired. Request a new one.",
  "not-configured": "Login is not configured yet: the Supabase keys are missing.",
  invite: "This invite link is not valid. Ask Mitch or Nick for a new one.",
  "invite-used": "This invite link was already used. Sign in below with the same email address, or ask for a new sign-in link.",
  "invite-expired": "This invite link has expired. Ask Mitch or Nick for a new one.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next = "/home", error } = await searchParams;
  return (
    <main className="flex min-h-dvh items-center justify-center px-5">
      <div className="flex w-full max-w-sm flex-col gap-8">
        <div className="flex flex-col gap-4">
          <Logo className="h-6 w-auto self-start" />
          <div className="flex flex-col gap-1.5">
            <h1 className="text-[26px] font-semibold tracking-[-0.02em]">Sign in to LEAFS OS</h1>
            <p className="text-sm text-ink-2">The internal workspace of LEAFS. Access is by invitation.</p>
          </div>
        </div>
        {error && ERRORS[error] && <p role="alert" className="rounded-lg border border-line bg-bg-subtle px-3 py-2 text-sm text-danger">{ERRORS[error]}</p>}
        <form action={signInWithGoogle}>
          <input type="hidden" name="next" value={next} />
          <button type="submit" className={`${buttonClass.primary} w-full`}>Continue with Google</button>
        </form>
        <div className="flex items-center gap-3 text-xs text-ink-2">
          <span className="h-px flex-1 bg-line" /> Freelancers and partners <span className="h-px flex-1 bg-line" />
        </div>
        <MagicLinkForm next={next} />
      </div>
    </main>
  );
}
