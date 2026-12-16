"use client";
// HQ dashboard: sales of a period, every shop or one, against the period before; the latest
// orders below; the orders as CSV.
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { PiArrowRightBold, PiDownloadSimpleBold } from "react-icons/pi";
import { Button, Text } from "rizzui";
import type { Catalog, OrderDto, SalesReport, ShopDto } from "@shared/types.ts";
import OrderTable from "@/components/orders/order-table";
import PeriodFilter, { ALL_SHOPS, days, PRESETS, type Range } from "@/components/period";
import SalesDashboard from "@/components/sales/dashboard";
import { Skeleton } from "@/components/ui/bits";
import { WidgetCard } from "@/components/ui/cards";
import PageHeader from "@/components/ui/page-header";
import { get } from "@/lib/api";
import { addDays, periodText, photo } from "@/lib/format";
import { fail } from "@/lib/notify";

export default function AdminDashboard() {
  const [range, setRange] = useState<Range>(() => PRESETS[0]!.range());
  const [shopId, setShopId] = useState(ALL_SHOPS);
  const [shops, setShops] = useState<ShopDto[]>([]);
  const [catalog, setCatalog] = useState<Catalog>();
  const [data, setData] = useState<{ now: SalesReport; before: SalesReport; orders: OrderDto[] }>();
  const seq = useRef(0);

  useEffect(() => {
    get<ShopDto[]>("/api/admin/shops").then(setShops, (e) => fail(e, "매장 목록을 불러오지 못했습니다."));
    get<Catalog>("/api/admin/catalog").then(setCatalog, () => undefined);
  }, []);

  const shop: Record<string, string> = shopId !== ALL_SHOPS ? { shop: shopId } : {};
  const query = new URLSearchParams({ from: range[0], to: range[1], ...shop }).toString();
  const n = days(range);
  const beforeQuery = new URLSearchParams({ from: addDays(range[0], -n), to: addDays(range[0], -1), ...shop }).toString();

  useEffect(() => {
    // Only the latest request may draw, so quick clicks never show an older period.
    const mine = ++seq.current;
    Promise.all([
      get<SalesReport>(`/api/admin/sales?${query}`, "매출을 불러오지 못했습니다."),
      get<SalesReport>(`/api/admin/sales?${beforeQuery}`, "매출을 불러오지 못했습니다."),
      get<OrderDto[]>(`/api/admin/orders?${query}`, "주문을 불러오지 못했습니다."),
    ]).then(
      ([now, before, orders]) => mine === seq.current && setData({ now, before, orders }),
      (e) => mine === seq.current && fail(e, "매출을 불러오지 못했습니다."),
    );
  }, [query, beforeQuery]);

  const shopLabel = shopId === ALL_SHOPS ? "전체 매장" : (shops.find((s) => s.id === shopId)?.name ?? "");
  const photos = catalog && new Map(catalog.menus.map((m) => [m.id, photo(m.image)]));

  return (
    <>
      <PageHeader title="대시보드" breadcrumb={[{ name: "본사 관리", href: "/admin" }, { name: "대시보드" }, { name: `${periodText(range[0], range[1])} · ${shopLabel}` }]}>
        <a href={`/api/admin/sales.csv?${query}`} download className="w-full @lg:w-auto">
          <Button as="span" variant="outline" className="w-full">
            <PiDownloadSimpleBold className="me-1.5 h-[17px] w-[17px]" />
            주문 내역 CSV
          </Button>
        </a>
      </PageHeader>
      <PeriodFilter range={range} onRange={setRange} shops={shops} shopId={shopId} onShop={setShopId} />

      {!data ? (
        <Skeleton className="h-96" />
      ) : (
        <div className="grid gap-6 3xl:gap-8">
          <SalesDashboard report={data.now} previous={data.before} compareLabel={n === 1 ? "전날 대비" : `직전 ${n}일 대비`} photos={photos} />
          <WidgetCard
            title="최근 주문"
            description="이 기간의 주문, 최근 순"
            action={
              <Link href="/admin/orders" className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:text-gray-900">
                전체 보기 <PiArrowRightBold className="h-3.5 w-3.5" />
              </Link>
            }
          >
            <OrderTable orders={data.orders.slice(0, 50)} menus={catalog?.menus} showShop={shopId === ALL_SHOPS} showDate={n > 1} detailHref={(o) => `/admin/orders/view?id=${o.id}`} />
          </WidgetCard>
        </div>
      )}
      <Text className="mt-6 text-xs text-gray-500">
        매출은 취소되지 않은 주문의 합계입니다 (주문 당시 가격, 옵션 포함). 영업일과 시간은 한국 시간 기준이에요. CSV에는 취소된 주문까지 모든 주문이 한 줄씩 들어 있습니다.
      </Text>
    </>
  );
}
