"use client";

import { Command } from "cmdk";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Search } from "lucide-react";
import { searchAll, type SearchHit } from "@/app/actions/search";
import { Icon } from "@/components/ui/icon";
import type { NavItem } from "@/lib/nav";

const HIT_ICON: Record<SearchHit["type"], NavItem["icon"]> = {
  task: "tasks", project: "folder", wiki: "book", creative: "film", goal: "target", person: "users", event: "calendar",
};

/** ⌘K / Ctrl+K: jump to any page, start an action, or search tasks, creatives, wiki pages, projects, goals and people. */
export function CommandPalette({ items }: { items: NavItem[] }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [searching, setSearching] = useState(false);
  const seq = useRef(0);
  const router = useRouter();

  // Debounced search; only the latest request's answer is shown.
  useEffect(() => {
    if (query.trim().length < 2) { setHits([]); setSearching(false); return; }
    setSearching(true);
    const n = ++seq.current;
    const t = setTimeout(async () => {
      const r = await searchAll(query).catch(() => []);
      if (n === seq.current) { setHits(r); setSearching(false); }
    }, 180);
    return () => clearTimeout(t);
  }, [query]);
  useEffect(() => { if (!open) setQuery(""); }, [open]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    const onOpen = () => setOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("leafs:open-palette", onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("leafs:open-palette", onOpen);
    };
  }, []);

  const go = useCallback((href: string) => {
    setOpen(false);
    router.push(href);
  }, [router]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/30 px-4 pt-[12vh]" onClick={() => setOpen(false)}>
      <Command
        label="Command palette"
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-line bg-bg shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => { if (e.key === "Escape") setOpen(false); }}
      >
        <div className="flex items-center gap-3 border-b border-line px-4">
          <Search size={16} className="text-ink-2" aria-hidden="true" />
          <Command.Input autoFocus value={query} onValueChange={setQuery} placeholder="Search tasks, creatives, wiki… or jump to a page" className="h-12 flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-ink-2 focus-visible:!outline-none" />
        </div>
        <Command.List className="max-h-[50vh] overflow-y-auto p-2">
          <Command.Empty className="px-3 py-6 text-center text-sm text-ink-2">{searching ? "Searching…" : "Nothing found."}</Command.Empty>
          {hits.length > 0 && (
            <Command.Group heading="Results" className="[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-2 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:text-ink-2">
              {hits.map((h) => (
                <PaletteItem key={h.type + h.href} value={`${query} ${h.title} ${h.subtitle}`} onSelect={() => go(h.href)} label={h.title} icon={HIT_ICON[h.type]} hint={h.subtitle} />
              ))}
            </Command.Group>
          )}
          <Command.Group heading="Actions" className="[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-2 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:text-ink-2">
            <PaletteItem onSelect={() => go("/tasks?new=1")} label="New personal task" icon="tasks" />
            <PaletteItem onSelect={() => go("/projects?new=1")} label="New project" icon="folder" />
            <PaletteItem onSelect={() => go("/calendar/new")} label="New event or meeting" icon="calendar" />
            {items.some((i) => i.href === "/creative") && <PaletteItem onSelect={() => go("/creative?new=1")} label="New creative" icon="film" />}
            {items.some((i) => i.href === "/goals") && <PaletteItem onSelect={() => go("/goals?new=1")} label="New goal" icon="target" />}
            <PaletteItem onSelect={() => go("/profile")} label="Edit my profile" icon="users" />
          </Command.Group>
          <Command.Group heading="Go to" className="[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-2 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:text-ink-2">
            {items.map((i) => (
              <PaletteItem key={i.href} onSelect={() => go(i.href)} label={i.label} icon={i.icon} hint={i.inProgress ? "In progress" : i.phase ? `Phase ${i.phase}` : undefined} />
            ))}
          </Command.Group>
        </Command.List>
      </Command>
    </div>
  );
}

function PaletteItem({ label, icon, hint, onSelect, value }: { label: string; icon: NavItem["icon"]; hint?: string; onSelect: () => void; value?: string }) {
  return (
    <Command.Item
      value={value}
      onSelect={onSelect}
      className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-ink data-[selected=true]:bg-bg-muted"
    >
      <Icon name={icon} size={16} className="text-ink-2" />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {hint && <span className="shrink-0 text-xs text-ink-2">{hint}</span>}
    </Command.Item>
  );
}
