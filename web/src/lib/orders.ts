// Order statuses as every screen shows them.
import type { OrderDto, OrderStatus } from "@shared/types.ts";

export const ACTIVE: ReadonlySet<OrderStatus> = new Set(["RECEIVED", "PREPARING", "READY"]);

/** Colour of a status: dot and text (the template's order list). */
export const STATUS_TONE: Record<OrderStatus, "danger" | "warning" | "info" | "success" | "secondary"> = {
  RECEIVED: "danger",
  PREPARING: "warning",
  READY: "info",
  COMPLETED: "success",
  CANCELED: "secondary",
};

/** The steps of the order status timeline. */
export const STEPS: ReadonlyArray<{ status: OrderStatus; label: string; text: string }> = [
  { status: "RECEIVED", label: "주문 접수", text: "매장에서 주문을 확인했어요." },
  { status: "PREPARING", label: "제조 중", text: "정성껏 만들고 있어요." },
  { status: "READY", label: "픽업 대기", text: "카운터에서 주문번호를 말씀해 주세요." },
  { status: "COMPLETED", label: "픽업 완료", text: "맛있게 드세요!" },
];

/** What the customer is told about the order now. */
export const CUSTOMER_MESSAGE: Record<OrderStatus, string> = {
  RECEIVED: "주문이 접수되었어요. 곧 만들기 시작할게요.",
  PREPARING: "정성껏 만들고 있어요.",
  READY: "준비 완료! 매장 카운터에서 주문번호를 말씀해 주세요.",
  COMPLETED: "픽업 완료. 맛있게 드세요!",
  CANCELED: "취소된 주문이에요.",
};

/** "카드 결제", "환불 완료", "카운터 결제". */
export function paymentText(o: OrderDto): string {
  if (!o.payment) return "카운터 결제";
  if (o.payment.refunded) return "환불 완료";
  return `${o.payment.method || "온라인"} 결제 완료`;
}

export const itemCount = (o: { items: { quantity: number }[] }): number => o.items.reduce((n, i) => n + i.quantity, 0);
