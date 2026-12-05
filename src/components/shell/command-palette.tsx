"use client";

import { Command } from "cmdk";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Search } from "lucide-react";
import { Icon } from "@/components/ui/icon";
import type { NavItem } from "@/lib/nav";

/** ⌘K / Ctrl+K: jump to any page or start an action. Search across records arrives with the modules that own them. */
export function CommandPalette({ items }: { items: NavItem[] }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();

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
          <Command.Input autoFocus placeholder="Jump to a page or run an action…" className="h-12 flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-ink-2 focus-visible:outline-none" />
        </div>
        <Command.List className="max-h-[50vh] overflow-y-auto p-2">
          <Command.Empty className="px-3 py-6 text-center text-sm text-ink-2">Nothing found.</Command.Empty>
          <Command.Group heading="Actions" className="[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-2 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:text-ink-2">
            <PaletteItem onSelect={() => go("/tasks?new=1")} label="New personal task" icon="tasks" />
            <PaletteItem onSelect={() => go("/projects?new=1")} label="New project" icon="folder" />
            <PaletteItem onSelect={() => go("/calendar/new")} label="New event or meeting" icon="calendar" />
            {items.some((i) => i.href === "/goals") && <PaletteItem onSelect={() => go("/goals?new=1")} label="New goal" icon="target" />}
            <PaletteItem onSelect={() => go("/profile")} label="Edit my profile" icon="users" />
          </Command.Group>
          <Command.Group heading="Go to" className="[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-2 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:text-ink-2">
            {items.map((i) => (
              <PaletteItem key={i.href} onSelect={() => go(i.href)} label={i.label} icon={i.icon} hint={i.phase ? `Phase ${i.phase}` : undefined} />
            ))}
          </Command.Group>
        </Command.List>
      </Command>
    </div>
  );
}

function PaletteItem({ label, icon, hint, onSelect }: { label: string; icon: NavItem["icon"]; hint?: string; onSelect: () => void }) {
  return (
    <Command.Item
      onSelect={onSelect}
      className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-ink data-[selected=true]:bg-bg-muted"
    >
      <Icon name={icon} size={16} className="text-ink-2" />
      <span className="flex-1">{label}</span>
      {hint && <span className="text-xs text-ink-2">{hint}</span>}
    </Command.Item>
  );
}
