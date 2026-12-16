// The customer's cart, kept in localStorage so a refresh or a closed tab does not lose it.
import type { OptionPicks } from '../types.ts';

export interface CartLine {
  /** Same menu with the same options = same key, so adding it again raises the quantity. */
  key: string;
  menuId: number;
  picks: OptionPicks;
  quantity: number;
}

const STORAGE_KEY = 'cart:v1';

export function lineKey(menuId: number, picks: OptionPicks): string {
  const sorted = Object.keys(picks)
    .sort()
    .map((group) => [group, [...(picks[group] ?? [])].sort()]);
  return `${menuId}:${JSON.stringify(sorted)}`;
}

function isLine(x: unknown): x is CartLine {
  if (typeof x !== 'object' || x === null) return false;
  const l = x as Record<string, unknown>;
  return (
    typeof l.key === 'string' &&
    typeof l.menuId === 'number' &&
    typeof l.quantity === 'number' &&
    typeof l.picks === 'object' &&
    l.picks !== null
  );
}

export function loadCart(): CartLine[] {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    return Array.isArray(data) ? data.filter(isLine) : [];
  } catch {
    return [];
  }
}

export function saveCart(lines: readonly CartLine[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(lines));
}
