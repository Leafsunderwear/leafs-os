"use client";

import { useActionState, useEffect, useRef } from "react";
import { addComment, type FormState } from "../../projects/actions";
import { Avatar, buttonClass, cn, inputClass } from "@/components/ui/primitives";

export function CommentForm({ taskId, identifier, name }: { taskId: string; identifier: string; name: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(addComment, { ok: false, message: "" });
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state.ok) ref.current?.reset(); }, [state]);

  return (
    <form ref={ref} action={action} className="flex gap-3">
      <Avatar name={name} size={28} />
      <div className="flex flex-1 flex-col gap-2">
        <input type="hidden" name="task_id" value={taskId} />
        <input type="hidden" name="identifier" value={identifier} />
        <label className="sr-only" htmlFor="comment-body">Comment</label>
        <textarea
          id="comment-body"
          name="body"
          rows={3}
          required
          placeholder="Write a comment… Type @name to notify someone. The creator and assignees are notified too."
          onKeyDown={(e) => { if ((e.metaKey || e.ctrlKey) && e.key === "Enter") e.currentTarget.form?.requestSubmit(); }}
          className={cn(inputClass, "h-auto py-2 leading-relaxed")}
        />
        <div className="flex items-center gap-3">
          <button type="submit" disabled={pending} className={buttonClass.primary}>{pending ? "Posting…" : "Comment"}</button>
          <span className="text-xs text-ink-2">⌘ Enter to post</span>
          {state.message && <span role="alert" className="text-sm text-danger">{state.message}</span>}
        </div>
      </div>
    </form>
  );
}
