import "server-only";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";

/** Pages of the AI Studio: only for people with `studio.use`. */
export async function requireStudio(): Promise<React.ReactNode | null> {
  const session = await getSession();
  if (!session.access.canAnywhere("studio.use")) redirect("/home");
  return null;
}
