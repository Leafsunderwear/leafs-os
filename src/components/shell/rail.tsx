"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/components/ui/primitives";
import { GROUP_LABEL, type NavGroup, type NavItem } from "@/lib/nav";

/**
 * Direction B rail. Collapsed: icon with its name underneath, sections split by a thin rule.
 * Expanded: a labelled sidebar with section headings. Settings (admins only) sits at the bottom.
 * The choice is remembered per browser.
 */
export function Rail({ items, unread }: { items: NavItem[]; unread: number }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    try { setOpen(localStorage.getItem("leafs-rail") === "open"); } catch {}
  }, []);
  const toggle = () => {
    setOpen((o) => {
      try { localStorage.setItem("leafs-rail", o ? "closed" : "open"); } catch {}
      return !o;
    });
  };

  // Wiki and Assets live inside Operations, so Operations stays highlighted there.
  const isActive = (href: string) => pathname === href || pathname.startsWith(href.replace(/\/users$/, "") + "/")
    || (href === "/operations" && /^\/(wiki|assets)(\/|$)/.test(pathname));
  const main = items.filter((i) => i.group !== "settings");
  const settings = items.filter((i) => i.group === "settings");
  const groups = [...new Set(main.map((i) => i.group))];

  const renderItem = (item: NavItem) => {
    const active = isActive(item.href);
    const badge = item.href === "/inbox" && unread > 0 ? unread : null;
    return (
      <li key={item.href} className="w-full">
        <Link
          href={item.href}
          aria-current={active ? "page" : undefined}
          className={cn(
            "relative flex rounded-[10px] transition-colors",
            open ? "h-9 items-center gap-3 px-3 text-sm" : "flex-col items-center justify-center gap-0.5 px-1 py-1.5",
            active ? "bg-brand-tint text-brand" : "text-ink-body hover:bg-bg-muted",
          )}
        >
          <Icon name={item.icon} size={open ? 18 : 20} />
          {open ? (
            <span className="flex-1 truncate">{item.label}</span>
          ) : (
            <span className={cn("w-full truncate text-center text-[10.5px] leading-tight", active ? "font-semibold" : "text-ink-2")}>{item.short ?? item.label}</span>
          )}
          {open && item.phase && <span className="shrink-0 text-[11px] text-ink-2">Soon</span>}
          {item.inProgress && (open
            ? <span className="shrink-0 rounded-full bg-warn-bg px-1.5 text-[10px] font-medium leading-4 text-warn-ink">In progress</span>
            : <span title="In progress" aria-label="In progress" className="absolute right-3 top-1.5 h-2 w-2 rounded-full bg-[#c98a00] ring-2 ring-bg" />)}
          {badge && (
            <span className={cn("rounded-full bg-brand px-1.5 text-[10px] font-semibold leading-4 text-on-brand", !open && "absolute right-2 top-1")}>{badge}</span>
          )}
        </Link>
      </li>
    );
  };

  const section = (g: NavGroup, list: NavItem[], first: boolean) => (
    <div key={g} className={cn(!first && (open ? "pt-3" : "mt-1.5 border-t border-line pt-1.5"))}>
      {open && GROUP_LABEL[g] && <div className="px-3 pb-1 text-xs font-medium text-ink-2">{GROUP_LABEL[g]}</div>}
      <ul className="flex flex-col gap-0.5">{list.map(renderItem)}</ul>
    </div>
  );

  return (
    <nav
      aria-label="Main"
      className={cn(
        "sticky top-0 hidden h-dvh shrink-0 flex-col gap-1 border-r border-line bg-bg py-3 md:flex",
        open ? "w-64 px-3" : "w-[84px] px-2",
      )}
    >
      <div className="flex-1 overflow-y-auto">
        {groups.map((g, i) => section(g, main.filter((x) => x.group === g), i === 0))}
      </div>
      {settings.length > 0 && <div className="border-t border-line pt-2">{section("settings", settings, true)}</div>}
      <button
        type="button"
        onClick={toggle}
        aria-label={open ? "Collapse sidebar" : "Expand sidebar"}
        aria-expanded={open}
        className={cn("flex h-9 items-center rounded-[10px] text-ink-2 hover:bg-bg-muted", open ? "gap-3 px-3 text-sm" : "justify-center")}
      >
        {open ? <PanelLeftClose size={18} aria-hidden="true" /> : <PanelLeftOpen size={18} aria-hidden="true" />}
        {open && "Collapse"}
      </button>
    </nav>
  );
}
