import { fmt } from "@/lib/format";

const W = 900;
const H = 220;
const PAD = { l: 64, r: 12, t: 12, b: 26 };

function scale(values: number[]) {
  const max = Math.max(0, ...values);
  const min = Math.min(0, ...values);
  const span = max - min || 1;
  const step = niceStep(span / 4);
  const top = Math.ceil(max / step) * step;
  const bottom = Math.floor(min / step) * step;
  const ticks: number[] = [];
  for (let v = bottom; v <= top + step / 2; v += step) ticks.push(Math.round(v * 100) / 100);
  const y = (v: number) => PAD.t + (H - PAD.t - PAD.b) * (1 - (v - bottom) / (top - bottom || 1));
  return { y, ticks };
}
function niceStep(raw: number) {
  const p = 10 ** Math.floor(Math.log10(Math.max(raw, 1e-9)));
  const n = raw / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
}
const label = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

/** Daily result: bars above zero in the brand green, below zero in red; zero line emphasised. */
export function DivergingBars({ data, name }: { data: { date: string; value: number }[]; name: string }) {
  if (!data.length) return null;
  const { y, ticks } = scale(data.map((d) => d.value));
  const band = (W - PAD.l - PAD.r) / data.length;
  const bw = Math.max(2, Math.min(18, band - 2));
  const every = Math.ceil(data.length / 6);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`${name} per day`}>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} stroke="var(--border)" strokeWidth={t === 0 ? 1.5 : 1} />
          <text x={PAD.l - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill="var(--text-secondary)">{fmt(t, "eur", true)}</text>
        </g>
      ))}
      {data.map((d, i) => {
        const x = PAD.l + i * band + (band - bw) / 2;
        const y0 = y(0), y1 = y(d.value);
        return (
          <g key={d.date}>
            <rect x={x} y={Math.min(y0, y1)} width={bw} height={Math.max(1, Math.abs(y1 - y0))} rx={2}
              fill={d.value >= 0 ? "var(--chart-1)" : "var(--danger)"}><title>{`${label(d.date)}: ${fmt(d.value, "eur")}`}</title></rect>
            {i % every === 0 && <text x={x + bw / 2} y={H - 8} textAnchor="middle" fontSize="11" fill="var(--text-secondary)">{label(d.date)}</text>}
          </g>
        );
      })}
    </svg>
  );
}

/** Balance over time (line), with a red zero line when the balance could go below zero. */
export function BalanceLine({ data, name }: { data: { date: string; value: number }[]; name: string }) {
  if (data.length < 2) return null;
  const { y, ticks } = scale(data.map((d) => d.value));
  const x = (i: number) => PAD.l + (i / (data.length - 1)) * (W - PAD.l - PAD.r);
  const path = data.map((d, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(d.value).toFixed(1)}`).join(" ");
  const every = Math.ceil(data.length / 7);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={name}>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} stroke={t === 0 ? "var(--danger)" : "var(--border)"} strokeWidth={1} strokeDasharray={t === 0 ? "4 3" : undefined} />
          <text x={PAD.l - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill="var(--text-secondary)">{fmt(t, "eur", true)}</text>
        </g>
      ))}
      <path d={path} fill="none" stroke="var(--chart-1)" strokeWidth={2} />
      {data.map((d, i) => (
        <g key={d.date}>
          <circle cx={x(i)} cy={y(d.value)} r={4} fill={d.value < 0 ? "var(--danger)" : "var(--chart-1)"} stroke="var(--bg)" strokeWidth={2}><title>{`${label(d.date)}: ${fmt(d.value, "eur")}`}</title></circle>
          {i % every === 0 && <text x={x(i)} y={H - 8} textAnchor="middle" fontSize="11" fill="var(--text-secondary)">{label(d.date)}</text>}
        </g>
      ))}
    </svg>
  );
}
