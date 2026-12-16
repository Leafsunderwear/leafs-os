import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Database, MessageSquare, Plus } from "lucide-react";
import type { ChatMessage } from "./actions";
import { AdScraper } from "./ad-scraper";
import { ChatPanel } from "./chat-panel";
import { AD_LIBRARY_STATUS, apifyConfigured, getLastRun, getTrackedBrands, type ScrapeRun, type TrackedBrand } from "@/lib/ad-library";
import { cn, relativeTime } from "@/components/ui/primitives";
import { fmt } from "@/lib/format";
import { databankConfigured, getDatabankOverview, researchConfigured, type DatabankOverview } from "@/lib/research";
import { getSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Research" };
export const maxDuration = 300;

export default async function ResearchPage({ searchParams }: { searchParams: Promise<{ chat?: string }> }) {
  const session = await getSession();
  if (!session.access.canAnywhere("research.use")) redirect("/home");
  const { chat } = await searchParams;
  const configured = researchConfigured();
  let overview: DatabankOverview | null = null;
  let overviewError = "";
  let brands: TrackedBrand[] = [];
  let lastRun: ScrapeRun | null = null;
  try { [overview, brands, lastRun] = await Promise.all([getDatabankOverview(), getTrackedBrands(), databankConfigured() ? getLastRun() : null]); } catch (e) { overviewError = (e as Error).message; }

  let chats: { id: string; title: string; updated_at: string }[] = [];
  let messages: ChatMessage[] = [];
  if (!session.preview) {
    const supabase = await createClient();
    const [{ data: c }, { data: m }] = await Promise.all([
      supabase.from("research_chats").select("id, title, updated_at").order("updated_at", { ascending: false }).limit(50),
      chat ? supabase.from("research_messages").select("id, role, content, sources, created_at").eq("chat_id", chat).order("created_at") : Promise.resolve({ data: [] }),
    ]);
    chats = c ?? [];
    messages = (m ?? []) as ChatMessage[];
  }
  const current = chats.find((c) => c.id === chat);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <h1 className="flex items-center gap-3 text-[26px] font-semibold tracking-[-0.02em]">Research{AD_LIBRARY_STATUS === "in_progress" && <span className="rounded-full bg-warn-bg px-2.5 py-0.5 text-xs font-medium tracking-normal text-warn-ink">In progress</span>}</h1>
          <p className="max-w-3xl text-ink-2">Ask the databank anything: what customers say, which competitor ads are running longest, and turn it into concepts for LEAFS. Every answer shows the quotes and ads it is based on.</p>
        </div>
      </div>

      <section aria-label="Databank" className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Customer quotes" value={overview ? fmt(overview.klanttaal, "int") : "—"} note={overview ? `${Object.keys(overview.per_bron ?? {}).length} sources` : "Not connected"} />
        <Stat label="Brands with reviews" value={overview?.merken ? String(overview.merken.length) : "—"} note={overview?.merken?.slice(0, 3).join(", ") ?? ""} />
        <Stat label="Competitor ads" value={overview ? fmt(overview.advertenties, "int") : "—"} note={overview ? (overview.advertenties ? `${fmt(overview.advertenties_actief, "int")} active` : "Ad Library import not run yet") : ""} />
        <Stat label="Brands tracked" value={databankConfigured() ? String(brands.length) : "—"} note={overview?.laatste_ads_import ? `Last import ${relativeTime(overview.laatste_ads_import)}` : "Meta Ad Library"} />
      </section>

      {!configured && (
        <div className="flex items-start gap-3 rounded-xl border border-warn-line bg-warn-bg px-4 py-3 text-sm text-warn-ink">
          <Database size={16} className="mt-0.5 shrink-0" />
          <p>The databank is not connected to LEAFS OS yet. In Vercel → Settings → Environment Variables, add <code>DATABANK_URL</code> (the leafs-databank project URL) and <code>DATABANK_SERVICE_KEY</code> (its secret key), then redeploy. The key stays on the server.</p>
        </div>
      )}
      {overviewError && <p className="text-sm text-danger">Databank: {overviewError}</p>}

      <AdScraper brands={brands} lastRun={lastRun} canEdit={session.access.isSuperAdmin && !session.preview} inProgress={AD_LIBRARY_STATUS === "in_progress"}
        configured={{ apify: apifyConfigured(), databank: databankConfigured() }} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[240px_minmax(0,1fr)]">
        <aside className="flex flex-col gap-2 lg:sticky lg:top-24 lg:self-start">
          <Link href="/research" className="flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm font-medium hover:bg-bg-subtle"><Plus size={15} />New chat</Link>
          <ul className="flex flex-col gap-0.5">
            {chats.length === 0 && <li className="px-3 py-2 text-xs text-ink-2">Your chats appear here. Only you can see them.</li>}
            {chats.map((c) => (
              <li key={c.id}>
                <Link href={`/research?chat=${c.id}`} aria-current={c.id === chat ? "page" : undefined}
                  className={cn("flex flex-col rounded-lg px-3 py-2 text-sm", c.id === chat ? "bg-bg-muted font-medium" : "text-ink-body hover:bg-bg-subtle")}>
                  <span className="flex items-center gap-2"><MessageSquare size={13} className="shrink-0 text-ink-2" /><span className="truncate">{c.title}</span></span>
                  <span className="pl-5 text-[11px] font-normal text-ink-2">{relativeTime(c.updated_at)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </aside>
        <ChatPanel key={chat ?? "new"} chatId={current?.id ?? null} initial={messages} disabled={!configured || session.preview} />
      </div>
    </div>
  );
}

function Stat({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-xl border border-line px-4 py-3">
      <span className="text-xs text-ink-2">{label}</span>
      <span className="text-[22px] font-semibold tabular-nums">{value}</span>
      <span className="truncate text-[11px] text-ink-2">{note}</span>
    </div>
  );
}
