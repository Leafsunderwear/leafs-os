/** Demonstration conversations for the Customer Success page (preview mode only). */
import type { ConversationRow, MessageRow } from "@/lib/commslayer-live";

const ago = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
const c = (id: number, name: string, status: ConversationRow["status"], reason: string | null, min: number, waiting: boolean, ai: boolean, labels: string[] = []): ConversationRow => ({
  id, display_id: id - 1000, status, inbox_name: "LEAFS", contact_id: id, contact_name: name, contact_email: `${name.split(" ")[0].toLowerCase()}@example.com`,
  assignee_name: ai ? null : "Sanne", ai_agent_name: ai ? "Georgina" : null, labels, contact_reason: reason, subject: null,
  last_activity_at: ago(min), created_at: ago(min + 240), waiting,
});

export const demoConversations: ConversationRow[] = [
  c(1426, "Daan de Vries", "open", "Where is my order", 12, true, false, ["shipping"]),
  c(1425, "Bas Jansen", "open", "Size & fit", 48, false, true),
  c(1424, "Noor Peeters", "pending", "Green back in stock", 95, false, true, ["green-waitlist"]),
  c(1423, "Tom Willems", "resolved", "Return / exchange", 240, false, false, ["return"]),
  c(1422, "Lars Maes", "resolved", "Where is my order", 610, false, true),
];

export const demoMessages: MessageRow[] = [
  { id: 1, message_type: "incoming", private: false, created_at: ago(70), content: "Hoi! Ik heb vrijdag besteld maar nog geen track & trace gekregen. Kunnen jullie kijken?", attachments: [] },
  { id: 2, message_type: "outgoing", private: false, created_at: ago(66), content: "Hoi Daan, bedankt voor je bericht! Je bestelling is gisteren verzonden met PostNL. Je ontvangt vandaag de track & trace per mail.", attachments: [] },
  { id: 3, message_type: "activity", private: false, created_at: ago(65), content: "Conversation was marked pending", attachments: [] },
  { id: 4, message_type: "incoming", private: false, created_at: ago(12), content: "Nog steeds niks ontvangen helaas.", attachments: [] },
  { id: 5, message_type: "outgoing", private: true, created_at: ago(10), content: "Check bij DayOne of het label is aangemaakt.", attachments: [] },
];
