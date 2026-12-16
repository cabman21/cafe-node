"use client";
// The order board: 접수 → 제조 중 → 픽업 대기, live. Each column counts its orders; a card
// shows the pickup number, items with options, the note and how it was paid.
import Link from "next/link";
import { Badge, Text } from "rizzui";
import { ORDER_TYPE_LABEL } from "@shared/labels.ts";
import { optionText } from "@shared/options.ts";
import type { OrderDto, OrderStatus } from "@shared/types.ts";
import { OrderButtons } from "@/components/staff/actions";
import { useStaff } from "@/components/staff/context";
import PageHeader from "@/components/ui/page-header";
import cn from "@/lib/cn";
import { pickupNo, time, won } from "@/lib/format";

const COLUMNS: { status: OrderStatus; title: string; dot: string; border: string }[] = [
  { status: "RECEIVED", title: "접수", dot: "bg-red", border: "border-s-red" },
  { status: "PREPARING", title: "제조 중", dot: "bg-orange", border: "border-s-orange" },
  { status: "READY", title: "픽업 대기", dot: "bg-blue", border: "border-s-blue" },
];

function OrderCard({ o, border, fresh }: { o: OrderDto; border: string; fresh: boolean }) {
  return (
    <article className={cn("rounded-lg border border-s-4 border-muted bg-gray-0 p-4 transition-shadow hover:shadow-md", border, fresh && "animate-[flash_1s_ease-in-out_3]")}>
      <div className="flex items-start justify-between gap-2">
        <Link href={`/staff/orders/view?id=${o.id}`} className="font-lexend text-3xl font-bold tracking-wide text-gray-900 hover:text-primary" aria-label={`주문 ${pickupNo(o.number)} 상세`}>
          {pickupNo(o.number)}
        </Link>
        <span className="text-end">
          <Badge size="sm" variant="flat" color={o.type === "TAKEOUT" ? "info" : "secondary"}>
            {ORDER_TYPE_LABEL[o.type]}
          </Badge>
          <Text className="mt-1 text-xs text-gray-500">{time(o.createdAt)}</Text>
        </span>
      </div>
      <ul className="my-3 divide-y divide-dashed divide-muted border-y border-dashed border-muted">
        {o.items.map((i, k) => (
          <li key={k} className="py-2 text-gray-900">
            <span className="font-medium">{i.menuName}</span> × <b>{i.quantity}</b>
            {i.options.length > 0 && <span className="block text-sm font-medium text-primary">{optionText(i.options)}</span>}
          </li>
        ))}
      </ul>
      {o.memo && <p className="mb-3 rounded-md bg-orange-lighter px-3 py-2 text-sm font-medium text-gray-900">💬 {o.memo}</p>}
      <div className="flex flex-wrap items-end justify-between gap-2">
        <span className="min-w-0">
          <span className="block font-medium tabular-nums text-gray-900">{won(o.totalPrice)}</span>
          {o.payment ? (
            <Badge size="sm" variant="flat" color="success" className="mt-1">
              결제 완료 · {o.payment.method || "온라인"}
            </Badge>
          ) : (
            <Badge size="sm" variant="flat" color="danger" className="mt-1">
              카운터 결제
            </Badge>
          )}
        </span>
        <OrderButtons order={o} />
      </div>
    </article>
  );
}

export default function OrderBoard() {
  const { orders, fresh, shop } = useStaff();
  return (
    <>
      <PageHeader title="주문 현황" breadcrumb={[{ name: shop.name, href: "/staff" }, { name: "주문 현황" }]}>
        <Text className="text-sm text-gray-500">새 주문은 자동으로 들어옵니다. 순서대로 눌러 진행하세요.</Text>
      </PageHeader>
      <div className="grid gap-6 lg:grid-cols-3 3xl:gap-8">
        {COLUMNS.map((c) => {
          const list = [...orders.values()].filter((o) => o.status === c.status).sort((a, b) => a.id - b.id);
          return (
            <section key={c.status} aria-label={c.title} className="min-w-0 rounded-xl border border-muted bg-gray-50 p-3 sm:p-4">
              <h3 className="mb-4 flex items-center justify-between px-1 font-lexend text-base font-semibold text-gray-900">
                <span className="flex items-center gap-2">
                  <span className={cn("h-2.5 w-2.5 rounded-full", c.dot)} aria-hidden />
                  {c.title}
                </span>
                <span className="rounded-full bg-gray-0 px-2.5 py-0.5 text-sm tabular-nums text-gray-700 shadow-sm">{list.length}</span>
              </h3>
              <div className="grid gap-3">
                {list.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-gray-300 py-10 text-center text-gray-400">주문 없음</p>
                ) : (
                  list.map((o) => <OrderCard key={o.id} o={o} border={c.border} fresh={fresh.has(o.id)} />)
                )}
              </div>
            </section>
          );
        })}
      </div>
    </>
  );
}
