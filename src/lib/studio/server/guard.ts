import "server-only";
import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { ensureSeeded, withStore, type Scope } from "./store";

/**
 * Every AI Studio API route runs through here: signed in, holds `studio.use`, and works on a
 * store scoped to this request. The database checks the same permission again (RLS).
 */
export async function studio(scope: Scope, fn: () => Promise<Response>): Promise<Response> {
  const session = await getSession();
  if (!session.access.canAnywhere("studio.use")) return NextResponse.json({ error: "You do not have access to the AI Studio." }, { status: 403 });
  try {
    return await withStore(scope, async () => {
      await ensureSeeded();
      return fn();
    });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message.slice(0, 300) }, { status: 500 });
  }
}

/** Same checks for server components (pages). */
export async function studioPage<T>(scope: Scope, fn: () => Promise<T>): Promise<T> {
  return withStore(scope, async () => {
    await ensureSeeded();
    return fn();
  });
}
