"use client";
// The shop's orders of one day, every status, in the template's order list. Today's list
// follows new orders live.
import { useEffect, useRef, useState } from "react";
import type { Menu, OrderDto } from "@shared/types.ts";
import DayStepper from "@/components/day-stepper";
import OrderTable from "@/components/orders/order-table";
import { useStaff } from "@/components/staff/context";
import { WidgetCard } from "@/components/ui/cards";
import PageHeader from "@/components/ui/page-header";
import { get } from "@/lib/api";
import { count, periodText, todayKst, won } from "@/lib/format";
import { fail } from "@/lib/notify";

export default function StaffOrders() {
  const { shop, changes } = useStaff();
  const [date, setDate] = useState(todayKst);
  const [orders, setOrders] = useState<OrderDto[]>();
  const [menus, setMenus] = useState<Menu[]>([]);
  const seq = useRef(0);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    get<Menu[]>(`/api/menus?shop=${encodeURIComponent(shop.id)}`).then(setMenus, () => undefined);
  }, [shop.id]);
  // Order changes only matter for today's list; at most one reload a second.
  useEffect(() => {
    if (date !== todayKst()) return;
    const t = setTimeout(() => setTick((n) => n + 1), 1000);
    return () => clearTimeout(t);
  }, [changes, date]);
  useEffect(() => {
    const mine = ++seq.current;
    get<OrderDto[]>(`/api/staff/orders/history?from=${date}&to=${date}`, "주문을 불러오지 못했습니다.").then(
      (list) => mine === seq.current && setOrders(list),
      (e) => mine === seq.current && fail(e, "주문을 불러오지 못했습니다."),
    );
  }, [date, tick]);

  const valid = orders?.filter((o) => o.status !== "CANCELED") ?? [];
  return (
    <>
      <PageHeader title="주문 내역" breadcrumb={[{ name: shop.name, href: "/staff" }, { name: "주문 내역" }, { name: periodText(date, date) }]}>
        <DayStepper date={date} onDate={setDate} />
      </PageHeader>
      <WidgetCard
        title={`주문 ${count(orders?.length ?? 0)}건`}
        description={orders ? `취소 제외 ${count(valid.length)}건 · ${won(valid.reduce((n, o) => n + o.totalPrice, 0))}` : "불러오는 중…"}
      >
        <OrderTable orders={orders ?? []} loading={!orders} menus={menus} detailHref={(o) => `/staff/orders/view?id=${o.id}`} />
      </WidgetCard>
    </>
  );
}
