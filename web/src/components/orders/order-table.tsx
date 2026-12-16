"use client";
// The template's order list (ecommerce/order/order-list): order no., time, items with the first
// photo, type, total, payment and a status dot; a status filter above. Rows open the details.
import { useRouter } from "next/navigation";
import { useState } from "react";
import { PiEyeBold } from "react-icons/pi";
import { ActionIcon, Select, Tooltip } from "rizzui";
import { ORDER_TYPE_LABEL, STATUS_LABEL } from "@shared/labels.ts";
import type { Menu, OrderDto, OrderStatus } from "@shared/types.ts";
import { AvatarCard, StatusText } from "@/components/ui/bits";
import DataTable, { type Column } from "@/components/ui/table";
import { dateTime, photo, pickupNo, time, won } from "@/lib/format";
import { itemCount, paymentText, STATUS_TONE } from "@/lib/orders";

const ALL = "all";
const STATUSES = [{ value: ALL, label: "모든 상태" }, ...(Object.keys(STATUS_LABEL) as OrderStatus[]).map((s) => ({ value: s, label: STATUS_LABEL[s] }))];

export default function OrderTable({
  orders,
  menus = [],
  detailHref,
  showShop = false,
  showDate = false,
  loading = false,
  extraFilters,
}: {
  orders: OrderDto[];
  menus?: Pick<Menu, "id" | "image">[];
  detailHref: (o: OrderDto) => string;
  showShop?: boolean;
  /** Show the day too (for periods longer than a day). */
  showDate?: boolean;
  loading?: boolean;
  extraFilters?: React.ReactNode;
}) {
  const router = useRouter();
  const [status, setStatus] = useState(ALL);
  const rows = status === ALL ? orders : orders.filter((o) => o.status === status);
  const image = (id: number) => photo(menus.find((m) => m.id === id)?.image ?? "");

  const columns: Column<OrderDto>[] = [
    { key: "no", title: "주문번호", sort: (o) => o.number, render: (o) => <span className="font-lexend font-semibold text-gray-900">#{pickupNo(o.number)}</span> },
    ...(showShop ? [{ key: "shop", title: "매장", sort: (o: OrderDto) => o.shopName, render: (o: OrderDto) => <span className="whitespace-nowrap">{o.shopName}</span> }] : []),
    {
      key: "items",
      title: "주문 메뉴",
      render: (o) => {
        const first = o.items[0];
        const more = itemCount(o) - (first?.quantity ?? 0);
        return first ? (
          <AvatarCard src={image(first.menuId)} name={`${first.menuName} × ${first.quantity}`} description={more > 0 ? `외 ${more}개` : ORDER_TYPE_LABEL[o.type]} avatarClassName="h-10 w-10" className="max-w-[240px]" />
        ) : null;
      },
    },
    {
      key: "time",
      title: "주문 시각",
      sort: (o) => o.id,
      render: (o) => (
        <span className="whitespace-nowrap font-medium text-gray-900">{showDate ? dateTime(o.createdAt) : time(o.createdAt)}</span>
      ),
    },
    { key: "type", title: "방식", render: (o) => ORDER_TYPE_LABEL[o.type] },
    { key: "total", title: "금액", align: "right", sort: (o) => o.totalPrice, render: (o) => <span className="font-medium tabular-nums text-gray-900">{won(o.totalPrice)}</span> },
    { key: "pay", title: "결제", render: (o) => <span className="whitespace-nowrap text-[13px]">{paymentText(o)}</span> },
    { key: "status", title: "상태", sort: (o) => o.status, render: (o) => <StatusText tone={STATUS_TONE[o.status]}>{o.statusLabel}</StatusText> },
    {
      key: "actions",
      title: <span className="sr-only">상세</span>,
      align: "right",
      render: (o) => (
        <Tooltip size="sm" content="주문 상세" placement="top" color="invert">
          <ActionIcon size="sm" variant="outline" aria-label={`주문 ${pickupNo(o.number)} 상세`} onClick={() => router.push(detailHref(o))}>
            <PiEyeBold className="h-4 w-4" />
          </ActionIcon>
        </Tooltip>
      ),
    },
  ];

  return (
    <DataTable
      data={rows}
      columns={columns}
      rowKey={(o) => o.id}
      onRowClick={(o) => router.push(detailHref(o))}
      loading={loading}
      searchText={(o) => `${pickupNo(o.number)} ${o.shopName} ${o.items.map((i) => i.menuName).join(" ")} ${o.memo}`}
      searchPlaceholder="주문번호·메뉴 검색"
      minWidth={showShop ? 1000 : 900}
      empty="주문이 없어요."
      filters={
        <>
          <Select
            size="sm"
            className="w-full sm:w-36"
            aria-label="상태"
            options={STATUSES}
            value={status}
            onChange={(v: string) => setStatus(v)}
            getOptionValue={(o) => o.value}
            displayValue={(v: string) => STATUSES.find((o) => o.value === v)?.label ?? ""}
          />
          {extraFilters}
        </>
      }
    />
  );
}
