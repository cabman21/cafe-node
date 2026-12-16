"use client";
// One order of this shop in detail, with the buttons to move it along or cancel it.
import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "rizzui";
import type { Menu, OrderDto } from "@shared/types.ts";
import OrderView from "@/components/orders/order-view";
import { OrderButtons } from "@/components/staff/actions";
import { useStaff } from "@/components/staff/context";
import { EmptyBox, Skeleton } from "@/components/ui/bits";
import PageHeader from "@/components/ui/page-header";
import { get } from "@/lib/api";
import { pickupNo } from "@/lib/format";
import { useQuery } from "@/lib/query";

export default function StaffOrder() {
  const { shop, changes } = useStaff();
  const query = useQuery();
  const [order, setOrder] = useState<OrderDto | null>();
  const [menus, setMenus] = useState<Menu[]>([]);
  const id = query?.get("id");

  useEffect(() => {
    get<Menu[]>(`/api/menus?shop=${encodeURIComponent(shop.id)}`).then(setMenus, () => undefined);
  }, [shop.id]);
  useEffect(() => {
    if (!id) return;
    get<OrderDto>(`/api/staff/orders/${encodeURIComponent(id)}`).then(setOrder, () => setOrder(null));
  }, [id, changes]);

  return (
    <>
      <PageHeader
        title={order ? `주문 #${pickupNo(order.number)}` : "주문 상세"}
        breadcrumb={[{ name: shop.name, href: "/staff" }, { name: "주문 내역", href: "/staff/orders" }, { name: "주문 상세" }]}
      >
        <Link href="/staff">
          <Button as="span" variant="outline">
            주문 현황으로
          </Button>
        </Link>
      </PageHeader>
      {order === undefined ? (
        <Skeleton className="h-96" />
      ) : order === null ? (
        <EmptyBox text="없는 주문이에요." />
      ) : (
        <OrderView order={order} menus={menus} actions={<OrderButtons order={order} size="lg" block />} />
      )}
    </>
  );
}
