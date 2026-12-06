"use client";

import { useState, useTransition } from "react";
import { RefreshCw } from "lucide-react";
import { syncNow } from "./actions";
import { buttonClass, cn } from "@/components/ui/primitives";

export function SyncButton() {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; message: string } | null>(null);
  return (
    <div className="flex flex-col items-end gap-1">
      <button type="button" disabled={pending} onClick={() => start(async () => setMsg(await syncNow()))} className={buttonClass.secondary}>
        <RefreshCw size={14} className={cn(pending && "animate-spin")} />{pending ? "Syncing… (can take a minute)" : "Sync now"}
      </button>
      {msg && <p role="status" className={cn("max-w-md text-right text-xs", msg.ok ? "text-ink-2" : "text-danger")}>{msg.message}</p>}
    </div>
  );
}
