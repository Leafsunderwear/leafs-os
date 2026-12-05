import type { Metadata } from "next";
import { buttonClass } from "@/components/ui/primitives";

export const metadata: Metadata = { title: "No access" };

export default function Deactivated() {
  return (
    <main className="flex min-h-dvh items-center justify-center px-5">
      <div className="flex max-w-sm flex-col gap-4">
        <h1 className="text-[26px] font-semibold tracking-[-0.02em]">No access</h1>
        <p className="text-sm leading-relaxed text-ink-body">
          This account has no access to LEAFS OS. If you think that is wrong, ask Mitch or Nick to invite you or reactivate your account.
        </p>
        <form action="/auth/signout" method="post"><button type="submit" className={buttonClass.secondary}>Sign out</button></form>
      </div>
    </main>
  );
}
