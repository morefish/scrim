// Dates and times as the visitor reads them. Everything here uses the visitor's own time zone.

const pad = (n: number) => String(n).padStart(2, '0');

/** A local calendar day as "2026-12-06". */
export const dayKey = (d: Date | string): string => {
  const x = new Date(d);
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`;
};

export const addDays = (d: Date, n: number): Date => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};

/** The schedule's day buttons, as days from today: yesterday to three days ahead. */
export const DAY_OFFSETS = [-1, 0, 1, 2, 3];

/** Local midnight to the next local midnight for a day key. */
export function dayRange(key: string): { from: Date; to: Date } {
  const [y, m, d] = key.split('-').map(Number);
  return { from: new Date(y, m - 1, d), to: new Date(y, m - 1, d + 1) };
}

export const fmtTime = (t: Date | string | number): string => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

export function dayName(t: Date | string, now: Date): string {
  const k = dayKey(t);
  if (k === dayKey(now)) return 'Today';
  if (k === dayKey(addDays(now, 1))) return 'Tomorrow';
  if (k === dayKey(addDays(now, -1))) return 'Yesterday';
  return new Date(t).toLocaleDateString([], { weekday: 'long' });
}

/** A heading over a day of matches: "Today", "Tomorrow", "Yesterday", or "Mon, Dec 14" ("Mon, Dec 14, 2025" in another year). */
export function dayHeading(t: Date | string, now: Date): string {
  const k = dayKey(t);
  if (k === dayKey(now)) return 'Today';
  if (k === dayKey(addDays(now, 1))) return 'Tomorrow';
  if (k === dayKey(addDays(now, -1))) return 'Yesterday';
  const d = new Date(t);
  return d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', ...(d.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }) });
}

/** "Today", "Tomorrow", "Friday" for the days around now. Further away, the date: "Jan 15". */
export function dayOrDate(t: Date | string, now: Date): string {
  const days = Math.abs(new Date(t).getTime() - now.getTime()) / 86_400_000;
  return days < 6 ? dayName(t, now) : new Date(t).toLocaleDateString([], { month: 'short', day: 'numeric' });
}

/** A short date for a narrow column: "Dec 4" in the current year, "Dec 2025" in another one. */
export function shortDate(t: Date | string, now: Date): string {
  const d = new Date(t);
  return d.getFullYear() === now.getFullYear()
    ? d.toLocaleDateString([], { month: 'short', day: 'numeric' })
    : d.toLocaleDateString([], { month: 'short', year: 'numeric' });
}

/** "in 25m", "in 3h 10m", "in 4 days". A start time that has passed reads "Starting soon". */
export function until(t: Date | string, now: Date): string {
  const mins = Math.round((new Date(t).getTime() - now.getTime()) / 60_000);
  if (mins <= 0) return 'Starting soon';
  const h = Math.floor(mins / 60);
  return h >= 48 ? `in ${Math.floor(h / 24)} days` : h ? `in ${h}h ${mins % 60}m` : `in ${mins}m`;
}

/** "Dec 4 – 8", or "Nov 28 – Dec 6" across months, or "Dec 4" for one day. */
export function dateSpan(a: string, b: string): string {
  const o = { month: 'short', day: 'numeric' } as const;
  const x = new Date(a);
  const y = new Date(b);
  if (x.toDateString() === y.toDateString()) return x.toLocaleDateString([], o);
  return x.getMonth() === y.getMonth() && x.getFullYear() === y.getFullYear()
    ? `${x.toLocaleDateString([], o)} – ${y.getDate()}`
    : `${x.toLocaleDateString([], o)} – ${y.toLocaleDateString([], o)}`;
}

/** A clock time in two parts, "8:00" and "PM", so the letters can be small. Where the clock has 24 hours there are no letters. */
export function clockParts(t: Date | string): { time: string; half: string } {
  const parts = new Intl.DateTimeFormat([], { hour: 'numeric', minute: '2-digit' }).formatToParts(new Date(t));
  const half = parts.find((p) => p.type === 'dayPeriod')?.value ?? '';
  return { time: parts.filter((p) => p.type !== 'dayPeriod').map((p) => p.value).join('').trim(), half };
}
