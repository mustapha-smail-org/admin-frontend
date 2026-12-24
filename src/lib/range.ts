// Client-safe date ranges for Audience. Days are Paris days, written "YYYY-MM-DD", both ends included.
export type Range = { from: string; to: string };
export const MAX_DAYS = 366;
export const GSC_DELAY = 2; // Search Console publishes about 2 days late

export function paris(now = new Date()): { date: string; hour: number; weekday: number } {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23",
  }).formatToParts(now).map((x) => [x.type, x.value]));
  const date = `${p.year}-${p.month}-${p.day}`;
  return { date, hour: Number(p.hour), weekday: utc(date).getUTCDay() };
}

const utc = (day: string) => new Date(`${day}T00:00:00Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);
export const addDays = (day: string, n: number) => iso(new Date(utc(day).getTime() + n * 86_400_000));
export const dayCount = (r: Range) => Math.round((utc(r.to).getTime() - utc(r.from).getTime()) / 86_400_000) + 1;
export const isDay = (v: unknown): v is string => {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = utc(v);
  return !Number.isNaN(d.getTime()) && iso(d) === v;
};
const lastDays = (n: number, to: string): Range => ({ from: addDays(to, 1 - n), to });
export const previous = (r: Range): Range => lastDays(dayCount(r), addDays(r.from, -1));

const monthStart = (day: string) => `${day.slice(0, 7)}-01`;
const monthEnd = (day: string) => addDays(monthStart(addDays(monthStart(day), 31)), -1);
const isWholeMonth = (r: Range) => r.from === monthStart(r.from) && r.to === monthEnd(r.from);

export type PresetRange = Range & { key: string; group: string; label: string };
export function presets(today: string): PresetRange[] {
  const monday = addDays(today, -((utc(today).getUTCDay() + 6) % 7));
  const lastMonth = addDays(monthStart(today), -1);
  const list: [string, string, string, Range][] = [
    ["Jours", "today", "Aujourd’hui", lastDays(1, today)],
    ["Jours", "yesterday", "Hier", lastDays(1, addDays(today, -1))],
    ["Jours", "before", "Avant-hier", lastDays(1, addDays(today, -2))],
    ["Durées", "7", "7 derniers jours", lastDays(7, today)],
    ["Durées", "28", "28 derniers jours", lastDays(28, today)],
    ["Durées", "90", "90 derniers jours", lastDays(90, today)],
    ["Durées", "365", "12 derniers mois", lastDays(365, today)],
    ["Calendrier", "week", "Cette semaine", { from: monday, to: today }],
    ["Calendrier", "lastweek", "Semaine dernière", lastDays(7, addDays(monday, -1))],
    ["Calendrier", "month", "Ce mois-ci", { from: monthStart(today), to: today }],
    ["Calendrier", "lastmonth", "Mois dernier", { from: monthStart(lastMonth), to: lastMonth }],
    ["Calendrier", "year", "Cette année", { from: `${today.slice(0, 4)}-01-01`, to: today }],
  ];
  return list.map(([group, key, label, r]) => ({ group, key, label, ...r }));
}

// Why a typed range is refused, or undefined when it is fine. The server applies it too.
export function rangeError(r: { from?: unknown; to?: unknown }, today: string): string | undefined {
  if (!isDay(r.from) || !isDay(r.to)) return "Choisissez les deux dates.";
  if (r.from > r.to) return "La date de début est après la date de fin.";
  if (r.to > today) return "La fin ne peut pas dépasser aujourd’hui.";
  if (dayCount({ from: r.from, to: r.to }) > MAX_DAYS) return "12 mois au plus.";
  if (r.from < addDays(today, -3 * 365)) return "3 ans en arrière au plus.";
  return undefined;
}

// ?p=<preset> or ?from=&to=; anything else is the last 28 days.
export function parseRange(q: { p?: unknown; from?: unknown; to?: unknown }, today: string): Range {
  const all = presets(today);
  const { from, to } = all.find((p) => p.key === q.p) ?? (rangeError(q, today) ? all.find((p) => p.key === "28")! : (q as Range));
  return { from, to };
}
export const presetFor = (r: Range, today: string) => presets(today).find((p) => p.from === r.from && p.to === r.to);

export function rangeQuery(r: Range, today: string): string {
  const p = presetFor(r, today);
  return p ? `p=${p.key}` : `from=${r.from}&to=${r.to}`;
}

export function shift(r: Range, dir: 1 | -1, today: string): Range {
  let next: Range;
  if (isWholeMonth(r)) {
    const start = dir === 1 ? addDays(r.to, 1) : monthStart(addDays(r.from, -1));
    next = { from: start, to: monthEnd(start) };
  } else {
    const n = dayCount(r) * dir;
    next = { from: addDays(r.from, n), to: addDays(r.to, n) };
  }
  if (next.to <= today) return next;
  return isWholeMonth(r) ? { from: monthStart(today), to: today } : lastDays(dayCount(r), today);
}

// Twice as wide around the same middle, inside the limits.
export function zoomOut(r: Range, today: string): Range {
  const n = dayCount(r), side = Math.ceil(n / 2);
  const to = addDays(r.to, side) > today ? today : addDays(r.to, side);
  return lastDays(Math.min(MAX_DAYS, n + 2 * side), to);
}

export type Detail = "hour" | "day" | "week";
export function detailOf(r: Range): Detail {
  const n = dayCount(r);
  if (n <= 2) return "hour";
  return n <= 92 ? "day" : "week";
}

// The part Search Console already published; undefined when there is none yet.
export function published(r: Range, today: string): Range | undefined {
  const last = addDays(today, -GSC_DELAY);
  if (r.from > last) return undefined;
  return { from: r.from, to: r.to > last ? last : r.to };
}

const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", ...o });
const SHORT = fmt({ day: "numeric", month: "short" }), LONG = fmt({ day: "numeric", month: "short", year: "numeric" });
const NAMED = fmt({ weekday: "short", day: "numeric", month: "short" });
export const shortDay = (day: string) => SHORT.format(utc(day));
export function spanText(r: Range): string {
  if (r.from === r.to) return LONG.format(utc(r.from));
  return `${(r.from.slice(0, 4) === r.to.slice(0, 4) ? SHORT : LONG).format(utc(r.from))} – ${LONG.format(utc(r.to))}`;
}

// at: a day, or "YYYY-MM-DDTHH" for an hour.
export type Sample = { at: string; value: number; prev?: number };
export type Point = Range & { value: number; prev?: number; label: string; tick: string };
export function toPoints(samples: Sample[], detail: Detail): Point[] {
  if (detail !== "week") {
    return samples.map(({ at, value, prev }) => {
      const day = at.slice(0, 10), hour = at.length > 10 ? `${Number(at.slice(11))} h` : undefined;
      return { from: day, to: day, value, prev, label: hour ? `${shortDay(day)}, ${hour}` : NAMED.format(utc(day)), tick: hour ?? shortDay(day) };
    });
  }
  // Average per day: a sum of daily visitors would count the same person several times.
  const out: Point[] = [];
  for (let i = 0; i < samples.length; i += 7) {
    const w = samples.slice(i, i + 7), avg = (k: "value" | "prev") => w.reduce((s, x) => s + (x[k] ?? 0), 0) / w.length;
    const span = { from: w[0].at, to: w[w.length - 1].at };
    out.push({ ...span, value: avg("value"), prev: w[0].prev === undefined ? undefined : avg("prev"), label: spanText(span), tick: shortDay(span.from) });
  }
  return out;
}
