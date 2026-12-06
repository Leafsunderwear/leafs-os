import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { Bot, ExternalLink, Lock, Paperclip } from "lucide-react";
import { buttonClass, cn, relativeTime } from "@/components/ui/primitives";
import { getConversation } from "@/lib/commslayer-live";
import { getDepartments } from "@/lib/projects";
import { getSession } from "@/lib/session";
import { sourceVisibility } from "@/lib/visibility";

export const metadata: Metadata = { title: "Conversation" };

const time = (iso: string) => new Date(iso).toLocaleString("en-GB", { timeZone: "Europe/Amsterdam", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export default async function ConversationPage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const [session, departments] = await Promise.all([getSession(), getDepartments()]);
  if (!sourceVisibility(session.access, departments).commslayer) redirect("/home");
  const data = await getConversation(id);
  if (!data) notFound();
  const { conversation: c, messages, url } = data;

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Link href="/customer-success" className="text-sm text-ink-2 hover:text-ink">← Customer Success</Link>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="text-[24px] font-semibold tracking-[-0.02em]">{c.contact_name || c.contact_email || "Unknown customer"} <span className="font-mono text-base font-normal text-ink-2">#{c.display_id}</span></h1>
            <p className="text-sm text-ink-2">{[c.contact_email, c.contact_reason, c.inbox_name, ...c.labels].filter(Boolean).join(" · ")}</p>
            <p className="text-sm text-ink-2">
              <span className={cn("mr-2 rounded px-1.5 py-0.5 text-[11px] font-medium", c.status === "open" ? "bg-brand-tint text-brand" : "bg-bg-muted text-ink-body")}>{c.status}</span>
              {c.ai_agent_name && !c.assignee_name ? <><Bot size={13} className="inline" /> {c.ai_agent_name} (AI)</> : c.assignee_name ?? "Unassigned"} · last activity {relativeTime(c.last_activity_at)}
            </p>
          </div>
          <a href={url} target="_blank" rel="noreferrer noopener" className={buttonClass.primary}>Open in Commslayer <ExternalLink size={14} /></a>
        </div>
      </div>

      <ol className="flex flex-col gap-3">
        {messages.length === 0 && <li className="text-sm text-ink-2">No messages.</li>}
        {messages.map((m) => m.message_type === "activity" ? (
          <li key={m.id} className="text-center text-xs text-ink-2">{m.content} · {time(m.created_at)}</li>
        ) : (
          <li key={m.id} className={cn("flex", m.message_type === "incoming" ? "justify-start" : "justify-end")}>
            <div className={cn("flex max-w-[80%] flex-col gap-1 rounded-lg px-3.5 py-2.5 text-sm",
              m.private ? "border border-dashed border-warn-line bg-warn-bg text-warn-ink" : m.message_type === "incoming" ? "bg-bg-muted text-ink" : "bg-brand-tint text-ink")}>
              {m.private && <span className="flex items-center gap-1 text-[11px] font-medium"><Lock size={11} />Internal note</span>}
              <p className="whitespace-pre-wrap leading-relaxed">{m.content}</p>
              {m.attachments.map((a) => (
                <a key={a.id} href={a.file_url} target="_blank" rel="noreferrer noopener" className="flex items-center gap-1 text-xs underline"><Paperclip size={12} />{a.file_type} attachment</a>
              ))}
              <span className="text-[11px] text-ink-2">{m.message_type === "incoming" ? "Customer" : "LEAFS"} · {time(m.created_at)}</span>
            </div>
          </li>
        ))}
      </ol>
      <p className="text-xs text-ink-2">Read-only. To reply, open the conversation in Commslayer.</p>
    </div>
  );
}
