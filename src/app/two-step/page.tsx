import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Logo } from "@/components/shell/logo";
import { getSession } from "@/lib/session";
import { TwoStep } from "./two-step";

export const metadata: Metadata = { title: "Two-step sign-in" };

export default async function TwoStepPage() {
  const session = await getSession();
  if (session.aal2 || session.preview) redirect("/home");
  return (
    <main className="flex min-h-dvh items-center justify-center px-5">
      <div className="flex w-full max-w-sm flex-col gap-8">
        <Logo className="h-6 w-auto self-start" />
        <TwoStep />
      </div>
    </main>
  );
}
