import "server-only";
import { cache } from "react";
import { isPreview } from "@/lib/env";
import { commslayer, commslayerConfigured } from "@/lib/integrations/commslayer";

/**
 * Live, read-only view of Commslayer conversations. Nothing here is stored in LEAFS OS:
 * customer messages stay in Commslayer and are fetched when someone with access opens the page.
 */

export interface ConversationRow {
  id: number;
  display_id: number;
  status: "open" | "resolved" | "pending" | "snoozed";
  inbox_name: string;
  contact_id: number;
  contact_name: string | null;
  contact_email: string | null;
  assignee_name: string | null;
  ai_agent_name: string | null;
  labels: string[];
  contact_reason: string | null;
  subject: string | null;
  last_activity_at: string;
  created_at: string;
  waiting: boolean;
}

export interface MessageRow {
  id: number;
  content: string;
  message_type: "incoming" | "outgoing" | "activity" | "template";
  private: boolean;
  created_at: string;
  attachments: { id: number; file_type: string; file_url: string }[];
}

type RawConv = Omit<ConversationRow, "contact_name" | "contact_email" | "contact_reason" | "waiting"> & {
  contact_reason: { name: string } | null;
  last_incoming_message_at: string | null;
  last_outgoing_message_at: string | null;
};

export const commslayerLive = () => isPreview || commslayerConfigured();

const account = cache(async () => {
  if (isPreview) return { id: 0 };
  return (await commslayer<{ data: { id: number } }>("/account")).data;
});

/** Link that opens the conversation in Commslayer to reply there. */
export async function commslayerUrl(displayId: number) {
  const a = await account();
  return `https://app.commslayer.com/app/accounts/${a.id}/conversations/${displayId}`;
}

const contact = cache(async (id: number) => {
  try {
    return (await commslayer<{ data: { name: string | null; email: string | null } }>(`/contacts/${id}`)).data;
  } catch {
    return null;
  }
});

function shape(c: RawConv, who: { name: string | null; email: string | null } | null): ConversationRow {
  return {
    ...c,
    contact_name: who?.name ?? null,
    contact_email: who?.email ?? null,
    contact_reason: c.contact_reason?.name ?? null,
    // Waiting = the customer wrote last.
    waiting: c.status === "open" && !!c.last_incoming_message_at && (!c.last_outgoing_message_at || c.last_incoming_message_at > c.last_outgoing_message_at),
  };
}

export async function listConversations(status: string, after?: string): Promise<{ rows: ConversationRow[]; next: string | null }> {
  if (isPreview) {
    const { demoConversations } = await import("@/lib/demo-cs");
    return { rows: demoConversations.filter((c) => status === "all" || c.status === status), next: null };
  }
  const q = new URLSearchParams({ "page[limit]": "25" });
  if (status !== "all") q.set("filter[status]", status);
  if (after) q.set("page[after]", after);
  const r = await commslayer<{ data: RawConv[]; meta: { next_cursor: string | null } }>(`/conversations?${q}`);
  const rows = await Promise.all(r.data.map(async (c) => shape(c, await contact(c.contact_id))));
  return { rows, next: r.meta?.next_cursor ?? null };
}

export async function getConversation(id: number): Promise<{ conversation: ConversationRow; messages: MessageRow[]; url: string } | null> {
  if (isPreview) {
    const { demoConversations, demoMessages } = await import("@/lib/demo-cs");
    const c = demoConversations.find((x) => x.id === id);
    return c ? { conversation: c, messages: demoMessages, url: "https://app.commslayer.com" } : null;
  }
  let c: RawConv;
  try {
    c = (await commslayer<{ data: RawConv }>(`/conversations/${id}`)).data;
  } catch {
    return null;
  }
  const [who, msgs, url] = await Promise.all([
    contact(c.contact_id),
    commslayer<{ data: MessageRow[] }>(`/conversations/${id}/messages?page[limit]=100`),
    commslayerUrl(c.display_id),
  ]);
  return { conversation: shape(c, who), messages: msgs.data ?? [], url };
}
