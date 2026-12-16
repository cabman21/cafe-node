// Helpers shared by all pages (customer and staff).
import type { ErrorBody, OrderDto, OrderEvent, OrderType } from '../types.ts';

export const won = (n: number): string => n.toLocaleString('ko-KR') + '원';

/** A menu's photo, or a "사진 준비중" picture for a new menu without one yet. */
export const photo = (url: string): string => url || '/menus/placeholder.svg';

/** Pickup number as called out at the counter: 7 -> "007". */
export const pickupNo = (n: number): string => String(n).padStart(3, '0');

export { ORDER_TYPE_LABEL, STATUS_LABEL } from '../labels.ts';

export { optionText } from '../options.ts';

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** Escapes text before it goes into innerHTML. */
export const esc = (s: string | number): string => String(s).replace(/[&<>"']/g, (c) => ESCAPES[c] ?? c);

export const time = (iso: string): string =>
  new Date(iso).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });

/** The element with this id. Throws if the page has none, so a typo fails loudly. */
export function byId<T extends HTMLElement = HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`#${id} 요소가 페이지에 없습니다.`);
  return el as T;
}

let toastTimer: ReturnType<typeof setTimeout> | undefined;

export function toast(message: string): void {
  const t = byId('toast');
  t.textContent = message;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 3000);
}

/** Reads a JSON response body as the given type (the server's types, shared with this code). */
export async function readJson<T>(res: Response): Promise<T> {
  return (await res.json()) as T;
}

/** The server's error message for a failed response, or the fallback. */
export async function errorMessage(res: Response, fallback: string): Promise<string> {
  try {
    return (await readJson<Partial<ErrorBody>>(res)).message ?? fallback;
  } catch {
    return fallback;
  }
}

export function messageOf(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

/** Calls handler with the order each time the live stream sends this kind of event. */
export function onOrderEvent(
  es: EventSource,
  type: OrderEvent['type'],
  handler: (order: OrderDto) => void,
): void {
  es.addEventListener(type, (e) => handler(JSON.parse((e as MessageEvent<string>).data) as OrderDto));
}
