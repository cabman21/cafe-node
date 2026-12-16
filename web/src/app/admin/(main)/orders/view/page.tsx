"use client";
// One order in detail (HQ only looks; the shop moves it along).
import { useEffect, useState } from "react";
import type { Catalog, OrderDto } from "@shared/types.ts";
import OrderView from "@/components/orders/order-view";
import { EmptyBox, Skeleton } from "@/components/ui/bits";
import PageHeader from "@/components/ui/page-header";
import { get } from "@/lib/api";
import { pickupNo } from "@/lib/format";
import { useQuery } from "@/lib/query";

export default function AdminOrder() {
  const query = useQuery();
  const [order, setOrder] = useState<OrderDto | null>();
  const [catalog, setCatalog] = useState<Catalog>();
  const id = query?.get("id");

  useEffect(() => {
    get<Catalog>("/api/admin/catalog").then(setCatalog, () => undefined);
  }, []);
  useEffect(() => {
    if (id) get<OrderDto>(`/api/admin/orders/${encodeURIComponent(id)}`).then(setOrder, () => setOrder(null));
  }, [id]);

  return (
    <>
      <PageHeader
        title={order ? `주문 #${pickupNo(order.number)} · ${order.shopName}` : "주문 상세"}
        breadcrumb={[{ name: "본사 관리", href: "/admin" }, { name: "주문", href: "/admin/orders" }, { name: "주문 상세" }]}
      />
      {order === undefined ? <Skeleton className="h-96" /> : order === null ? <EmptyBox text="없는 주문이에요." /> : <OrderView order={order} menus={catalog?.menus} />}
    </>
  );
}
