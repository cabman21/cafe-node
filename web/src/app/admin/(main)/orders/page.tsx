"use client";
// Every shop's orders of a period, in the template's order list; CSV for Excel.
import { useEffect, useRef, useState } from "react";
import { PiDownloadSimpleBold } from "react-icons/pi";
import { Button } from "rizzui";
import type { Catalog, OrderDto, ShopDto } from "@shared/types.ts";
import OrderTable from "@/components/orders/order-table";
import PeriodFilter, { ALL_SHOPS, days, PRESETS, type Range } from "@/components/period";
import { WidgetCard } from "@/components/ui/cards";
import PageHeader from "@/components/ui/page-header";
import { get } from "@/lib/api";
import { count, periodText, won } from "@/lib/format";
import { fail } from "@/lib/notify";

export default function AdminOrders() {
  const [range, setRange] = useState<Range>(() => PRESETS[0]!.range());
  const [shopId, setShopId] = useState(ALL_SHOPS);
  const [shops, setShops] = useState<ShopDto[]>([]);
  const [catalog, setCatalog] = useState<Catalog>();
  const [orders, setOrders] = useState<OrderDto[]>();
  const seq = useRef(0);

  useEffect(() => {
    get<ShopDto[]>("/api/admin/shops").then(setShops, (e) => fail(e, "매장 목록을 불러오지 못했습니다."));
    get<Catalog>("/api/admin/catalog").then(setCatalog, () => undefined);
  }, []);

  const query = new URLSearchParams({ from: range[0], to: range[1], ...(shopId !== ALL_SHOPS ? { shop: shopId } : {}) } as Record<string, string>).toString();
  useEffect(() => {
    const mine = ++seq.current;
    setOrders(undefined);
    get<OrderDto[]>(`/api/admin/orders?${query}`, "주문을 불러오지 못했습니다.").then(
      (list) => mine === seq.current && setOrders(list),
      (e) => mine === seq.current && fail(e, "주문을 불러오지 못했습니다."),
    );
  }, [query]);

  const valid = orders?.filter((o) => o.status !== "CANCELED") ?? [];
  return (
    <>
      <PageHeader title="주문" breadcrumb={[{ name: "본사 관리", href: "/admin" }, { name: "주문" }, { name: periodText(range[0], range[1]) }]}>
        <a href={`/api/admin/sales.csv?${query}`} download className="w-full @lg:w-auto">
          <Button as="span" variant="outline" className="w-full">
            <PiDownloadSimpleBold className="me-1.5 h-[17px] w-[17px]" />
            CSV 내려받기
          </Button>
        </a>
      </PageHeader>
      <PeriodFilter range={range} onRange={setRange} shops={shops} shopId={shopId} onShop={setShopId} />
      <WidgetCard title={`주문 ${count(orders?.length ?? 0)}건`} description={orders ? `취소 제외 ${count(valid.length)}건 · ${won(valid.reduce((n, o) => n + o.totalPrice, 0))}` : "불러오는 중…"}>
        <OrderTable
          orders={orders ?? []}
          loading={!orders}
          menus={catalog?.menus}
          showShop={shopId === ALL_SHOPS}
          showDate={days(range) > 1}
          detailHref={(o) => `/admin/orders/view?id=${o.id}`}
        />
      </WidgetCard>
    </>
  );
}
