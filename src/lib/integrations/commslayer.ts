import "server-only";
import { fetchJson, num, type MetricRow } from "./types";

const BASE = "https://app.commslayer.com/api/integration/v1";

export function commslayerConfigured() {
  return !!process.env.COMMSLAYER_API_TOKEN;
}

export async function commslayer<T = unknown>(path: string): Promise<T> {
  for (let attempt = 0; attempt < 4; attempt++) {
    const r = await fetchJson(`${BASE}${path}`, { headers: { Authorization: `Bearer ${process.env.COMMSLAYER_API_TOKEN}`, Accept: "application/json" } });
    if (r.status === 503) {
      // Report is being prepared in the background: wait as asked, then ask again.
      const wait = Math.min(15, Number(r.headers.get("retry-after") ?? 3));
      await new Promise((res) => setTimeout(res, wait * 1000));
      continue;
    }
    if (r.status === 401 || r.status === 403) throw new Error(`Commslayer refused the token (${r.status}). Check that it has the scopes reports:read, conversations:read, messages:read, contacts:read.`);
    if (!r.ok) throw new Error(`Commslayer ${path.split("?")[0]} failed (${r.status})`);
    return r.body as T;
  }
  throw new Error("Commslayer report took too long to prepare. It will be picked up at the next sync.");
}

type Daily = { data: ({ date: string; group?: { id?: number | string; name?: string } } & Record<string, unknown>)[] };

const FIELDS = [
  "conversations", "still_open", "resolutions", "resolution_seconds", "resolution_count", "first_response_seconds", "first_response_count",
  "reply_seconds", "reply_count", "messages_received", "messages_sent", "csat_responses", "csat_rating_sum", "csat_satisfied",
  "ai_automated", "ai_manual", "ai_handovers",
] as const;

/** Commslayer's daily facts (they add up across days), overall and per contact reason. */
export async function syncCommslayer(from: string, to: string) {
  const rows: MetricRow[] = [];
  const push = (metric: string, date: string, value: unknown, dimension = "") => rows.push({ source: "commslayer", metric, date, dimension, value: num(value) });
  const q = `from_date=${from}&to_date=${to}&timezone=Europe/Amsterdam`;

  const [overall, reasons] = await Promise.all([
    commslayer<Daily>(`/reports/daily?${q}&group_by=account`),
    commslayer<Daily>(`/reports/daily?${q}&group_by=contact_reason`),
  ]);
  for (const r of overall.data ?? []) for (const f of FIELDS) push(f, r.date, r[f]);
  for (const r of reasons.data ?? []) {
    const name = r.group?.name || "No reason";
    if (num(r.conversations)) push("reason_conversations", r.date, r.conversations, name);
  }
  const account = await commslayer<{ data: { id: number; name: string } }>("/account");
  return { rows, details: { account_id: account.data?.id, account_name: account.data?.name } };
}
