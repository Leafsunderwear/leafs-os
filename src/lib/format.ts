export type Fmt = "eur" | "int" | "pct" | "duration" | "decimal" | "times";

const eur0 = new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const eur2 = new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const int = new Intl.NumberFormat("nl-NL", { maximumFractionDigits: 0 });

export function fmt(v: number | null | undefined, f: Fmt, compact = false): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return "—";
  switch (f) {
    case "eur": return compact && Math.abs(v) >= 10_000 ? `€${(v / 1000).toFixed(1).replace(".", ",")}k` : Math.abs(v) >= 1000 ? eur0.format(v) : eur2.format(v);
    case "int": return compact && Math.abs(v) >= 10_000 ? `${(v / 1000).toFixed(1).replace(".", ",")}k` : int.format(v);
    case "pct": return `${(v * 100).toFixed(Math.abs(v) < 0.1 ? 2 : 1).replace(".", ",")}%`;
    case "decimal": return v.toFixed(2).replace(".", ",");
    case "times": return `${v.toFixed(2).replace(".", ",")}×`;
    case "duration": {
      const m = Math.round(v / 60);
      if (m < 60) return `${m} min`;
      const h = Math.floor(m / 60);
      return h < 48 ? `${h}h ${m % 60}m` : `${Math.round(h / 24)} days`;
    }
  }
}

/** Change between periods: relative for amounts, in percentage points for rates. */
export function change(cur: number | null, prev: number | null, f: Fmt): { text: string; up: boolean; flat: boolean } | null {
  if (cur === null || prev === null || !Number.isFinite(cur) || !Number.isFinite(prev)) return null;
  if (f === "pct") {
    const pp = (cur - prev) * 100;
    const flat = Math.abs(pp) < 0.05;
    return { text: flat ? "0,0 pp" : `${pp >= 0 ? "+" : ""}${pp.toFixed(1).replace(".", ",")} pp`, up: pp >= 0, flat };
  }
  if (!prev) return null;
  const r = (cur - prev) / Math.abs(prev);
  const flat = Math.abs(r) < 0.005;
  return { text: flat ? "0%" : `${r >= 0 ? "+" : ""}${(r * 100).toFixed(0)}%`, up: r >= 0, flat };
}
