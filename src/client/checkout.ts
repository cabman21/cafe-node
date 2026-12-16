// Payment page. Three visits, told apart by the address:
//   ?id=co_…                     pay: order summary and the Toss payment widget
//   ?result=success&orderId=…    back from Toss after paying: the server confirms, then "내 주문"
//   ?result=fail&id=…&code=…     back from Toss without paying: say why, offer to try again
import type { CheckoutDto, OrderDto, PaymentConfig } from '../types.ts';
import { saveCart } from './cart.ts';
import { byId, errorMessage, esc, optionText, ORDER_TYPE_LABEL, readJson, toast, won } from './common.ts';
import { customerToken } from './customer.ts';

// ---- Toss Payments SDK v2, loaded by a <script> tag in checkout.html (only what this page uses) ----
interface TossWidgets {
  setAmount(amount: { currency: 'KRW'; value: number }): Promise<void>;
  renderPaymentMethods(options: { selector: string; variantKey?: string }): Promise<unknown>;
  renderAgreement(options: { selector: string; variantKey?: string }): Promise<unknown>;
  requestPayment(request: { orderId: string; orderName: string; successUrl: string; failUrl: string }): Promise<void>;
}
type TossPaymentsFn = ((clientKey: string) => { widgets(options: { customerKey: string }): TossWidgets }) & {
  ANONYMOUS?: string;
};
declare global {
  interface Window {
    TossPayments?: TossPaymentsFn;
  }
}

/** The payment window was closed or canceled by the customer: not an error worth alarming them. */
const CANCELED_CODES = new Set(['PAY_PROCESS_CANCELED', 'USER_CANCEL']);

const params = new URLSearchParams(location.search);
const headers = { 'Content-Type': 'application/json', 'Customer-Token': customerToken() };

function backTo(shopId?: string): string {
  return shopId ? `/?shop=${encodeURIComponent(shopId)}` : '/';
}

function showState(icon: string, title: string, text: string, buttons = ''): void {
  byId('pay').hidden = true;
  byId('state').hidden = false;
  byId('stateIcon').innerHTML = icon;
  byId('stateTitle').textContent = title;
  byId('stateText').textContent = text;
  byId('stateBtns').innerHTML = buttons;
}

const spinner = '<div class="spinner" aria-hidden="true"></div>';
const cartButton = (shopId?: string): string => `<a class="primary" href="${esc(backTo(shopId))}">장바구니로 돌아가기</a>`;

async function fetchCheckout(id: string): Promise<CheckoutDto> {
  const res = await fetch(`/api/checkouts/${encodeURIComponent(id)}`, { headers });
  if (!res.ok) throw new Error(await errorMessage(res, '결제 정보를 불러오지 못했습니다.'));
  return readJson<CheckoutDto>(res);
}

// ---------------------------------------------------------------- pay

async function pay(id: string): Promise<void> {
  showState(spinner, '결제 화면을 준비하고 있어요', '');
  let checkout: CheckoutDto;
  let config: PaymentConfig;
  try {
    [checkout, config] = await Promise.all([fetchCheckout(id), fetch('/api/payments/config').then((r) => readJson<PaymentConfig>(r))]);
  } catch (e) {
    showState('⚠️', '결제를 시작할 수 없어요', e instanceof Error ? e.message : '', cartButton());
    return;
  }
  byId<HTMLAnchorElement>('backLink').href = backTo(checkout.shopId);
  if (checkout.status === 'PAID' && checkout.orderId !== null) {
    location.replace(`/orders.html?new=${checkout.orderId}`);
    return;
  }
  if (checkout.status === 'FAILED' || !config.online || !config.clientKey) {
    showState('⚠️', '이 결제는 진행할 수 없어요', '장바구니에서 다시 결제해 주세요.', cartButton(checkout.shopId));
    return;
  }

  // Order summary.
  byId('shopName').textContent = checkout.shopName;
  byId('orderType').textContent = ORDER_TYPE_LABEL[checkout.type];
  byId('orderType').classList.add(checkout.type);
  byId('items').innerHTML = checkout.items
    .map(
      (i) => `<li><span>${esc(i.menuName)} × ${i.quantity}${i.options.length ? `<span class="opts">${esc(optionText(i.options))}</span>` : ''}</span>
        <span class="price">${won(i.unitPrice * i.quantity)}</span></li>`,
    )
    .join('');
  if (checkout.memo) {
    byId('memo').hidden = false;
    byId('memo').textContent = `요청사항: ${checkout.memo}`;
  }
  byId('amount').textContent = won(checkout.amount);
  byId('testNote').hidden = !config.test;
  byId('state').hidden = true;
  byId('pay').hidden = false;

  const TossPayments = window.TossPayments;
  if (!TossPayments) {
    showState('⚠️', '결제 모듈을 불러오지 못했어요', '인터넷 연결을 확인하고 다시 시도해 주세요.', `<a class="primary" href="">다시 시도</a>${cartButton(checkout.shopId)}`);
    return;
  }
  const payBtn = byId<HTMLButtonElement>('payBtn');
  try {
    const widgets = TossPayments(config.clientKey).widgets({ customerKey: TossPayments.ANONYMOUS ?? 'ANONYMOUS' });
    await widgets.setAmount({ currency: 'KRW', value: checkout.amount });
    await Promise.all([
      widgets.renderPaymentMethods({ selector: '#payment-method', variantKey: 'DEFAULT' }),
      widgets.renderAgreement({ selector: '#agreement', variantKey: 'AGREEMENT' }),
    ]);
    payBtn.disabled = false;
    payBtn.textContent = `${won(checkout.amount)} 결제하기`;
    payBtn.addEventListener('click', () => {
      payBtn.disabled = true;
      widgets
        .requestPayment({
          orderId: checkout.id,
          orderName: checkout.orderName,
          // Toss adds paymentKey, orderId and amount (success) or code and message (fail).
          successUrl: `${location.origin}/checkout.html?result=success`,
          failUrl: `${location.origin}/checkout.html?result=fail&id=${encodeURIComponent(checkout.id)}`,
        })
        .catch((e: { code?: string; message?: string }) => {
          // On a computer the payment window can close without leaving the page.
          toast(e.code && CANCELED_CODES.has(e.code) ? '결제를 취소했어요.' : (e.message ?? '결제를 진행하지 못했습니다.'));
          payBtn.disabled = false;
        });
    });
  } catch (e) {
    const message = typeof e === 'object' && e !== null && 'message' in e ? String(e.message) : '';
    showState('⚠️', '결제 수단을 불러오지 못했어요', message, cartButton(checkout.shopId));
  }
}

// ---------------------------------------------------------------- back from Toss: paid

async function confirm(id: string, paymentKey: string, amount: number): Promise<void> {
  showState(spinner, '결제를 확인하고 있어요', '창을 닫지 말고 잠시만 기다려 주세요.');
  const res = await fetch(`/api/checkouts/${encodeURIComponent(id)}/confirm`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ paymentKey, amount }),
  }).catch(() => undefined);

  if (res?.ok) {
    const order = await readJson<OrderDto>(res);
    saveCart([]); // paid: the cart is now an order
    location.replace(`/orders.html?new=${order.id}`);
    return;
  }
  const message = res ? await errorMessage(res, '결제를 확인하지 못했습니다.') : '인터넷 연결을 확인해 주세요.';
  // No answer or a payment company problem: the payment may have gone through, so checking
  // again is safe (it is never charged twice). Otherwise it was refused: no money was taken.
  if (!res || res.status >= 500) {
    showState('⏳', '결제 확인이 늦어지고 있어요', message, `<button class="primary" id="retryBtn">다시 확인하기</button>`);
    byId('retryBtn').addEventListener('click', () => void confirm(id, paymentKey, amount));
    return;
  }
  const checkout = await fetchCheckout(id).catch(() => undefined);
  if (checkout?.status === 'PAID' && checkout.orderId !== null) {
    location.replace(`/orders.html?new=${checkout.orderId}`);
    return;
  }
  showState('⚠️', '결제하지 못했어요', `${message} 돈은 나가지 않았어요.`, cartButton(checkout?.shopId));
}

// ---------------------------------------------------------------- back from Toss: not paid

async function failed(id: string | null, code: string, message: string): Promise<void> {
  const checkout = id ? await fetchCheckout(id).catch(() => undefined) : undefined;
  const again =
    checkout?.status === 'PENDING' ? `<a class="primary" href="/checkout.html?id=${encodeURIComponent(checkout.id)}">다시 결제하기</a>` : '';
  const back = `<a class="ghost" href="${esc(backTo(checkout?.shopId))}">장바구니로</a>`;
  if (CANCELED_CODES.has(code)) showState('↩️', '결제를 취소했어요', '돈은 나가지 않았어요.', again + back);
  else showState('⚠️', '결제하지 못했어요', message || '결제가 완료되지 않았어요. 돈은 나가지 않았어요.', again + back);
}

// ---------------------------------------------------------------- start

const result = params.get('result');
if (result === 'success') {
  void confirm(params.get('orderId') ?? '', params.get('paymentKey') ?? '', Number(params.get('amount')));
} else if (result === 'fail') {
  void failed(params.get('id') ?? params.get('orderId'), params.get('code') ?? '', params.get('message') ?? '');
} else {
  const id = params.get('id');
  if (id) void pay(id);
  else showState('⚠️', '결제할 주문이 없어요', '메뉴에서 장바구니에 담고 결제해 주세요.', cartButton());
}
