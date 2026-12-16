"use client";
// Order board: 접수 → 제조중 → 픽업대기, live. Orders move one step at a time; cancel refunds online payments.
import { useState } from "react";
import { Badge, Button, Text } from "rizzui";
import { ORDER_TYPE_LABEL } from "@shared/labels.ts";
import { optionText } from "@shared/options.ts";
import type { OrderDto, OrderStatus } from "@shared/types.ts";
import { useStaff } from "@/components/staff-context";
import { PageHeader } from "@/components/ui";
import { useConfirm } from "@/layouts/views";
import { call, errorMessage } from "@/lib/api";
import cn from "@/lib/cn";
import { pickupNo, time, won } from "@/lib/format";
import { fail, notify } from "@/lib/notify";

type Column = "RECEIVED" | "PREPARING" | "READY";

const COLUMNS: { status: Column; title: string; next: OrderStatus; action: string; tone: string; button: string }[] = [
  { status: "RECEIVED", title: "접수", next: "PREPARING", action: "제조 시작", tone: "border-s-red text-red", button: "bg-orange hover:bg-orange-dark" },
  { status: "PREPARING", title: "제조중", next: "READY", action: "제조 완료", tone: "border-s-orange text-orange-dark", button: "bg-green hover:bg-green-dark" },
  { status: "READY", title: "픽업대기", next: "COMPLETED", action: "픽업 완료", tone: "border-s-green text-green-dark", button: "bg-gray-700 hover:bg-gray-900" },
];

function OrderCard({ o, column }: { o: OrderDto; column: (typeof COLUMNS)[number] }) {
  const { fresh, reload } = useStaff();
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);
  const cancelable = column.status !== "READY";

  /** Runs a staff action; on success the change comes back through the live stream. */
  async function act(url: string, init: RequestInit, failure: string) {
    setBusy(true);
    try {
      const res = await call(url, init);
      if (!res.ok) {
        notify(await errorMessage(res, failure));
        await reload();
      }
    } catch (e) {
      fail(e, failure);
    } finally {
      setBusy(false);
    }
  }

  const advance = () =>
    act(
      `/api/staff/orders/${o.id}/status`,
      { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: column.next }) },
      "상태를 바꾸지 못했습니다.",
    );

  async function cancel() {
    const refund = o.payment && !o.payment.refunded ? "\n앱에서 결제한 금액은 손님에게 자동으로 환불됩니다." : "";
    const ok = await confirm({
      title: `주문번호 ${pickupNo(o.number)}을(를) 취소할까요?`,
      message: `손님 화면에도 취소로 표시됩니다.${refund}`,
      confirmText: "주문 취소",
      danger: true,
    });
    if (ok) await act(`/api/staff/orders/${o.id}/cancel`, { method: "POST" }, "취소하지 못했습니다.");
  }

  return (
    <article className={cn("rounded-lg border border-s-[6px] border-muted bg-gray-0 p-4 shadow-sm", column.tone.split(" ")[0], fresh.has(o.id) && "animate-[flash_1s_ease-in-out_3]")}>
      <div className="flex items-start justify-between gap-2">
        <span className="font-lexend text-3xl font-bold tracking-wide text-gray-900">{pickupNo(o.number)}</span>
        <span className="text-right">
          <Badge size="sm" variant="flat" color={o.type === "TAKEOUT" ? "info" : "secondary"}>
            {ORDER_TYPE_LABEL[o.type]}
          </Badge>
          <Text className="mt-1 text-xs text-gray-500">{time(o.createdAt)}</Text>
        </span>
      </div>
      <ul className="my-3 divide-y divide-dashed divide-gray-200 text-base">
        {o.items.map((i, k) => (
          <li key={k} className="py-1.5 text-gray-900">
            {i.menuName} × <b>{i.quantity}</b>
            {i.options.length > 0 && <span className="block text-sm font-medium text-primary">{optionText(i.options)}</span>}
          </li>
        ))}
      </ul>
      {o.memo && <p className="mb-3 rounded-md bg-orange-lighter px-3 py-2 font-medium text-gray-900">💬 {o.memo}</p>}
      <div className="flex items-end justify-between gap-2">
        <span className="min-w-0">
          <span className="block tabular-nums text-gray-500">{won(o.totalPrice)}</span>
          {o.payment ? (
            <Badge size="sm" variant="flat" color="success" className="mt-1">
              결제완료 · {o.payment.method || "온라인"}
            </Badge>
          ) : (
            <Badge size="sm" variant="flat" color="danger" className="mt-1">
              카운터 결제
            </Badge>
          )}
        </span>
        <span className="flex shrink-0 gap-1.5">
          {cancelable && (
            <Button size="sm" variant="outline" color="danger" disabled={busy} onClick={() => void cancel()}>
              취소
            </Button>
          )}
          <Button size="sm" disabled={busy} className={cn("text-white", column.button)} onClick={() => void advance()}>
            {column.action}
          </Button>
        </span>
      </div>
    </article>
  );
}

export default function OrderBoard() {
  const { orders } = useStaff();
  return (
    <>
      <PageHeader title="주문 현황" sub="새 주문은 자동으로 들어옵니다. 순서대로 눌러 진행하세요." />
      <div className="grid gap-5 lg:grid-cols-3">
        {COLUMNS.map((c) => {
          const list = [...orders.values()].filter((o) => o.status === c.status).sort((a, b) => a.id - b.id);
          return (
            <section key={c.status} aria-label={c.title}>
              <h3 className={cn("mb-3 flex items-center justify-between text-base font-semibold", c.tone.split(" ")[1])}>
                {c.title}
                <Badge variant="flat" color="secondary" rounded="pill">
                  {list.length}
                </Badge>
              </h3>
              <div className="grid gap-3">
                {list.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-muted py-8 text-center text-gray-400">주문 없음</p>
                ) : (
                  list.map((o) => <OrderCard key={o.id} o={o} column={c} />)
                )}
              </div>
            </section>
          );
        })}
      </div>
    </>
  );
}
