// Display helpers: money, counts, pickup numbers and Korea-time dates.

export const BRAND = process.env.NEXT_PUBLIC_BRAND_NAME ?? "COFFEE NODE";

export const won = (n: number): string => n.toLocaleString("ko-KR") + "원";
export const count = (n: number): string => n.toLocaleString("ko-KR");
export const pct = (part: number, whole: number): string => (whole ? `${Math.round((part / whole) * 100)}%` : "-");

/** Pickup number as called out at the counter: 7 -> "007". */
export const pickupNo = (n: number): string => String(n).padStart(3, "0");

/** A menu's photo, or the "사진 준비중" picture for a menu without one yet. */
export const photo = (url: string): string => url || "/menus/placeholder.svg";

export const time = (iso: string): string =>
  new Date(iso).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" });

const dayFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Seoul",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Today in Korea time, "YYYY-MM-DD" (the server counts business days the same way). */
export const todayKst = (): string => dayFormat.format(new Date());

/** The date `days` after (or before) `date`. */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export const weekday = (date: string): string => "일월화수목금토"[new Date(`${date}T00:00:00Z`).getUTCDay()] ?? "";

/** "12월 3일(수)" */
export const dayText = (d: string): string => `${Number(d.slice(5, 7))}월 ${Number(d.slice(8, 10))}일(${weekday(d)})`;

/** "12월 1일(월) ~ 12월 7일(일)", or one day with the year. */
export function periodText(from: string, to: string): string {
  return from === to ? `${from.slice(0, 4)}년 ${dayText(from)}` : `${dayText(from)} ~ ${dayText(to)}`;
}

/** Short won for chart axes: 15,000 -> "1.5만", 1,200,000 -> "120만". */
export function axisWon(n: number): string {
  if (n === 0) return "0";
  if (n >= 10_000) return `${(n / 10_000).toLocaleString("ko-KR", { maximumFractionDigits: 1 })}만`;
  return count(n);
}

/** "12월 3일(수) 오후 2:05", Korea time. */
export function dateTime(iso: string): string {
  const d = new Date(iso);
  const date = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
  const t = d.toLocaleTimeString("ko-KR", { timeZone: "Asia/Seoul", hour: "numeric", minute: "2-digit" });
  return `${dayText(date)} ${t}`;
}
