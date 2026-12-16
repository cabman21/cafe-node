// Shared by the customer pages (index and orders).
import type { OrderDto } from '../types.ts';
import { readJson } from './common.ts';

const TOKEN_KEY = 'customerToken';

/**
 * A random id for this browser, kept in localStorage. There is no login, so this is
 * what ties "my orders" together. It is sent only in the Customer-Token header.
 */
export function customerToken(): string {
  let token = localStorage.getItem(TOKEN_KEY);
  if (!token) {
    // randomUUID needs a secure context (https or localhost); phones on the shop's
    // Wi-Fi reach the server by plain-http IP, so fall back to getRandomValues.
    token =
      typeof crypto.randomUUID === 'function' && window.isSecureContext
        ? crypto.randomUUID()
        : [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
    localStorage.setItem(TOKEN_KEY, token);
  }
  return token;
}

/** All of this browser's orders, newest first. */
export async function fetchMyOrders(): Promise<OrderDto[]> {
  const res = await fetch('/api/orders/mine', { headers: { 'Customer-Token': customerToken() } });
  if (!res.ok) throw new Error('주문 목록을 불러오지 못했습니다.');
  return readJson<OrderDto[]>(res);
}

const SHOP_KEY = 'shopId';

/** The shop this customer last chose, if any. */
export function savedShopId(): string | null {
  return localStorage.getItem(SHOP_KEY);
}

export function saveShopId(id: string): void {
  localStorage.setItem(SHOP_KEY, id);
}

export function forgetShop(): void {
  localStorage.removeItem(SHOP_KEY);
}

// The first version of the page remembered only one order under this key.
localStorage.removeItem('myOrderId');
