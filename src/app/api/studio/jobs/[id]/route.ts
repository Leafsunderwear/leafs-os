import { NextResponse } from "next/server";
import { mutate, read } from "@/lib/studio/server/store";
import { studio } from "@/lib/studio/server/guard";

export const runtime = "nodejs";

/** A job still "running" after 6 minutes was stopped by the server time limit: report it as failed. */
const STALE_MS = 6 * 60 * 1000;

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const projectId = new URL(req.url).searchParams.get("project") ?? undefined;
  return studio({ projectId }, async () => {
    let j = read().jobs[id];
    if (!j) return NextResponse.json({ error: "Not found" }, { status: 404 });
    if ((j.status === "running" || j.status === "queued") && Date.now() - Date.parse(j.createdAt) > STALE_MS) {
      await mutate((db) => {
        const x = db.jobs[id];
        x.status = "failed";
        x.error = "This run took longer than the 5-minute server limit and was stopped. Try again, or with fewer variations.";
        x.finishedAt = new Date().toISOString();
        for (const s of x.steps) if (s.status === "running") s.status = "failed"; else if (s.status === "pending") s.status = "skipped";
      });
      j = read().jobs[id];
    }
    return NextResponse.json(j);
  });
}
