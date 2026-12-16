"use client";
// The customer's side: no login, so a random token in localStorage ties "my orders" together.
// Also the chosen shop and the cart, kept in localStorage so a refresh loses nothing.
import { atom, useAtom } from "jotai";
import { useEffect } from "react";
import type { Menu, OptionPicks, OrderDto } from "@shared/types.ts";
import { OptionError, resolveOptions } from "@shared/options.ts";

const TOKEN_KEY = "customerToken";
const SHOP_KEY = "shopId";
const CART_KEY = "cart:v1";

/** Most of one menu with the same options in a cart. */
export const MAX_QUANTITY = 20;

export function customerToken(): string {
  let token = localStorage.getItem(TOKEN_KEY);
  if (!token) {
    // randomUUID needs a secure context; phones on the shop's Wi-Fi may use plain http.
    token =
      typeof crypto.randomUUID === "function" && window.isSecureContext
        ? crypto.randomUUID()
        : [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("");
    localStorage.setItem(TOKEN_KEY, token);
  }
  return token;
}

/** Headers for the customer API calls. */
export const customerHeaders = (json = false): Record<string, string> => ({
  "Customer-Token": customerToken(),
  ...(json ? { "Content-Type": "application/json" } : {}),
});

/** This browser's orders, newest first. */
export async function fetchMyOrders(): Promise<OrderDto[]> {
  const res = await fetch("/api/orders/mine", { headers: customerHeaders() });
  if (!res.ok) throw new Error("주문 목록을 불러오지 못했습니다.");
  return (await res.json()) as OrderDto[];
}

export const savedShopId = (): string | null => localStorage.getItem(SHOP_KEY);
export const saveShopId = (id: string): void => localStorage.setItem(SHOP_KEY, id);
export const forgetShop = (): void => localStorage.removeItem(SHOP_KEY);

/** The shop to order from: ?shop=… in the link (a QR code on the table), else the last one. */
export function currentShopId(): string | null {
  return new URLSearchParams(window.location.search).get("shop") ?? savedShopId();
}

/** "/?shop=gangnam" */
export const shopHome = (id?: string | null): string => (id ? `/?shop=${encodeURIComponent(id)}` : "/");

// ---------------------------------------------------------------- cart

export interface CartLine {
  /** Same menu with the same options = same key, so adding it again raises the quantity. */
  key: string;
  menuId: number;
  picks: OptionPicks;
  quantity: number;
}

export function lineKey(menuId: number, picks: OptionPicks): string {
  const sorted = Object.keys(picks)
    .sort()
    .map((group) => [group, [...(picks[group] ?? [])].sort()]);
  return `${menuId}:${JSON.stringify(sorted)}`;
}

function isLine(x: unknown): x is CartLine {
  if (typeof x !== "object" || x === null) return false;
  const l = x as Record<string, unknown>;
  return typeof l.key === "string" && typeof l.menuId === "number" && typeof l.quantity === "number" && typeof l.picks === "object" && l.picks !== null;
}

function loadCart(): CartLine[] {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(CART_KEY) ?? "[]");
    return Array.isArray(data) ? data.filter(isLine) : [];
  } catch {
    return [];
  }
}

const cartAtom = atom<CartLine[] | undefined>(undefined);

/** The cart, shared by every component and saved on each change. `lines` is [] until loaded. */
export function useCart() {
  const [lines, setLines] = useAtom(cartAtom);

  useEffect(() => {
    if (lines === undefined) setLines(loadCart());
    // Another tab changed the cart (or paid it).
    const onStorage = (e: StorageEvent) => e.key === CART_KEY && setLines(loadCart());
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [lines, setLines]);

  const save = (next: CartLine[]) => {
    localStorage.setItem(CART_KEY, JSON.stringify(next));
    setLines(next);
  };
  const list = lines ?? [];

  return {
    lines: list,
    loaded: lines !== undefined,
    count: list.reduce((n, l) => n + l.quantity, 0),
    /** Adds; returns false when the line was already at the most allowed. */
    add(menuId: number, picks: OptionPicks, quantity: number): boolean {
      const key = lineKey(menuId, picks);
      const line = list.find((l) => l.key === key);
      if (!line) {
        save([...list, { key, menuId, picks, quantity: Math.min(quantity, MAX_QUANTITY) }]);
        return true;
      }
      const wanted = line.quantity + quantity;
      save(list.map((l) => (l === line ? { ...l, quantity: Math.min(wanted, MAX_QUANTITY) } : l)));
      return wanted <= MAX_QUANTITY;
    },
    setQuantity(key: string, quantity: number) {
      save(quantity <= 0 ? list.filter((l) => l.key !== key) : list.map((l) => (l.key === key ? { ...l, quantity: Math.min(quantity, MAX_QUANTITY) } : l)));
    },
    remove(key: string) {
      save(list.filter((l) => l.key !== key));
    },
    clear() {
      save([]);
    },
    /** Reads the cart again (after coming back from the payment page). */
    reload() {
      setLines(loadCart());
    },
  };
}

/** Price of one with these options, or null if the options no longer fit the menu. */
export function unitPrice(menu: Menu, picks: OptionPicks): number | null {
  try {
    return resolveOptions(menu, picks).unitPrice;
  } catch (e) {
    if (e instanceof OptionError) return null;
    throw e;
  }
}

export interface PricedLine {
  line: CartLine;
  menu: Menu;
  /** Price of one, or null if it can no longer be ordered (sold out, options changed). */
  price: number | null;
  /** "ICE · 라지", or a note to choose again. */
  optionText: string;
}

/** Cart lines with today's menus and prices; lines of menus gone from the menu are left out. */
export function priceCart(lines: CartLine[], menus: Menu[]): PricedLine[] {
  return lines.flatMap((line) => {
    const menu = menus.find((m) => m.id === line.menuId);
    if (!menu) return [];
    let optionText = "";
    try {
      optionText = resolveOptions(menu, line.picks).options.map((o) => o.choice).join(" · ");
    } catch {
      optionText = "옵션을 다시 골라 주세요";
    }
    return [{ line, menu, price: menu.available ? unitPrice(menu, line.picks) : null, optionText }];
  });
}
