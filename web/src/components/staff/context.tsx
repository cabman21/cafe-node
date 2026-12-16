"use client";
// What the staff screens share: the signed-in shop, its open orders (live), which ones just
// came in, and recent events for the notification list.
import { createContext, useContext } from "react";
import type { OrderDto, ShopDto } from "@shared/types.ts";

export type StaffEvent = { id: string; at: Date; order: OrderDto; kind: "new" | "canceled" };

export type Staff = {
  shop: ShopDto;
  setShop: (s: ShopDto) => void;
  /** Orders not yet completed or canceled, by id. */
  orders: Map<number, OrderDto>;
  /** Orders that just came in (they flash on the board). */
  fresh: Set<number>;
  events: StaffEvent[];
  reload: () => Promise<void>;
  /** Bumped on every order change, for screens that follow them (sales, order history). */
  changes: number;
};

export const StaffContext = createContext<Staff | null>(null);

export function useStaff(): Staff {
  const s = useContext(StaffContext);
  if (!s) throw new Error("useStaff outside the staff layout");
  return s;
}
