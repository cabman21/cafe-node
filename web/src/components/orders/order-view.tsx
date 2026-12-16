"use client";
// The template's order details page (ecommerce/order/order-view): a strip with the time, item
// count, total and payment; the items and totals on the left; the status timeline, the pickup
// number and the shop on the right. Shared by customers, staff and HQ.
import { PiCheckBold, PiCreditCardDuotone, PiMoneyDuotone, PiNoteDuotone } from "react-icons/pi";
import { Text, Title } from "rizzui";
import { ORDER_TYPE_LABEL } from "@shared/labels.ts";
import { optionText } from "@shared/options.ts";
import type { Menu, OrderDto } from "@shared/types.ts";
import { Pill, StatusText } from "@/components/ui/bits";
import { TitledBox } from "@/components/ui/cards";
import { tableClass } from "@/components/ui/table";
import cn from "@/lib/cn";
import { dateTime, photo, pickupNo, won } from "@/lib/format";
import { itemCount, paymentText, STATUS_TONE, STEPS } from "@/lib/orders";

function Timeline({ order }: { order: OrderDto }) {
  const at = STEPS.findIndex((s) => s.status === order.status);
  if (order.status === "CANCELED")
    return (
      <div className="w-full py-1">
        <StatusText tone="secondary">취소된 주문</StatusText>
        <Text className="mt-2 text-sm text-gray-500">{order.payment?.refunded ? "결제한 금액은 환불되었어요." : "이 주문은 만들지 않아요."}</Text>
      </div>
    );
  return (
    <div className="ms-2 w-full space-y-7 border-s-2 border-gray-100">
      {STEPS.map((s, i) => (
        <div
          key={s.status}
          aria-current={i === at ? "step" : undefined}
          className={cn(
            "relative ps-6 text-sm font-medium before:absolute before:-start-[9px] before:top-px before:h-5 before:w-5 before:-translate-x-px before:rounded-full before:bg-gray-100 before:content-[''] after:absolute after:-start-px after:top-5 after:h-10 after:w-0.5 after:content-[''] last:after:hidden",
            at > i ? "before:bg-primary after:bg-primary" : "after:hidden",
            at === i && "before:bg-primary",
          )}
        >
          {at >= i && (
            <span className="absolute -start-1.5 top-1 text-white">
              <PiCheckBold className="h-auto w-3" />
            </span>
          )}
          <span className={cn(at >= i ? "text-gray-900" : "text-gray-500")}>{s.label}</span>
          {at === i && <span className="mt-1 block text-[13px] font-normal text-gray-500">{s.text}</span>}
        </div>
      ))}
    </div>
  );
}

export default function OrderView({
  order,
  menus = [],
  message,
  actions,
  highlight = false,
}: {
  order: OrderDto;
  /** For the photos. */
  menus?: Pick<Menu, "id" | "image">[];
  /** A line for the customer about the order now. */
  message?: React.ReactNode;
  /** Buttons for what can be done with the order now. */
  actions?: React.ReactNode;
  highlight?: boolean;
}) {
  const image = (id: number) => photo(menus.find((m) => m.id === id)?.image ?? "");
  const paid = !!order.payment && !order.payment.refunded;

  return (
    <div className="@container">
      <div className="flex flex-wrap justify-center border-b border-t border-gray-300 py-4 font-medium text-gray-700 @5xl:justify-start">
        <span className="my-2 border-e border-muted px-5 py-0.5 first:ps-0 last:border-e-0">{dateTime(order.createdAt)}</span>
        <span className="my-2 border-e border-muted px-5 py-0.5 first:ps-0 last:border-e-0">메뉴 {itemCount(order)}개</span>
        <span className="my-2 border-e border-muted px-5 py-0.5 tabular-nums first:ps-0 last:border-e-0">합계 {won(order.totalPrice)}</span>
        <span className="my-2 ms-5 flex gap-2">
          <Pill tone={STATUS_TONE[order.status]}>{order.statusLabel}</Pill>
          <Pill tone={paid ? "success" : order.payment?.refunded ? "secondary" : "warning"}>{paymentText(order)}</Pill>
        </span>
      </div>

      <div className="items-start pt-10 @5xl:grid @5xl:grid-cols-12 @5xl:gap-7 @6xl:grid-cols-10 @7xl:gap-10">
        <div className="space-y-7 @5xl:col-span-8 @5xl:space-y-10 @6xl:col-span-7">
          {message && (
            <div className={cn("rounded-xl border px-5 py-4 text-base font-medium", highlight ? "border-primary bg-primary-lighter/60 text-primary-dark" : "border-muted text-gray-900")}>{message}</div>
          )}
          {order.memo && (
            <div>
              <span className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-gray-700">
                <PiNoteDuotone className="h-4 w-4" /> 요청사항
              </span>
              <div className="rounded-xl border border-muted px-5 py-3 text-sm leading-[1.85]">{order.memo}</div>
            </div>
          )}

          <div className="pb-5">
            <div className="custom-scrollbar relative overflow-x-auto">
              <table className={cn(tableClass, "min-w-[520px]")}>
                <thead>
                  <tr>
                    <th>메뉴</th>
                    <th className="text-end">단가</th>
                    <th className="text-center">수량</th>
                    <th className="text-end">금액</th>
                  </tr>
                </thead>
                <tbody>
                  {order.items.map((i, k) => (
                    <tr key={k}>
                      <td>
                        <div className="flex items-center gap-3">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={image(i.menuId)} alt="" className="h-12 w-12 shrink-0 rounded-lg bg-gray-100 object-cover" />
                          <div className="min-w-0">
                            <Title as="h6" className="truncate text-sm font-medium">
                              {i.menuName}
                            </Title>
                            {i.options.length > 0 && <Text className="truncate text-[13px] text-gray-500">{optionText(i.options)}</Text>}
                          </div>
                        </div>
                      </td>
                      <td className="text-end tabular-nums">{won(i.unitPrice)}</td>
                      <td className="text-center tabular-nums">{i.quantity}</td>
                      <td className="text-end font-medium tabular-nums text-gray-900">{won(i.unitPrice * i.quantity)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="border-t border-muted pt-7 @5xl:mt-3">
              <div className="ms-auto max-w-lg space-y-6">
                <div className="flex justify-between font-medium">
                  메뉴 금액 <span className="tabular-nums">{won(order.totalPrice)}</span>
                </div>
                <div className="flex justify-between font-medium">
                  {ORDER_TYPE_LABEL[order.type]} <span className="text-gray-500">{order.type === "TAKEOUT" ? "포장해서 가져가요" : "매장에서 먹어요"}</span>
                </div>
                <div className="flex justify-between border-t border-muted pt-5 text-base font-semibold">
                  합계 <span className="font-lexend tabular-nums">{won(order.totalPrice)}</span>
                </div>
              </div>
            </div>
          </div>

          <div>
            <Title as="h3" className="mb-3.5 text-base font-semibold @5xl:mb-5 @7xl:text-lg">
              결제
            </Title>
            <div className="flex items-center justify-between rounded-lg border border-gray-100 px-5 py-5 font-medium shadow-sm @5xl:px-7">
              <div className="flex items-center">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-gray-100 text-gray-700">
                  {order.payment ? <PiCreditCardDuotone className="h-6 w-6" /> : <PiMoneyDuotone className="h-6 w-6" />}
                </span>
                <div className="flex flex-col ps-4">
                  <Text as="span" className="font-lexend text-gray-700">
                    {order.payment ? (order.payment.refunded ? "환불" : "앱 결제") : "카운터 결제"}
                  </Text>
                  <span className="pt-1 text-[13px] font-normal text-gray-500">
                    {order.payment ? `${order.payment.method || "온라인"} · ${dateTime(order.payment.paidAt)}` : "픽업할 때 매장에서 결제해요"}
                  </span>
                </div>
              </div>
              <div className={cn("text-end tabular-nums", order.payment?.refunded && "text-gray-400 line-through")}>{won(order.totalPrice)}</div>
            </div>
          </div>
        </div>

        <div className="space-y-7 pt-8 @container @5xl:col-span-4 @5xl:space-y-10 @5xl:pt-0 @6xl:col-span-3">
          <TitledBox title="주문번호" boxClassName="py-5 @5xl:py-7">
            <p className="text-center font-lexend text-5xl font-bold tracking-wider text-gray-900">{pickupNo(order.number)}</p>
            <Text className="mt-2 text-center text-sm text-gray-500">
              {order.shopName} · {ORDER_TYPE_LABEL[order.type]}
            </Text>
          </TitledBox>
          <TitledBox title="주문 상태" boxClassName="flex py-5 @5xl:py-8">
            <Timeline order={order} />
          </TitledBox>
          {actions && <div className="grid gap-3">{actions}</div>}
        </div>
      </div>
    </div>
  );
}
