"use client";
// The signed-in shop and its live orders, shared by the staff pages. The live stream lives
// here (in the staff layout), so a new order beeps and shows on every staff page.
import { createContext, useContext } from "react";
import type { OrderDto, ShopDto } from "@shared/types.ts";

export type StaffState = {
  shop: ShopDto;
  setShop: (shop: ShopDto) => void;
  /** Orders on the board (접수, 제조중, 픽업대기), by id. */
  orders: Map<number, OrderDto>;
  /** Ids that just arrived, highlighted once. */
  fresh: Set<number>;
  /** Reloads the board from the server (after a failed action). */
  reload: () => Promise<void>;
  /** Goes up on every order change: pages showing today's sales reload on it. */
  changes: number;
};

export const StaffContext = createContext<StaffState | null>(null);

export function useStaff(): StaffState {
  const s = useContext(StaffContext);
  if (!s) throw new Error("useStaff는 직원 화면 안에서만 쓸 수 있습니다.");
  return s;
}
