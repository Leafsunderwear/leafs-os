import "server-only";
import { fetchJson, num, type MetricRow } from "./types";

const BASE = "https://a.klaviyo.com/api";
const REVISION = "2026-10-15";

export function klaviyoConfigured() {
  return !!process.env.KLAVIYO_API_KEY;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function call(path: string, init: { method?: string; body?: unknown } = {}, attempt = 0): Promise<{ data: unknown; links?: { next?: string | null } }> {
  const r = await fetchJson(`${BASE}${path}`, {
    method: init.method ?? "GET",
    headers: {
      Authorization: `Klaviyo-API-Key ${process.env.KLAVIYO_API_KEY}`,
      revision: REVISION,
      accept: "application/vnd.api+json",
      "content-type": "application/vnd.api+json",
    },
    body: init.body ? JSON.stringify(init.body) : undefined,
  });
  // Rate limited: wait as long as Klaviyo asks (capped) and try again, up to 4 times.
  if (r.status === 429 && attempt < 4) {
    const wait = Math.min(Number(r.headers.get("retry-after")) || 2 ** attempt * 2, 20);
    await sleep(wait * 1000);
    return call(path, init, attempt + 1);
  }
  if (!r.ok) throw new Error(`Klaviyo ${path} failed (${r.status}): ${JSON.stringify(r.body).slice(0, 300)}`);
  return r.body as { data: unknown; links?: { next?: string | null } };
}

/** Follows Klaviyo's cursor links so lists of metrics, flows or lists are complete. */
async function all<T>(path: string, maxPages = 20): Promise<T[]> {
  const out: T[] = [];
  let next: string | null | undefined = path;
  for (let i = 0; next && i < maxPages; i++) {
    const res = await call(next.startsWith(BASE) ? next.slice(BASE.length) : next);
    out.push(...(res.data as T[]));
    next = res.links?.next;
  }
  return out;
}

type Agg = { data: { attributes: { dates: string[]; data: { dimensions: string[]; measurements: Record<string, number[]> }[] } } };

async function aggregate(metricId: string, from: string, to: string, by?: string[]) {
  const end = new Date(`${to}T12:00:00Z`);
  end.setUTCDate(end.getUTCDate() + 1);
  const body = {
    data: {
      type: "metric-aggregate",
      attributes: {
        metric_id: metricId,
        measurements: ["sum_value", "count"],
        interval: "day",
        timezone: "Europe/Amsterdam",
        filter: [`greater-or-equal(datetime,${from}T00:00:00)`, `less-than(datetime,${end.toISOString().slice(0, 10)}T00:00:00)`],
        ...(by ? { by } : {}),
        page_size: 500,
      },
    },
  };
  return (await call("/metric-aggregates", { method: "POST", body })) as unknown as Agg;
}

/**
 * Klaviyo: total "Placed Order" revenue, the part attributed to email/SMS per channel and per flow,
 * and the size of each list. Attribution follows Klaviyo's own attribution settings.
 */
export async function syncKlaviyo(from: string, to: string) {
  const rows: MetricRow[] = [];
  const push = (metric: string, date: string, value: unknown, dimension = "") => rows.push({ source: "klaviyo", metric, date, dimension, value: num(value) });

  // /metrics can only be filtered on integration fields, so list them and pick "Placed Order" by name.
  const metrics = (await all<{ id: string; attributes: { name: string; integration?: { name?: string } } }>("/metrics")).filter((m) => m.attributes.name === "Placed Order");
  const placed = metrics.find((m) => /shopify/i.test(m.attributes.integration?.name ?? "")) ?? metrics[0];
  if (!placed) throw new Error('No "Placed Order" metric in Klaviyo. Is the Shopify integration connected in Klaviyo?');

  const flowName = new Map((await all<{ id: string; attributes: { name: string } }>("/flows?fields[flow]=name")).map((f) => [f.id, f.attributes.name]));

  const [total, byChannel, byFlow] = await Promise.all([
    aggregate(placed.id, from, to),
    aggregate(placed.id, from, to, ["$attributed_channel"]),
    aggregate(placed.id, from, to, ["$attributed_flow"]),
  ]);
  const each = (a: Agg, fn: (date: string, dims: string[], m: Record<string, number>) => void) => {
    const dates = a.data.attributes.dates.map((d) => d.slice(0, 10));
    for (const row of a.data.attributes.data) dates.forEach((d, i) => fn(d, row.dimensions, { sum_value: row.measurements.sum_value?.[i] ?? 0, count: row.measurements.count?.[i] ?? 0 }));
  };
  each(total, (d, _x, m) => { push("placed_order_value", d, m.sum_value); push("placed_orders", d, m.count); });
  each(byChannel, (d, dims, m) => {
    const ch = (dims[0] ?? "").toLowerCase();
    if (!ch || ch === "none" || ch === "(none)") return;
    push("attributed_value", d, m.sum_value, ch);
    push("attributed_orders", d, m.count, ch);
  });
  each(byFlow, (d, dims, m) => {
    const id = dims[0];
    if (!id || id === "none" || id === "(none)") return;
    if (m.sum_value) push("flow_value", d, m.sum_value, flowName.get(id) ?? id);
  });

  // List sizes (snapshot for today).
  const lists = await all<{ id: string; attributes: { name: string } }>("/lists?fields[list]=name");
  // profile_count has a strict rate limit (about 1 per second), so go slowly and never let list sizes fail the sync.
  let listErrors = 0;
  for (const l of lists.slice(0, 15)) {
    try {
      const one = await call(`/lists/${l.id}?additional-fields[list]=profile_count&fields[list]=name,profile_count`);
      push("list_profiles", to, (one.data as { attributes: { profile_count?: number } }).attributes.profile_count ?? 0, l.attributes.name);
    } catch {
      listErrors++;
    }
    await sleep(1100);
  }

  return { rows, details: { placed_order_metric: placed.id, lists: lists.length, list_errors: listErrors } };
}
