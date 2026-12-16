"use client";
// Moving an order along, or canceling it (online payments are refunded). On success the
// change comes back through the live stream, so nothing is updated here.
import { useState } from "react";
import { Button } from "rizzui";
import type { OrderDto, OrderStatus } from "@shared/types.ts";
import { useConfirm } from "@/layouts/views";
import { call, errorMessage } from "@/lib/api";
import cn from "@/lib/cn";
import { pickupNo } from "@/lib/format";
import { fail, notify } from "@/lib/notify";

export const NEXT: Partial<Record<OrderStatus, { status: OrderStatus; label: string; className: string }>> = {
  RECEIVED: { status: "PREPARING", label: "제조 시작", className: "bg-orange hover:bg-orange-dark" },
  PREPARING: { status: "READY", label: "제조 완료", className: "bg-blue hover:bg-blue-dark" },
  READY: { status: "COMPLETED", label: "픽업 완료", className: "bg-green hover:bg-green-dark" },
};

export function useOrderActions(after?: () => void) {
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);

  async function act(url: string, init: RequestInit, failure: string) {
    setBusy(true);
    try {
      const res = await call(url, init);
      if (!res.ok) notify(await errorMessage(res, failure));
      after?.();
    } catch (e) {
      fail(e, failure);
    } finally {
      setBusy(false);
    }
  }

  return {
    busy,
    advance: (o: OrderDto) => {
      const next = NEXT[o.status];
      if (next)
        void act(
          `/api/staff/orders/${o.id}/status`,
          { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: next.status }) },
          "상태를 바꾸지 못했습니다.",
        );
    },
    cancel: async (o: OrderDto) => {
      const refund = o.payment && !o.payment.refunded ? "\n앱에서 결제한 금액은 손님에게 자동으로 환불됩니다." : "";
      const ok = await confirm({ title: `주문번호 ${pickupNo(o.number)}을(를) 취소할까요?`, message: `손님 화면에도 취소로 표시됩니다.${refund}`, confirmText: "주문 취소", danger: true });
      if (ok) await act(`/api/staff/orders/${o.id}/cancel`, { method: "POST" }, "취소하지 못했습니다.");
    },
  };
}

/** The order's next-step button and cancel button. */
export function OrderButtons({ order, size = "sm", block = false, after }: { order: OrderDto; size?: "sm" | "md" | "lg"; block?: boolean; after?: () => void }) {
  const { busy, advance, cancel } = useOrderActions(after);
  const next = NEXT[order.status];
  const cancelable = order.status === "RECEIVED" || order.status === "PREPARING";
  if (!next && !cancelable) return null;
  return (
    <span className={cn("flex gap-2", block && "flex-col")}>
      {cancelable && (
        <Button size={size} variant="outline" color="danger" disabled={busy} onClick={() => void cancel(order)} className={cn(block && "w-full")}>
          취소
        </Button>
      )}
      {next && (
        <Button size={size} disabled={busy} className={cn("text-white", next.className, block && "w-full")} onClick={() => advance(order)}>
          {next.label}
        </Button>
      )}
    </span>
  );
}
