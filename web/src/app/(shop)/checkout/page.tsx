"use client";
// Checkout, as the template's checkout page: order details on the left (pickup shop, eat in or
// take away, a note, how to pay), the order summary on the right. Four visits:
//   /checkout                       from the cart: order (pay at the counter) or pay online
//   /checkout?id=co_…               pay a checkout again (after a failed or canceled payment)
//   /checkout?result=success&…      back from Toss after paying: confirm, then the order
//   /checkout?result=fail&id=…      back from Toss without paying: say why, offer to try again
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { PiArrowCounterClockwiseBold, PiCheckCircleDuotone, PiHourglassDuotone, PiStorefrontDuotone, PiWarningCircleDuotone } from "react-icons/pi";
import { Alert, Button, Loader, Text, Textarea, Title } from "rizzui";
import { ORDER_TYPE_LABEL } from "@shared/labels.ts";
import { optionText } from "@shared/options.ts";
import type { CheckoutDto, OrderDto, OrderType } from "@shared/types.ts";
import OrderProducts from "@/components/shop/order-products";
import { useShop } from "@/components/shop/context";
import { Skeleton } from "@/components/ui/bits";
import PageHeader from "@/components/ui/page-header";
import { errorMessage } from "@/lib/api";
import cn from "@/lib/cn";
import { customerHeaders, priceCart, shopHome, useCart } from "@/lib/customer";
import { photo, won } from "@/lib/format";
import { notify } from "@/lib/notify";
import { useQuery } from "@/lib/query";
import { CANCELED_CODES, type TossWidgets, tossWidgets } from "@/lib/toss";

const MAX_MEMO = 50;
const TYPES: { value: OrderType; label: string; text: string }[] = [
  { value: "TAKEOUT", label: "포장", text: "가지고 갈게요" },
  { value: "DINE_IN", label: "매장", text: "매장에서 먹을게요" },
];

async function fetchCheckout(id: string): Promise<CheckoutDto> {
  const res = await fetch(`/api/checkouts/${encodeURIComponent(id)}`, { headers: customerHeaders() });
  if (!res.ok) throw new Error(await errorMessage(res, "결제 정보를 불러오지 못했습니다."));
  return (await res.json()) as CheckoutDto;
}

const orderPage = (id: number) => `/orders/view?id=${id}&new=1`;

// ---------------------------------------------------------------- a state screen

type StateView = { icon: "wait" | "warn" | "back" | "done"; title: string; text?: string; actions?: React.ReactNode };

function StateScreen({ s }: { s: StateView }) {
  const Icon = { wait: PiHourglassDuotone, warn: PiWarningCircleDuotone, back: PiArrowCounterClockwiseBold, done: PiCheckCircleDuotone }[s.icon];
  return (
    <div className="mx-auto flex max-w-md flex-col items-center py-16 text-center">
      <span className={cn("mb-6 inline-flex h-16 w-16 items-center justify-center rounded-full", s.icon === "warn" ? "bg-red-lighter text-red" : "bg-primary-lighter text-primary")}>
        {s.icon === "wait" ? <Loader variant="spinner" size="lg" /> : <Icon className="h-8 w-8" />}
      </span>
      <Title as="h2" className="text-xl font-semibold">
        {s.title}
      </Title>
      {s.text && <Text className="mt-2 whitespace-pre-line text-gray-500">{s.text}</Text>}
      {s.actions && <div className="mt-8 flex flex-wrap justify-center gap-3">{s.actions}</div>}
    </div>
  );
}

// ---------------------------------------------------------------- the form

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <Title as="h3" className="mb-3.5 text-base font-semibold @5xl:mb-5 4xl:text-lg">
        {title}
      </Title>
      {children}
    </section>
  );
}

export default function CheckoutPage() {
  const router = useRouter();
  const query = useQuery();
  const { shop, shopId, menus, payment, reload, refreshOrders } = useShop();
  const cart = useCart();
  const [type, setType] = useState<OrderType>("TAKEOUT");
  const [memo, setMemo] = useState("");
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState<StateView>();
  /** Paying a checkout made earlier (?id=). */
  const [again, setAgain] = useState<CheckoutDto>();
  const widgets = useRef<TossWidgets>();
  const [widgetReady, setWidgetReady] = useState(false);
  const [widgetError, setWidgetError] = useState<string>();
  const started = useRef(false);

  const lines = priceCart(cart.lines, menus);
  const total = again ? again.amount : lines.reduce((n, l) => n + (l.price ?? 0) * l.line.quantity, 0);
  const blocked = !again && lines.some((l) => l.price === null);
  const closed = !!shop && !shop.ordering;
  const result = query?.get("result");
  const online = payment.online && !!payment.clientKey;

  // ---- back from Toss, or paying an earlier checkout
  useEffect(() => {
    if (!query || started.current) return;
    started.current = true;
    const id = query.get("id");
    if (result === "success") void confirm(query.get("orderId") ?? "", query.get("paymentKey") ?? "", Number(query.get("amount")));
    else if (result === "fail") void failed(id ?? query.get("orderId"), query.get("code") ?? "", query.get("message") ?? "");
    else if (id)
      fetchCheckout(id).then(
        (c) => {
          if (c.status === "PAID" && c.orderId !== null) router.replace(orderPage(c.orderId));
          else if (c.status === "FAILED") setState({ icon: "warn", title: "이 결제는 진행할 수 없어요", text: "장바구니에서 다시 주문해 주세요.", actions: cartButton(c.shopId) });
          else setAgain(c);
        },
        (e: Error) => setState({ icon: "warn", title: "결제를 시작할 수 없어요", text: e.message, actions: cartButton() }),
      );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  const cartButton = (id?: string | null) => (
    <Link href={shopHome(id ?? shopId)}>
      <Button as="span">메뉴로 돌아가기</Button>
    </Link>
  );

  async function confirm(id: string, paymentKey: string, amount: number) {
    setState({ icon: "wait", title: "결제를 확인하고 있어요", text: "창을 닫지 말고 잠시만 기다려 주세요." });
    const res = await fetch(`/api/checkouts/${encodeURIComponent(id)}/confirm`, {
      method: "POST",
      headers: customerHeaders(true),
      body: JSON.stringify({ paymentKey, amount }),
    }).catch(() => undefined);
    if (res?.ok) {
      const order = (await res.json()) as OrderDto;
      cart.clear(); // paid: the cart is now an order
      refreshOrders();
      router.replace(orderPage(order.id));
      return;
    }
    const message = res ? await errorMessage(res, "결제를 확인하지 못했습니다.") : "인터넷 연결을 확인해 주세요.";
    // No answer, or a payment company problem: it may have gone through, so checking again is
    // safe (never charged twice). Otherwise it was refused and no money was taken.
    if (!res || res.status >= 500) {
      setState({
        icon: "warn",
        title: "결제 확인이 늦어지고 있어요",
        text: message,
        actions: <Button onClick={() => void confirm(id, paymentKey, amount)}>다시 확인하기</Button>,
      });
      return;
    }
    const c = await fetchCheckout(id).catch(() => undefined);
    if (c?.status === "PAID" && c.orderId !== null) {
      router.replace(orderPage(c.orderId));
      return;
    }
    setState({ icon: "warn", title: "결제하지 못했어요", text: `${message}\n돈은 나가지 않았어요.`, actions: cartButton(c?.shopId) });
  }

  async function failed(id: string | null, code: string, message: string) {
    const c = id ? await fetchCheckout(id).catch(() => undefined) : undefined;
    const actions = (
      <>
        {c?.status === "PENDING" && (
          <Button onClick={() => (window.location.href = `/checkout?id=${encodeURIComponent(c.id)}`)}>다시 결제하기</Button>
        )}
        <Link href="/cart">
          <Button as="span" variant="outline">
            장바구니로
          </Button>
        </Link>
      </>
    );
    if (CANCELED_CODES.has(code)) setState({ icon: "back", title: "결제를 취소했어요", text: "돈은 나가지 않았어요.", actions });
    else setState({ icon: "warn", title: "결제하지 못했어요", text: message || "결제가 완료되지 않았어요. 돈은 나가지 않았어요.", actions });
  }

  // ---- the Toss payment widget (online payment only)
  const showForm = !!query && !result && !state;
  useEffect(() => {
    if (!showForm || !online || widgets.current || total <= 0) return;
    let gone = false;
    tossWidgets(payment.clientKey!)
      .then(async (w) => {
        await w.setAmount({ currency: "KRW", value: total });
        await Promise.all([
          w.renderPaymentMethods({ selector: "#payment-method", variantKey: "DEFAULT" }),
          w.renderAgreement({ selector: "#agreement", variantKey: "AGREEMENT" }),
        ]);
        if (gone) return;
        widgets.current = w;
        setWidgetReady(true);
      })
      .catch((e: { message?: string }) => !gone && setWidgetError(e.message ?? "결제 수단을 불러오지 못했어요."));
    return () => {
      gone = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showForm, online, total > 0]);

  useEffect(() => {
    if (widgetReady && total > 0) void widgets.current?.setAmount({ currency: "KRW", value: total });
  }, [widgetReady, total]);

  // ---- placing the order
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      let checkout = again;
      if (!checkout) {
        const res = await fetch(online ? "/api/checkouts" : "/api/orders", {
          method: "POST",
          headers: customerHeaders(true),
          body: JSON.stringify({ shopId: shop?.id, type, memo, items: cart.lines.map((l) => ({ menuId: l.menuId, quantity: l.quantity, options: l.picks })) }),
        });
        if (!res.ok) throw new Error(await errorMessage(res, "주문하지 못했습니다."));
        if (!online) {
          const order = (await res.json()) as OrderDto;
          cart.clear();
          refreshOrders();
          router.push(orderPage(order.id));
          return;
        }
        checkout = (await res.json()) as CheckoutDto;
      }
      const w = widgets.current;
      if (!w) throw new Error("결제 수단을 불러오는 중이에요. 잠시 후 다시 눌러 주세요.");
      // The server priced the cart; the widget charges exactly that.
      if (checkout.amount !== total) await w.setAmount({ currency: "KRW", value: checkout.amount });
      await w.requestPayment({
        orderId: checkout.id,
        orderName: checkout.orderName,
        // Toss adds paymentKey, orderId and amount (success) or code and message (fail).
        successUrl: `${window.location.origin}/checkout?result=success`,
        failUrl: `${window.location.origin}/checkout?result=fail&id=${encodeURIComponent(checkout.id)}`,
      });
    } catch (err) {
      const x = err as { code?: string; message?: string };
      // On a computer the payment window can close without leaving the page.
      notify(x.code && CANCELED_CODES.has(x.code) ? "결제를 취소했어요." : (x.message ?? "주문하지 못했습니다."));
      // A menu may have just sold out, or the shop paused: show why.
      if (!x.code) await reload();
    } finally {
      setBusy(false);
    }
  }

  // Back from the payment page, the browser may show this page as it was left.
  useEffect(() => {
    const onShow = (e: PageTransitionEvent) => {
      if (!e.persisted) return;
      setBusy(false);
      cart.reload();
    };
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const header = <PageHeader title={online ? "주문·결제" : "주문하기"} breadcrumb={[{ name: "메뉴", href: shopHome(shopId) }, { name: "장바구니", href: "/cart" }, { name: online ? "주문·결제" : "주문하기" }]} />;

  if (state)
    return (
      <>
        {header}
        <StateScreen s={state} />
      </>
    );
  if (!query || result || (query.get("id") && !again))
    return (
      <>
        {header}
        <StateScreen s={{ icon: "wait", title: "불러오고 있어요" }} />
      </>
    );
  if (!again && cart.loaded && cart.lines.length === 0)
    return (
      <>
        {header}
        <StateScreen s={{ icon: "back", title: "장바구니가 비어 있어요", text: "메뉴를 골라 담아 주세요.", actions: cartButton() }} />
      </>
    );

  const shopName = again?.shopName ?? shop?.name;
  const submitText = closed && !again
    ? "지금은 주문할 수 없어요"
    : blocked
      ? "품절·변경된 메뉴를 빼 주세요"
      : online
        ? `${won(total)} 결제하기`
        : `${won(total)} 주문하기`;

  return (
    <>
      {header}
      <form onSubmit={submit} className="mx-auto flex w-full max-w-[1536px] flex-grow flex-col @container">
        <div className="items-start @5xl:grid @5xl:grid-cols-12 @5xl:gap-7 @6xl:grid-cols-10 @7xl:gap-10">
          <div className="gap-4 border-muted @container @5xl:col-span-8 @5xl:border-e @5xl:pb-12 @5xl:pe-7 @6xl:col-span-7 @7xl:pe-12">
            <div className="flex flex-col gap-7 @5xl:gap-9">
              <Section title="픽업 매장">
                <div className="flex items-center justify-between gap-3 rounded-lg border border-muted p-4 @sm:px-6">
                  <span className="flex min-w-0 items-center gap-3">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-primary-lighter text-primary">
                      <PiStorefrontDuotone className="h-6 w-6" />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate font-semibold text-gray-900">{shopName ?? "-"}</span>
                      {shop && !again && (
                        <span className="block truncate text-sm text-gray-500">
                          {shop.openTime} ~ {shop.closeTime}
                          {shop.address && ` · ${shop.address}`}
                        </span>
                      )}
                    </span>
                  </span>
                  {!again && (
                    <Link href="/shops" className="shrink-0 text-sm font-medium text-primary underline hover:text-gray-1000">
                      바꾸기
                    </Link>
                  )}
                </div>
                {closed && !again && (
                  <Alert color="warning" variant="flat" className="mt-3">
                    {shop?.notice}
                  </Alert>
                )}
              </Section>

              <Section title="주문 방식">
                {again ? (
                  <Text className="rounded-lg border border-muted p-4 font-medium text-gray-900">{ORDER_TYPE_LABEL[again.type]}</Text>
                ) : (
                  <div className="grid grid-cols-2 gap-4" role="radiogroup" aria-label="주문 방식">
                    {TYPES.map((t) => (
                      <label
                        key={t.value}
                        className={cn(
                          "flex cursor-pointer flex-col rounded-lg border border-muted p-4 transition-colors hover:border-gray-900 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary/40",
                          type === t.value && "border-primary ring-1 ring-primary",
                        )}
                      >
                        <input type="radio" name="type" value={t.value} checked={type === t.value} onChange={() => setType(t.value)} className="sr-only" />
                        <span className="font-semibold text-gray-900">{t.label}</span>
                        <span className="mt-1 text-sm text-gray-500">{t.text}</span>
                      </label>
                    ))}
                  </div>
                )}
              </Section>

              <Section title="요청사항">
                {again ? (
                  <Text className="rounded-lg border border-muted p-4 text-gray-700">{again.memo || "없음"}</Text>
                ) : (
                  <Textarea
                    aria-label="요청사항"
                    placeholder="예) 얼음 적게, 시럽 조금만"
                    maxLength={MAX_MEMO}
                    value={memo}
                    onChange={(e) => setMemo(e.target.value)}
                    helperText={`${[...memo].length}/${MAX_MEMO}`}
                    textareaClassName="h-24"
                  />
                )}
              </Section>

              <Section title="결제 수단">
                {online ? (
                  <div className="rounded-lg border border-muted">
                    {payment.test && (
                      <Text className="border-b border-muted bg-orange-lighter/60 px-4 py-2.5 text-sm text-orange-dark">테스트 결제예요. 실제로 돈이 나가지 않아요.</Text>
                    )}
                    {widgetError ? (
                      <Alert color="danger" variant="flat" className="m-4">
                        {widgetError}
                      </Alert>
                    ) : (
                      !widgetReady && <Skeleton className="m-4 h-40" />
                    )}
                    <div id="payment-method" />
                    <div id="agreement" />
                  </div>
                ) : (
                  <div className="rounded-lg border border-muted p-4 @sm:px-6">
                    <Text className="font-semibold text-gray-900">매장 카운터에서 결제</Text>
                    <Text className="mt-1 text-sm text-gray-500">주문번호를 말씀하시고 카운터에서 결제해 주세요.</Text>
                  </div>
                )}
              </Section>
            </div>
          </div>

          {/* The template's OrderSummery */}
          <div className="sticky top-24 mt-8 @5xl:col-span-4 @5xl:mt-0 @6xl:col-span-3 2xl:top-28">
            <Title as="h4" className="mb-3 font-semibold">
              주문 내역
            </Title>
            <div className="rounded-lg border border-muted p-4 @xs:p-6 @5xl:rounded-none @5xl:border-none @5xl:px-0">
              <div className="flex justify-between border-b border-muted pb-4 @xs:pb-6">
                메뉴 {again ? again.items.reduce((n, i) => n + i.quantity, 0) : cart.count}개
                {!again && (
                  <Link href="/cart" className="text-primary underline hover:text-gray-1000">
                    장바구니 수정
                  </Link>
                )}
              </div>
              <div className="pt-4 @xl:pt-6">
                {again ? (
                  <div className="mb-5 grid gap-4 border-b border-muted pb-5">
                    {again.items.map((i, k) => {
                      const m = menus.find((x) => x.id === i.menuId);
                      return (
                        <div key={k} className="flex items-start gap-3">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={photo(m?.image ?? "")} alt="" className="h-16 w-16 shrink-0 rounded-lg bg-gray-100 object-cover" />
                          <div className="min-w-0 flex-1">
                            <div className="flex justify-between gap-2 text-sm">
                              <span className="truncate font-medium text-gray-900">
                                {i.menuName} <span className="font-normal text-gray-500">× {i.quantity}</span>
                              </span>
                              <span className="font-semibold tabular-nums text-gray-900">{won(i.unitPrice * i.quantity)}</span>
                            </div>
                            {i.options.length > 0 && <Text className="mt-0.5 text-[13px] text-gray-500">{optionText(i.options)}</Text>}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <OrderProducts lines={lines} className="mb-5 border-b border-muted pb-5" />
                )}
                <div className="mb-4 flex items-center justify-between">
                  메뉴 금액
                  <Text as="span" className="font-medium tabular-nums text-gray-900">
                    {won(total)}
                  </Text>
                </div>
                <div className="flex items-center justify-between border-t border-muted py-4 text-base font-bold text-gray-1000">
                  합계
                  <span className="font-lexend tabular-nums">{won(total)}</span>
                </div>
                <Button
                  type="submit"
                  isLoading={busy}
                  disabled={(closed && !again) || blocked || total <= 0 || (online && !widgetReady)}
                  className="mt-3 w-full text-base @md:h-12"
                >
                  {submitText}
                </Button>
                {!online && <Text className="mt-3 text-center text-xs text-gray-500">주문하면 매장에 바로 전달돼요.</Text>}
              </div>
            </div>
          </div>
        </div>
      </form>
    </>
  );
}
