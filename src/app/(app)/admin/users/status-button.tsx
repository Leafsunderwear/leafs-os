"use client";

import { useState, useTransition } from "react";
import { setUserStatus } from "../actions";
import { buttonClass } from "@/components/ui/primitives";

export function StatusButton({ userId, status }: { userId: string; status: "active" | "deactivated" }) {
  const [pending, start] = useTransition();
  const [message, setMessage] = useState("");
  const deactivate = status === "active";
  return (
    <>
      <button
        type="button"
        disabled={pending}
        className={deactivate ? buttonClass.danger : buttonClass.secondary + " h-9 px-3"}
        onClick={() => {
          if (deactivate && !confirm("Deactivate this account? They lose access immediately; their work stays.")) return;
          start(async () => setMessage((await setUserStatus(userId, deactivate ? "deactivated" : "active")).message));
        }}
      >
        {deactivate ? "Deactivate" : "Reactivate"}
      </button>
      {message && <span role="status" className="text-xs text-ink-2">{message}</span>}
    </>
  );
}
