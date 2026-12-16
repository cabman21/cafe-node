// Shared by the HQ page's tabs: HQ API calls and the login form.
import { byId } from './common.ts';

/** Thrown when the HQ session has ended; the login form is already showing. */
export class SignedOut extends Error {}

let onSignedOut: () => void = () => {};

export function whenSignedOut(handler: () => void): void {
  onSignedOut = handler;
}

/** Calls an HQ API. A 401 (session ended) shows the login form again. */
export async function adminFetch(url: string, init?: RequestInit): Promise<Response> {
  const res = await fetch(url, init);
  if (res.status === 401) {
    onSignedOut();
    throw new SignedOut();
  }
  return res;
}

/** A JSON request to an HQ API. */
export function adminSend(url: string, method: string, body?: unknown): Promise<Response> {
  return adminFetch(url, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

/** Shows the error unless it is a sign-out (which already shows the login form). */
export function report(e: unknown, fallback: string, show: (msg: string) => void): void {
  if (e instanceof SignedOut) return;
  show(e instanceof Error && e.message ? e.message : fallback);
}

export const input = <T extends HTMLElement = HTMLInputElement>(form: HTMLFormElement, name: string): T =>
  form.elements.namedItem(name) as unknown as T;

export { byId };
