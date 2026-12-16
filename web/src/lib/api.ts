// Calls to the cafe API (same site: /api/...). The session is an httpOnly cookie the
// server sets at login; a 401 means it ended, and the page goes back to the login form.
import type { ErrorBody } from "@shared/types.ts";

/** Thrown when the session has ended; the login page is already on its way. */
export class SignedOut extends Error {}

let onSignedOut: () => void = () => {};

/** What to do on a 401 (the staff and HQ layouts send the user to their login page). */
export function whenSignedOut(handler: () => void): void {
  onSignedOut = handler;
}

/** The server's error message for a failed response, or the fallback. */
export async function errorMessage(res: Response, fallback: string): Promise<string> {
  try {
    return ((await res.json()) as Partial<ErrorBody>).message ?? fallback;
  } catch {
    return fallback;
  }
}

/** Calls the API; a 401 signs out. Other errors are left to the caller (res.ok). */
export async function call(url: string, init?: RequestInit): Promise<Response> {
  const res = await fetch(url, init);
  if (res.status === 401) {
    onSignedOut();
    throw new SignedOut();
  }
  return res;
}

/** A JSON request whose JSON answer is returned; a failed one throws the server's message. */
export async function send<T>(url: string, method: string, body?: unknown, failure = "요청을 처리하지 못했습니다."): Promise<T> {
  const res = await call(url, {
    method,
    headers: body === undefined ? {} : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) throw new Error(await errorMessage(res, failure));
  return (await res.json()) as T;
}

/** GET as JSON. */
export const get = <T>(url: string, failure?: string): Promise<T> => send<T>(url, "GET", undefined, failure);

/** The message to show for an error, or nothing for a sign-out (the login page shows instead). */
export function messageOf(e: unknown, fallback: string): string | undefined {
  if (e instanceof SignedOut) return undefined;
  return e instanceof Error && e.message ? e.message : fallback;
}
