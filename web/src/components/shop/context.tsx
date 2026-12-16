"use client";
// What every customer page needs: the payment mode, the chosen shop and its menu (with today's
// sold-out marks), and how many of my orders are in progress. Loaded once for the shop layout.
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { Menu, MenuCategory, PaymentConfig, ShopDto } from "@shared/types.ts";
import { errorMessage } from "@/lib/api";
import { currentShopId, fetchMyOrders, forgetShop, saveShopId } from "@/lib/customer";
import { ACTIVE } from "@/lib/orders";

type Shop = {
  /** undefined while loading; null when no shop is chosen yet. */
  shopId: string | null | undefined;
  shop?: ShopDto;
  categories: MenuCategory[];
  menus: Menu[];
  payment: PaymentConfig;
  /** My orders still in progress (on the "내 주문" link). */
  activeOrders: number;
  error?: string;
  /** Loads the shop and menu again, e.g. after an order failed because something sold out. */
  reload: () => Promise<void>;
  refreshOrders: () => void;
};

const ShopContext = createContext<Shop | null>(null);

export function useShop(): Shop {
  const s = useContext(ShopContext);
  if (!s) throw new Error("useShop outside ShopProvider");
  return s;
}

export function ShopProvider({ children }: { children: React.ReactNode }) {
  const [shopId, setShopId] = useState<string | null>();
  const [shop, setShop] = useState<ShopDto>();
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [payment, setPayment] = useState<PaymentConfig>({ online: false });
  const [activeOrders, setActive] = useState(0);
  const [error, setError] = useState<string>();

  const refreshOrders = useCallback(() => {
    fetchMyOrders().then(
      (list) => setActive(list.filter((o) => ACTIVE.has(o.status)).length),
      () => undefined,
    );
  }, []);

  const load = useCallback(async (id: string | null) => {
    if (!id) return;
    try {
      const res = await fetch(`/api/shops/${encodeURIComponent(id)}`);
      if (res.status === 404) {
        // Closed down, or a wrong link: choose again.
        forgetShop();
        setShopId(null);
        return;
      }
      if (!res.ok) throw new Error(await errorMessage(res, "매장 정보를 불러오지 못했습니다."));
      const s = (await res.json()) as ShopDto;
      saveShopId(s.id);
      setShop(s);
      const m = await fetch(`/api/menus?shop=${encodeURIComponent(s.id)}`, { headers: { "API-Version": "2" } });
      if (!m.ok) throw new Error(await errorMessage(m, "메뉴를 불러오지 못했습니다."));
      setCategories((await m.json()) as MenuCategory[]);
      setError(undefined);
    } catch (e) {
      setError(e instanceof Error ? e.message : "불러오지 못했습니다.");
    }
  }, []);

  useEffect(() => {
    const id = currentShopId();
    setShopId(id);
    fetch("/api/payments/config")
      .then((r) => r.json() as Promise<PaymentConfig>)
      .then(setPayment, () => undefined);
    void load(id);
    refreshOrders();
    // Back on the tab: sold-out marks and order states may have changed.
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      void load(currentShopId());
      refreshOrders();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [load, refreshOrders]);

  return (
    <ShopContext.Provider
      value={{
        shopId,
        shop,
        categories,
        menus: categories.flatMap((c) => c.menus),
        payment,
        activeOrders,
        error,
        reload: () => load(shopId ?? currentShopId()),
        refreshOrders,
      }}
    >
      {children}
    </ShopContext.Provider>
  );
}
