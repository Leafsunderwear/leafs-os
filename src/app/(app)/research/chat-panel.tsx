"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { ArrowUp, ExternalLink, Film, Loader2, Quote, Sparkles, Trash2 } from "lucide-react";
import { deleteResearchChat, sendResearchMessage, type ChatMessage } from "./actions";
import { Markdown } from "@/components/markdown";
import { cn } from "@/components/ui/primitives";
import type { Source } from "@/lib/research";

const SUGGESTIONS = [
  "Which competitor brands are pushing hardest with video ads right now?",
  "What are the top complaints about boxers riding up? Show real quotes and how often it comes up.",
  "Give me 3 video ad concepts for LEAFS based on the longest-running competitor ads.",
  "What do customers say about bamboo vs cotton underwear?",
  "Which hooks do OddBalls and Step One use in their longest-running ads?",
  "Find praise for comfort that lasts all day, in Dutch and English.",
];

export function ChatPanel({ chatId, initial, disabled }: { chatId: string | null; initial: ChatMessage[]; disabled: boolean }) {
  const router = useRouter();
  const [messages, setMessages] = useState(initial);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [messages.length, pending]);

  const send = (q: string) => {
    const text = q.trim();
    if (!text || pending || disabled) return;
    setDraft("");
    setError("");
    setMessages((m) => [...m, { id: `tmp-${Date.now()}`, role: "user", content: text, sources: [], created_at: new Date().toISOString() }]);
    start(async () => {
      const r = await sendResearchMessage(chatId, text);
      if (r.reply) setMessages((m) => [...m, r.reply!]);
      if (!r.ok) setError(r.message ?? "Something went wrong.");
      if (r.chatId && r.chatId !== chatId) router.replace(`/research?chat=${r.chatId}`, { scroll: false });
    });
  };

  return (
    <section className="flex min-h-[60dvh] flex-col overflow-hidden rounded-2xl border border-line">
      {chatId && (
        <div className="flex justify-end border-b border-line px-4 py-2">
          <button type="button" onClick={() => { if (window.confirm("Delete this chat?")) start(async () => { await deleteResearchChat(chatId); router.replace("/research"); }); }}
            className="flex items-center gap-1.5 text-xs text-ink-2 hover:text-danger"><Trash2 size={13} />Delete chat</button>
        </div>
      )}
      <div className="flex flex-1 flex-col gap-6 overflow-y-auto px-5 py-6">
        {messages.length === 0 && !pending && (
          <div className="flex flex-col items-center gap-5 py-8 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-tint text-brand"><Sparkles size={22} /></span>
            <div className="flex flex-col gap-1">
              <h2 className="text-lg font-semibold">What do you want to know?</h2>
              <p className="text-sm text-ink-2">Ask about customers, competitors and their ads, or ask for concepts.</p>
            </div>
            <div className="grid w-full max-w-2xl grid-cols-1 gap-2 sm:grid-cols-2">
              {SUGGESTIONS.map((s) => (
                <button key={s} type="button" disabled={disabled} onClick={() => send(s)}
                  className="rounded-xl border border-line px-3 py-2.5 text-left text-sm text-ink-body hover:border-line-strong hover:bg-bg-subtle disabled:opacity-50">{s}</button>
              ))}
            </div>
          </div>
        )}
        {messages.map((m) => m.role === "user" ? (
          <div key={m.id} className="ml-auto max-w-[80%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-brand px-4 py-2.5 text-sm text-on-brand">{m.content}</div>
        ) : (
          <div key={m.id} className="flex flex-col gap-3">
            <Markdown className="max-w-none text-[14.5px]">{m.content}</Markdown>
            {m.sources?.length > 0 && <Sources sources={m.sources} />}
          </div>
        ))}
        {pending && (
          <div className="flex items-center gap-2 text-sm text-ink-2"><Loader2 size={15} className="animate-spin" />Searching the databank…</div>
        )}
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <div ref={end} />
      </div>
      <form onSubmit={(e) => { e.preventDefault(); send(draft); }} className="flex items-end gap-2 border-t border-line p-3">
        <textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={2} maxLength={4000} disabled={disabled}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(draft); } }}
          placeholder={disabled ? "Connect the databank to start" : "Ask a question or ask for concepts…"} aria-label="Your question"
          className="min-h-11 flex-1 resize-none rounded-xl border border-line-strong bg-bg px-3 py-2.5 text-sm focus:border-brand focus:outline-none disabled:opacity-60" />
        <button type="submit" disabled={disabled || pending || !draft.trim()} aria-label="Send"
          className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand text-on-brand disabled:opacity-40"><ArrowUp size={18} /></button>
      </form>
    </section>
  );
}

function Sources({ sources }: { sources: Source[] }) {
  const [open, setOpen] = useState(false);
  const quotes = sources.filter((s) => s.kind === "quote");
  const ads = sources.filter((s) => s.kind === "ad");
  return (
    <div className="flex flex-col gap-2">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-fit items-center gap-2 rounded-full border border-line px-3 py-1 text-xs text-ink-2 hover:bg-bg-subtle">
        {quotes.length > 0 && <span className="flex items-center gap-1"><Quote size={12} />{quotes.length} quotes</span>}
        {ads.length > 0 && <span className="flex items-center gap-1"><Film size={12} />{ads.length} ads</span>}
        <span>{open ? "Hide sources" : "Show sources"}</span>
      </button>
      {open && (
        <ul className="grid grid-cols-1 gap-2 md:grid-cols-2">
          {sources.map((s) => (
            <li key={s.id} className={cn("flex gap-3 rounded-xl border border-line p-3 text-xs", s.kind === "ad" && "bg-bg-subtle")}>
              {s.image && /^https:\/\//.test(s.image) && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={s.image} alt="" className="h-16 w-16 shrink-0 rounded-md object-cover" referrerPolicy="no-referrer" />
              )}
              <span className="flex min-w-0 flex-col gap-1">
                <span className="flex items-center gap-1.5 font-medium text-ink">{s.label}{s.meta && <span className="font-normal text-ink-2">· {s.meta}</span>}</span>
                <span className="line-clamp-3 text-ink-body">{s.text}</span>
                {s.link && /^https?:\/\//.test(s.link) && <a href={s.link} target="_blank" rel="noreferrer noopener" className="flex w-fit items-center gap-1 text-brand">Open<ExternalLink size={11} /></a>}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
