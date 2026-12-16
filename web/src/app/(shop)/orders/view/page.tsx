"use client";
// One of my orders in detail, live; it can be canceled while it is only received.
import Link from "next/link";
import { useState } from "react";
import { Button } from "rizzui";
import OrderView from "@/components/orders/order-view";
import { useMyOrders } from "@/components/orders/my-orders";
import { useShop } from "@/components/shop/context";
import { EmptyBox, Skeleton } from "@/components/ui/bits";
import PageHeader from "@/components/ui/page-header";
import { useConfirm } from "@/layouts/views";
import { errorMessage } from "@/lib/api";
import { customerHeaders, shopHome } from "@/lib/customer";
import { pickupNo, won } from "@/lib/format";
import { notify } from "@/lib/notify";
import { CUSTOMER_MESSAGE } from "@/lib/orders";
import { useQuery } from "@/lib/query";

export default function MyOrderPage() {
  const query = useQuery();
  const orders = useMyOrders();
  const { shopId, menus } = useShop();
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);
  const id = Number(query?.get("id"));
  const order = orders?.get(id);
  const isNew = query?.get("new") === "1";

  async function cancel() {
    if (!order) return;
    const refund = order.payment && !order.payment.refunded ? `\n결제한 ${won(order.totalPrice)}은 바로 환불돼요.` : "";
    if (!(await confirm({ title: `주문번호 ${pickupNo(order.number)}을(를) 취소할까요?`, message: `매장에서 아직 만들기 전이에요.${refund}`, confirmText: "주문 취소", danger: true }))) return;
    setBusy(true);
    const res = await fetch(`/api/orders/${order.id}/cancel`, { method: "POST", headers: customerHeaders() }).catch(() => undefined);
    // On success the new status arrives on the live stream.
    if (!res?.ok) notify(res ? await errorMessage(res, "취소하지 못했습니다.") : "인터넷 연결을 확인해 주세요.");
    setBusy(false);
  }

  return (
    <>
      <PageHeader
        title={order ? `주문번호 ${pickupNo(order.number)}` : "주문 상세"}
        breadcrumb={[{ name: "메뉴", href: shopHome(shopId) }, { name: "내 주문", href: "/orders" }, { name: "주문 상세" }]}
      />
      {!orders || !query ? (
        <Skeleton className="h-96" />
      ) : !order ? (
        <EmptyBox text="이 브라우저의 주문이 아니거나 없는 주문이에요.">
          <Link href="/orders">
            <Button as="span">내 주문 보기</Button>
          </Link>
        </EmptyBox>
      ) : (
        <OrderView
          order={order}
          menus={menus}
          highlight={isNew || order.status === "READY"}
          message={isNew && order.status === "RECEIVED" ? "주문이 매장에 전달되었어요! 준비되면 알려 드릴게요. 이 화면을 켜 두세요." : CUSTOMER_MESSAGE[order.status]}
          actions={
            <>
              {order.status === "RECEIVED" && (
                <Button variant="outline" color="danger" isLoading={busy} onClick={() => void cancel()}>
                  주문 취소
                </Button>
              )}
              <Link href={shopHome(shopId)}>
                <Button as="span" variant="outline" className="w-full">
                  메뉴 더 보기
                </Button>
              </Link>
            </>
          }
        />
      )}
    </>
  );
}
