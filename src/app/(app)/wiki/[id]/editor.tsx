"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Bold, CheckSquare, Code, Heading2, Italic, Link2, List, ListOrdered, Quote, Table } from "lucide-react";
import { saveWikiPage } from "../actions";
import { Markdown } from "@/components/markdown";
import { buttonClass, cn } from "@/components/ui/primitives";

type State = "idle" | "dirty" | "saving" | "saved" | "error";

/**
 * Markdown editor with a toolbar, live preview and autosave (1.2s after you stop typing).
 * ⌘S / Ctrl+S saves straight away. Leaving with unsaved changes asks first.
 */
export function PageEditor({ id, initialTitle, initialBody, preview }: { id: string; initialTitle: string; initialBody: string; preview: boolean }) {
  const router = useRouter();
  const [title, setTitle] = useState(initialTitle === "Untitled" ? "" : initialTitle);
  const [body, setBody] = useState(initialBody);
  const [state, setState] = useState<State>("idle");
  const [message, setMessage] = useState("");
  const [showPreview, setShowPreview] = useState(true);
  const area = useRef<HTMLTextAreaElement>(null);
  const saved = useRef({ title: initialTitle, body: initialBody });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const save = useCallback(async () => {
    const t = title.trim() || "Untitled";
    if (t === saved.current.title && body === saved.current.body) { setState("saved"); return true; }
    setState("saving");
    const res = await saveWikiPage({ id, title: t, body, titleChanged: t !== saved.current.title });
    if (res.ok) { saved.current = { title: t, body }; setState("saved"); setMessage(res.message); return true; }
    setState("error"); setMessage(res.message); return false;
  }, [id, title, body]);

  useEffect(() => {
    if (state !== "dirty") return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => { void save(); }, 1200);
    return () => { if (timer.current) clearTimeout(timer.current); };
  }, [title, body, state, save]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") { e.preventDefault(); void save(); }
    };
    const onLeave = (e: BeforeUnloadEvent) => { if (state === "dirty" || state === "saving") e.preventDefault(); };
    window.addEventListener("keydown", onKey);
    window.addEventListener("beforeunload", onLeave);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("beforeunload", onLeave); };
  }, [save, state]);

  const change = (fn: () => void) => { fn(); setState("dirty"); };

  /** Wraps the selection (or inserts at the start of each selected line). */
  const apply = (kind: "wrap" | "line", before: string, after = before, placeholder = "text") => {
    const el = area.current;
    if (!el) return;
    const { selectionStart: s, selectionEnd: e } = el;
    let next: string, cursorStart: number, cursorEnd: number;
    if (kind === "wrap") {
      const sel = body.slice(s, e) || placeholder;
      next = body.slice(0, s) + before + sel + after + body.slice(e);
      cursorStart = s + before.length; cursorEnd = cursorStart + sel.length;
    } else {
      const lineStart = body.lastIndexOf("\n", s - 1) + 1;
      const block = body.slice(lineStart, e);
      const prefixed = block.split("\n").map((l, i) => before.replace("1.", `${i + 1}.`) + l).join("\n");
      next = body.slice(0, lineStart) + prefixed + body.slice(e);
      cursorStart = cursorEnd = lineStart + prefixed.length;
    }
    change(() => setBody(next));
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(cursorStart, cursorEnd); });
  };

  const tools = [
    { icon: Heading2, label: "Heading", run: () => apply("line", "## ") },
    { icon: Bold, label: "Bold", run: () => apply("wrap", "**") },
    { icon: Italic, label: "Italic", run: () => apply("wrap", "*") },
    { icon: List, label: "Bulleted list", run: () => apply("line", "- ") },
    { icon: ListOrdered, label: "Numbered list", run: () => apply("line", "1. ") },
    { icon: CheckSquare, label: "Checklist", run: () => apply("line", "- [ ] ") },
    { icon: Quote, label: "Quote", run: () => apply("line", "> ") },
    { icon: Code, label: "Code", run: () => apply("wrap", "`") },
    { icon: Link2, label: "Link", run: () => apply("wrap", "[", "](https://)", "link text") },
    { icon: Table, label: "Table", run: () => apply("wrap", "\n| Column | Column |\n| --- | --- |\n| ", " |  |\n", "Cell") },
  ];

  const finish = async () => {
    if (await save()) { router.push(`/wiki/${id}`); router.refresh(); }
  };

  const status = { idle: "", dirty: "Unsaved changes", saving: "Saving…", saved: preview ? "Preview: not saved" : "Saved", error: message }[state];

  return (
    <div className="flex flex-col gap-4">
      <div className="sticky top-[61px] z-10 -mx-2 flex flex-wrap items-center justify-between gap-3 border-b border-line bg-bg/95 px-2 py-2 backdrop-blur">
        <div role="toolbar" aria-label="Formatting" className="flex flex-wrap items-center gap-0.5">
          {tools.map((t) => (
            <button key={t.label} type="button" onClick={t.run} title={t.label} aria-label={t.label}
              className="flex h-8 w-8 items-center justify-center rounded-md text-ink-2 hover:bg-bg-muted hover:text-ink">
              <t.icon size={16} strokeWidth={1.8} />
            </button>
          ))}
          <span className="mx-1 h-5 w-px bg-line" aria-hidden="true" />
          <button type="button" onClick={() => setShowPreview((p) => !p)} aria-pressed={showPreview}
            className={cn("h-8 rounded-md px-2.5 text-sm", showPreview ? "bg-bg-muted text-ink" : "text-ink-2 hover:bg-bg-muted")}>
            Preview
          </button>
        </div>
        <div className="flex items-center gap-3">
          <span role="status" className={cn("text-xs", state === "error" ? "text-danger" : "text-ink-2")}>{status}</span>
          <Link href={`/wiki/${id}`} className={buttonClass.ghost}>Cancel</Link>
          <button type="button" onClick={finish} disabled={state === "saving"} className={buttonClass.primary}>Done</button>
        </div>
      </div>

      <input
        value={title}
        onChange={(e) => change(() => setTitle(e.target.value))}
        placeholder="Page title"
        aria-label="Page title"
        maxLength={200}
        autoFocus={!title}
        className="w-full bg-transparent text-[28px] font-semibold tracking-[-0.02em] outline-none placeholder:text-ink-2/50"
      />

      <div className={cn("grid gap-6", showPreview && "lg:grid-cols-2")}>
        <textarea
          ref={area}
          value={body}
          onChange={(e) => change(() => setBody(e.target.value))}
          aria-label="Page text (Markdown)"
          placeholder={"Start writing…\n\n## Headings, **bold**, - lists and - [ ] checklists all work."}
          className="min-h-[60vh] w-full resize-y rounded-lg border border-line bg-bg p-4 font-mono text-[13.5px] leading-relaxed text-ink outline-none focus:border-brand"
          spellCheck
        />
        {showPreview && (
          <div className="hidden min-h-[60vh] rounded-lg border border-dashed border-line p-4 lg:block" aria-label="Preview">
            {body.trim() ? <Markdown>{body}</Markdown> : <p className="text-sm text-ink-2">The preview appears here.</p>}
          </div>
        )}
      </div>
    </div>
  );
}
