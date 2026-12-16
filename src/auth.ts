// Sign-in for shop staff (shop + that shop's PIN) and HQ (HQ PIN): sessions and lockout.
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { HttpError } from './errors.ts';

/** Cookies that carry the sessions. HttpOnly, so page scripts cannot read them. */
export const STAFF_COOKIE = 'staff_session';
export const ADMIN_COOKIE = 'admin_session';

/** A login lasts one long shift; after that the PIN is entered again. */
export const SESSION_MS = 16 * 60 * 60 * 1000;
/** Wrong PINs allowed for one key (e.g. shop + address) before it has to wait. */
const MAX_FAILURES = 5;
const LOCK_MS = 5 * 60 * 1000;

/**
 * Sessions in memory: a random id -> what it may do. After a server restart everyone
 * enters their PIN again.
 */
export function createSessions<T>(now: () => number = Date.now) {
  const sessions = new Map<string, { data: T; expires: number }>();
  return {
    create(data: T): string {
      for (const [id, s] of sessions) if (s.expires <= now()) sessions.delete(id);
      const id = randomBytes(32).toString('base64url');
      sessions.set(id, { data, expires: now() + SESSION_MS });
      return id;
    },
    get(id: string | undefined): T | undefined {
      const s = id ? sessions.get(id) : undefined;
      if (!s) return undefined;
      if (s.expires <= now()) {
        sessions.delete(id ?? '');
        return undefined;
      }
      return s.data;
    },
    delete(id: string | undefined): void {
      if (id) sessions.delete(id);
    },
    /** Ends every session that matches, e.g. all of a shop's when HQ changes its PIN. */
    deleteWhere(match: (data: T) => boolean): void {
      for (const [id, s] of sessions) if (match(s.data)) sessions.delete(id);
    },
  };
}

/** Slows down PIN guessing: after MAX_FAILURES wrong tries a key is locked for LOCK_MS. */
export function createLockout(now: () => number = Date.now) {
  const failures = new Map<string, { count: number; lockedUntil: number }>();
  return {
    /** Throws 429 if this key is locked. */
    check(key: string): void {
      const f = failures.get(key);
      if (f && f.lockedUntil > now()) {
        const minutes = Math.ceil((f.lockedUntil - now()) / 60_000);
        throw new HttpError(429, `PIN을 여러 번 틀렸습니다. ${minutes}분 뒤에 다시 시도해 주세요.`);
      }
    },
    fail(key: string): void {
      const f = failures.get(key);
      const lockOver = f !== undefined && f.lockedUntil !== 0; // locked before, and that lock has ended
      const count = (lockOver ? 0 : (f?.count ?? 0)) + 1;
      failures.set(key, { count, lockedUntil: count >= MAX_FAILURES ? now() + LOCK_MS : 0 });
    },
    clear(key: string): void {
      failures.delete(key);
    },
  };
}

const digest = (s: string): Buffer => createHash('sha256').update(s).digest();

/** Compares a typed PIN with the expected one in constant time. */
export function samePin(given: unknown, expected: string): boolean {
  return typeof given === 'string' && timingSafeEqual(digest(given), digest(expected));
}

/** Reads one cookie from a Cookie header. */
export function readCookie(header: string | undefined, name: string): string | undefined {
  for (const part of header?.split(';') ?? []) {
    const eq = part.indexOf('=');
    if (eq > 0 && part.slice(0, eq).trim() === name) return decodeURIComponent(part.slice(eq + 1).trim());
  }
  return undefined;
}
