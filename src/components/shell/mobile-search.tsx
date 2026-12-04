"use client";

import { Search } from "lucide-react";

/** Opens the command palette, which lists every module the user may open. */
export function MobileSearch() {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event("leafs:open-palette"))}
      className="flex flex-col items-center gap-0.5 px-4 text-[11px] text-ink-2"
    >
      <Search size={20} aria-hidden="true" strokeWidth={1.6} />
      More
    </button>
  );
}
