"use client";
// This browser's orders, kept up to date by the live stream (only this customer's orders).
import { useEffect, useState } from "react";
import type { OrderDto } from "@shared/types.ts";
import { customerToken, fetchMyOrders } from "@/lib/customer";
import { pickupNo } from "@/lib/format";
import { notify, success } from "@/lib/notify";

export function useMyOrders() {
  const [orders, setOrders] = useState<Map<number, OrderDto>>();

  useEffect(() => {
    let closed = false;
    const load = () =>
      fetchMyOrders().then(
        (list) => !closed && setOrders(new Map(list.map((o) => [o.id, o]))),
        () => !closed && setOrders((m) => m ?? new Map()),
      );
    const es = new EventSource(`/api/orders/mine/stream?token=${encodeURIComponent(customerToken())}`);
    // Fired on every (re)connect: reload so nothing missed while offline is lost.
    es.addEventListener("connected", () => void load());
    const put = (o: OrderDto) => setOrders((m) => new Map(m ?? []).set(o.id, o));
    es.addEventListener("order-created", (e) => put(JSON.parse((e as MessageEvent<string>).data) as OrderDto));
    es.addEventListener("order-updated", (e) => {
      const o = JSON.parse((e as MessageEvent<string>).data) as OrderDto;
      put(o);
      if (o.status === "READY") {
        success(`주문번호 ${pickupNo(o.number)} 준비 완료! 카운터에서 받아 가세요.`);
        navigator.vibrate?.([200, 100, 200]);
        document.title = `🔔 ${pickupNo(o.number)} 준비 완료`;
      }
      if (o.status === "CANCELED") notify(`주문번호 ${pickupNo(o.number)}이(가) 취소되었어요.`);
    });
    return () => {
      closed = true;
      es.close();
    };
  }, []);

  return orders;
}
