"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Moon, Search, Sun } from "lucide-react";
import { Avatar, DemoBadge } from "@/components/ui/primitives";
import { Logo } from "./logo";

export function Topbar({ name, avatarUrl, roleLabel, preview }: { name: string; avatarUrl: string | null; roleLabel: string; preview: boolean }) {
  const [menu, setMenu] = useState(false);
  const [dark, setDark] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => { setDark(document.documentElement.dataset.theme === "dark"); }, []);
  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent) => { if (!menuRef.current?.contains(e.target as Node)) setMenu(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [menu]);

  const toggleTheme = () => {
    const next = !dark;
    setDark(next);
    if (next) document.documentElement.dataset.theme = "dark";
    else delete document.documentElement.dataset.theme;
    try { localStorage.setItem("leafs-theme", next ? "dark" : "light"); } catch {}
  };

  return (
    <header className="sticky top-0 z-20 flex flex-wrap items-center gap-4 border-b border-line bg-bg/95 px-5 py-3 backdrop-blur md:px-8">
      <Link href="/home" className="flex items-center gap-2" aria-label="LEAFS OS home">
        <Logo className="h-4 w-auto" />
        <span className="text-xs font-semibold tracking-[0.12em] text-ink-2">OS</span>
      </Link>
      <button
        type="button"
        onClick={() => window.dispatchEvent(new Event("leafs:open-palette"))}
        className="order-last flex h-9 w-full items-center gap-3 rounded-md border border-line bg-bg-subtle px-4 text-left text-sm text-ink-2 sm:order-none sm:mx-auto sm:w-auto sm:min-w-[360px] sm:max-w-[460px] sm:flex-1"
      >
        <Search size={15} aria-hidden="true" />
        <span className="flex-1">Search or jump to…</span>
        <kbd className="rounded border border-line-strong px-1.5 font-sans text-[11px]">⌘K</kbd>
      </button>
      <div className="ml-auto flex items-center gap-3 sm:ml-0">
        {preview && <DemoBadge />}
        <button type="button" onClick={toggleTheme} aria-label={dark ? "Switch to light mode" : "Switch to dark mode"} className="flex h-9 w-9 items-center justify-center rounded-full text-ink-2 hover:bg-bg-muted">
          {dark ? <Sun size={17} aria-hidden="true" /> : <Moon size={17} aria-hidden="true" />}
        </button>
        <div className="relative" ref={menuRef}>
          <button type="button" onClick={() => setMenu((m) => !m)} aria-haspopup="menu" aria-expanded={menu} aria-label="Account menu" className="rounded-full">
            <Avatar name={name} src={avatarUrl} size={34} />
          </button>
          {menu && (
            <div role="menu" className="absolute right-0 top-11 z-40 w-60 rounded-xl border border-line bg-bg p-1.5 shadow-xl">
              <div className="px-3 py-2">
                <div className="text-sm font-semibold">{name}</div>
                <div className="text-xs text-ink-2">{roleLabel}</div>
              </div>
              <Link role="menuitem" href="/profile" className="block rounded-lg px-3 py-2 text-sm hover:bg-bg-muted" onClick={() => setMenu(false)}>Profile</Link>
              <form action="/auth/signout" method="post">
                <button role="menuitem" type="submit" className="w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-bg-muted">Sign out</button>
              </form>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
