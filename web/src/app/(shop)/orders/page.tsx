"use client";
// "내 주문": orders in progress as cards with their pickup number and progress, past orders
// in the template's order table. Live.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PiArrowRightBold } from "react-icons/pi";
import { Button, Text, Title } from "rizzui";
import { ORDER_TYPE_LABEL } from "@shared/labels.ts";
import type { OrderDto } from "@shared/types.ts";
import { useMyOrders } from "@/components/orders/my-orders";
import { useShop } from "@/components/shop/context";
import { EmptyBox, Skeleton, StatusText } from "@/components/ui/bits";
import { WidgetCard } from "@/components/ui/cards";
import PageHeader from "@/components/ui/page-header";
import DataTable, { type Column } from "@/components/ui/table";
import cn from "@/lib/cn";
import { shopHome } from "@/lib/customer";
import { dateTime, pickupNo, time, won } from "@/lib/format";
import { ACTIVE, CUSTOMER_MESSAGE, paymentText, STATUS_TONE, STEPS } from "@/lib/orders";

function Progress({ order }: { order: OrderDto }) {
  const at = STEPS.findIndex((s) => s.status === order.status);
  return (
    <ol className="mt-5 grid grid-cols-4 gap-1.5" aria-label="진행 상황">
      {STEPS.map((s, i) => (
        <li key={s.status} aria-current={i === at ? "step" : undefined}>
          <span className={cn("block h-1.5 rounded-full", i <= at ? "bg-primary" : "bg-gray-100")} />
          <span className={cn("mt-1.5 block text-center text-xs", i === at ? "font-semibold text-primary" : "text-gray-500")}>{s.label}</span>
        </li>
      ))}
    </ol>
  );
}

const items = (o: OrderDto) => o.items.map((i) => `${i.menuName} ${i.quantity}`).join(", ");

export default function MyOrdersPage() {
  const router = useRouter();
  const { shopId } = useShop();
  const orders = useMyOrders();
  const all = orders ? [...orders.values()].sort((a, b) => b.id - a.id) : undefined;
  const active = all?.filter((o) => ACTIVE.has(o.status)) ?? [];
  const past = all?.filter((o) => !ACTIVE.has(o.status)) ?? [];

  const columns: Column<OrderDto>[] = [
    { key: "no", title: "주문번호", render: (o) => <span className="font-lexend font-semibold text-gray-900">{pickupNo(o.number)}</span> },
    { key: "date", title: "주문 일시", sort: (o) => o.id, render: (o) => <span className="whitespace-nowrap">{dateTime(o.createdAt)}</span> },
    { key: "shop", title: "매장", render: (o) => o.shopName },
    { key: "items", title: "메뉴", render: (o) => <span className="block max-w-[260px] truncate">{items(o)}</span> },
    { key: "total", title: "금액", align: "right", sort: (o) => o.totalPrice, render: (o) => <span className="font-medium tabular-nums text-gray-900">{won(o.totalPrice)}</span> },
    { key: "status", title: "상태", render: (o) => <StatusText tone={STATUS_TONE[o.status]}>{o.statusLabel}</StatusText> },
  ];

  return (
    <>
      <PageHeader title="내 주문" breadcrumb={[{ name: "메뉴", href: shopHome(shopId) }, { name: "내 주문" }]} />
      {!all ? (
        <div className="grid gap-5 md:grid-cols-2">
          <Skeleton className="h-64" />
          <Skeleton className="h-64" />
        </div>
      ) : all.length === 0 ? (
        <EmptyBox text="아직 주문이 없어요.">
          <Link href={shopHome(shopId)}>
            <Button as="span">메뉴 보러 가기</Button>
          </Link>
        </EmptyBox>
      ) : (
        <div className="grid gap-8">
          <section>
            <Title as="h3" className="mb-4 text-base font-semibold sm:text-lg">
              진행 중인 주문 <span className="text-gray-500">{active.length}</span>
            </Title>
            {active.length === 0 ? (
              <Text className="rounded-lg border border-dashed border-muted py-8 text-center text-gray-500">진행 중인 주문이 없어요.</Text>
            ) : (
              <div className="grid gap-5 md:grid-cols-2 2xl:grid-cols-3">
                {active.map((o) => (
                  <WidgetCard key={o.id} className={cn(o.status === "READY" && "border-primary ring-1 ring-primary")}>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <Text className="text-sm text-gray-500">주문번호</Text>
                        <p className="font-lexend text-4xl font-bold tracking-wider text-gray-900">{pickupNo(o.number)}</p>
                      </div>
                      <div className="text-end text-sm text-gray-500">
                        <p className="font-medium text-gray-900">{o.shopName}</p>
                        <p>
                          {ORDER_TYPE_LABEL[o.type]} · {time(o.createdAt)}
                        </p>
                      </div>
                    </div>
                    <Text className={cn("mt-4 font-medium", o.status === "READY" ? "text-primary" : "text-gray-900")}>{CUSTOMER_MESSAGE[o.status]}</Text>
                    <Progress order={o} />
                    <div className="mt-5 flex items-center justify-between border-t border-dashed border-muted pt-4">
                      <span className="text-sm text-gray-500">
                        <span className="font-semibold tabular-nums text-gray-900">{won(o.totalPrice)}</span> · {paymentText(o)}
                      </span>
                      <Link href={`/orders/view?id=${o.id}`} className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:text-gray-900">
                        자세히 <PiArrowRightBold className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </WidgetCard>
                ))}
              </div>
            )}
          </section>

          {past.length > 0 && (
            <WidgetCard title="지난 주문" description="주문을 누르면 자세히 볼 수 있어요.">
              <DataTable data={past} columns={columns} rowKey={(o) => o.id} onRowClick={(o) => router.push(`/orders/view?id=${o.id}`)} pageSize={10} minWidth={760} />
            </WidgetCard>
          )}
        </div>
      )}
    </>
  );
}
