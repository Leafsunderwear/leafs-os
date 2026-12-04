"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/components/ui/primitives";
import type { NavItem } from "@/lib/nav";

const GROUP_LABEL: Record<NavItem["group"], string> = {
  personal: "", company: "Company", work: "Work", departments: "Departments",
  knowledge: "Knowledge", people: "People", admin: "",
};

/** Direction B: a 68px icon rail that expands to a labelled sidebar. The choice is remembered per browser. */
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

  const isActive = (href: string) => pathname === href || pathname.startsWith(href.replace(/\/users$/, "") + "/");
  let lastGroup = "";

  return (
    <nav
      aria-label="Main"
      className={cn(
        "sticky top-0 hidden h-dvh shrink-0 flex-col gap-1 border-r border-line bg-bg py-4 md:flex",
        open ? "w-64 px-3" : "w-[68px] items-center px-0",
      )}
    >
      <div className="flex-1 overflow-y-auto">
        <ul className={cn("flex flex-col gap-1", !open && "items-center")}>
          {items.map((item) => {
            const showLabel = open && GROUP_LABEL[item.group] && item.group !== lastGroup;
            lastGroup = item.group;
            const active = isActive(item.href);
            const badge = item.href === "/inbox" && unread > 0 ? unread : null;
            return (
              <li key={item.href} className={cn(open && "w-full")}>
                {showLabel && <div className="px-3 pb-1 pt-4 text-xs font-medium text-ink-2">{GROUP_LABEL[item.group]}</div>}
                <Link
                  href={item.href}
                  title={open ? undefined : item.label}
                  aria-label={open ? undefined : item.label}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "relative flex items-center rounded-[10px] transition-colors",
                    open ? "h-9 gap-3 px-3 text-sm" : "h-11 w-11 justify-center",
                    active ? "bg-brand-tint text-brand" : "text-ink-body hover:bg-bg-muted",
                  )}
                >
                  <Icon name={item.icon} size={open ? 18 : 20} />
                  {open && <span className="flex-1 truncate">{item.label}</span>}
                  {open && item.phase && <span className="shrink-0 text-[11px] text-ink-2">P{item.phase}</span>}
                  {badge && (
                    <span className={cn("rounded-full bg-brand px-1.5 text-[10px] font-semibold leading-4 text-on-brand", !open && "absolute right-1 top-1")}>
                      {badge}
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
      <button
        type="button"
        onClick={toggle}
        aria-label={open ? "Collapse sidebar" : "Expand sidebar"}
        aria-expanded={open}
        className={cn("flex h-11 items-center rounded-[10px] text-ink-2 hover:bg-bg-muted", open ? "gap-3 px-3 text-sm" : "w-11 justify-center")}
      >
        {open ? <PanelLeftClose size={18} aria-hidden="true" /> : <PanelLeftOpen size={18} aria-hidden="true" />}
        {open && "Collapse"}
      </button>
    </nav>
  );
}
