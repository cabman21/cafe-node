// Korea time, which business days, pickup numbers and sales reports are counted in.

export const TIME_ZONE = 'Asia/Seoul';

const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' });

/** The business day (영업일) of a moment, "YYYY-MM-DD" in Korea time. */
export const businessDate = (date: Date): string => dayFormat.format(date);

/** Hour 0-23 in Korea time. Korea has no daylight saving time, so UTC+9 always. */
export const seoulHour = (date: Date): number => (date.getUTCHours() + 9) % 24;

/** "YYYY-MM-DD" that is a real calendar date. */
export function isDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(value);
}

/** Every date from `from` to `to`, both included. */
export function datesBetween(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = new Date(`${from}T00:00:00Z`); d.toISOString().slice(0, 10) <= to; d.setUTCDate(d.getUTCDate() + 1)) {
    out.push(d.toISOString().slice(0, 10));
  }
  return out;
}

/** Days from `from` to `to`, both included (1 for the same day). */
export const daySpan = (from: string, to: string): number =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;
