import { NextResponse, type NextRequest } from "next/server";
import { isPreview } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

/**
 * /open?n=<notification id> or /open?type=task&id=<uuid>: marks the notification read and
 * redirects to the record it is about. RLS decides whether the record can be found.
 */
export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const go = (path: string) => NextResponse.redirect(new URL(path, url.origin));
  let type = url.searchParams.get("type");
  let id = url.searchParams.get("id");
  const n = url.searchParams.get("n");

  if (isPreview) {
    if (id?.startsWith("t-")) return go(`/tasks/${id.slice(2)}`);
    return go("/inbox");
  }
  const supabase = await createClient();
  if (n) {
    const { data } = await supabase.from("notifications").select("entity_type, entity_id, read_at").eq("id", n).maybeSingle();
    if (data && !data.read_at) await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("id", n);
    type = data?.entity_type ?? null;
    id = data?.entity_id ?? null;
  }
  if (!type || !id) return go("/inbox");

  switch (type) {
    case "task": {
      const { data } = await supabase.from("tasks").select("identifier").eq("id", id).maybeSingle();
      return go(data ? `/tasks/${data.identifier}` : "/inbox");
    }
    case "creative": {
      const { data } = await supabase.from("creatives").select("number").eq("id", id).maybeSingle();
      return go(data ? `/creative/${data.number}` : "/inbox");
    }
    case "project": {
      const { data } = await supabase.from("projects").select("key").eq("id", id).maybeSingle();
      return go(data ? `/projects/${data.key}` : "/inbox");
    }
    case "event": return go(`/calendar/${id}`);
    case "goal": return go(`/goals/${id}`);
    case "wiki": return go(`/wiki/${id}`);
    default: return go("/inbox");
  }
}
