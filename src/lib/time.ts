/** Time helpers. LEAFS works in Europe/Amsterdam; the database stores UTC. */
export const TZ = "Europe/Amsterdam";

const partsFmt = new Intl.DateTimeFormat("en-GB", {
  timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

/** Local calendar date (YYYY-MM-DD) and minutes since local midnight of an instant. */
export function localParts(iso: string | Date) {
  const p = Object.fromEntries(partsFmt.formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, minutes: Number(p.hour) * 60 + Number(p.minute) };
}

export const localDate = (iso: string | Date = new Date()) => localParts(iso).date;

/** The UTC instant of a local Amsterdam date + time ("2026-12-05", "09:30"). Handles DST. */
export function zonedToUtc(date: string, time = "00:00"): Date {
  const guess = new Date(`${date}T${time}:00Z`);
  for (let i = 0; i < 2; i++) {
    const p = localParts(guess);
    const want = Date.parse(`${date}T${time}:00Z`);
    const got = Date.parse(`${p.date}T${String(Math.floor(p.minutes / 60)).padStart(2, "0")}:${String(p.minutes % 60).padStart(2, "0")}:00Z`);
    guess.setTime(guess.getTime() + (want - got));
  }
  return guess;
}

export function addDays(date: string, n: number) {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Monday of the week containing `date`. */
export function startOfWeek(date: string) {
  const day = new Date(`${date}T12:00:00Z`).getUTCDay(); // 0 = Sunday
  return addDays(date, day === 0 ? -6 : 1 - day);
}

export const startOfMonth = (date: string) => `${date.slice(0, 7)}-01`;

export function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });
}

export function formatDay(date: string, opts: Intl.DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "short" }) {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("en-GB", { timeZone: "UTC", ...opts });
}
