// Customer page: "내 주문", this browser's orders with live status.
import type { OrderDto, OrderStatus } from '../types.ts';
import {
  byId,
  errorMessage,
  esc,
  messageOf,
  onOrderEvent,
  optionText,
  ORDER_TYPE_LABEL,
  pickupNo,
  time,
  toast,
  won,
} from './common.ts';
import { customerToken, fetchMyOrders } from './customer.ts';

/** The four steps shown on an order in progress. */
const STEPS: ReadonlyArray<readonly [OrderStatus, string]> = [
  ['RECEIVED', '접수'],
  ['PREPARING', '제조중'],
  ['READY', '픽업대기'],
  ['COMPLETED', '완료'],
];

/** Record<OrderStatus, ...>: add a status and the compiler asks for its message here. */
const MESSAGE: Record<OrderStatus, string> = {
  RECEIVED: '주문이 접수되었어요. 곧 만들기 시작할게요.',
  PREPARING: '정성껏 만들고 있어요.',
  READY: '준비 완료! 매장 카운터에서 주문번호를 말씀해 주세요.',
  COMPLETED: '픽업 완료. 맛있게 드세요!',
  CANCELED: '취소된 주문이에요.',
};

const ACTIVE: ReadonlySet<OrderStatus> = new Set(['RECEIVED', 'PREPARING', 'READY']);

const orders = new Map<number, OrderDto>(); // only this customer's
const newId = Number(new URLSearchParams(location.search).get('new')) || null;

function steps(status: OrderStatus): string {
  const at = STEPS.findIndex(([s]) => s === status);
  return `<div class="steps">${STEPS.map(
    ([, label], i) => `<span class="${i < at ? 'done' : i === at ? 'now' : ''}">${label}</span>`,
  ).join('')}</div>`;
}

/** "카드 결제 완료", "환불 완료", or pay at the counter. */
function totalLabel(o: OrderDto): string {
  if (o.payment) {
    if (o.payment.refunded) return '환불 완료';
    return `${o.payment.method || '온라인'} 결제 완료`;
  }
  return o.status === 'CANCELED' ? '취소 금액' : '결제 금액 (카운터)';
}

function card(o: OrderDto): string {
  const active = ACTIVE.has(o.status);
  return `
    <article class="order ${o.status} ${o.id === newId && active ? 'highlight' : ''}">
      <div class="top">
        <div class="pickup">주문번호<b>${pickupNo(o.number)}</b></div>
        <div class="meta muted">
          <b class="shop-name">${esc(o.shopName)}</b><br>
          <span class="tag type ${o.type}">${ORDER_TYPE_LABEL[o.type]}</span>
          ${time(o.createdAt)}
        </div>
      </div>
      <div class="msg">${MESSAGE[o.status]}</div>
      ${active ? steps(o.status) : ''}
      <ul class="items">
        ${o.items
          .map(
            (i) => `
          <li>
            <span>${esc(i.menuName)} × ${i.quantity}
              ${i.options.length ? `<span class="opts">${esc(optionText(i.options))}</span>` : ''}
            </span>
            <span class="price">${won(i.unitPrice * i.quantity)}</span>
          </li>`,
          )
          .join('')}
      </ul>
      ${o.memo ? `<div class="memo-line muted">요청사항: ${esc(o.memo)}</div>` : ''}
      <div class="total"><span>${totalLabel(o)}</span><span class="price">${won(o.totalPrice)}</span></div>
      ${o.status === 'RECEIVED' ? `<div class="actions"><button class="ghost danger" data-cancel="${o.id}">주문 취소</button></div>` : ''}
    </article>`;
}

function render(): void {
  const all = [...orders.values()].sort((a, b) => b.id - a.id);
  const active = all.filter((o) => ACTIVE.has(o.status));
  const past = all.filter((o) => !ACTIVE.has(o.status));
  const el = byId('list');

  if (all.length === 0) {
    el.innerHTML = `
      <div class="empty">
        <p class="muted">아직 주문이 없어요.</p>
        <a class="primary" href="/">메뉴 보러 가기</a>
      </div>`;
    return;
  }
  el.innerHTML =
    `<h2>진행 중인 주문 (${active.length})</h2>` +
    (active.length ? active.map(card).join('') : '<p class="muted">진행 중인 주문이 없어요.</p>') +
    (past.length ? `<h2>지난 주문</h2><div class="past">${past.map(card).join('')}</div>` : '');

  el.querySelectorAll<HTMLButtonElement>('[data-cancel]').forEach((b) =>
    b.addEventListener('click', () => void cancel(Number(b.dataset.cancel), b)),
  );
}

async function cancel(id: number, btn: HTMLButtonElement): Promise<void> {
  const o = orders.get(id);
  const refund = o?.payment && !o.payment.refunded ? ` 결제한 ${won(o.totalPrice)}은 바로 환불돼요.` : '';
  if (!o || !confirm(`주문번호 ${pickupNo(o.number)}을(를) 취소할까요?${refund}`)) return;
  btn.disabled = true;
  const res = await fetch(`/api/orders/${id}/cancel`, {
    method: 'POST',
    headers: { 'Customer-Token': customerToken() },
  });
  if (!res.ok) {
    toast(await errorMessage(res, '취소하지 못했습니다.'));
    await load();
    return;
  }
  // The new status arrives on the live stream, which re-renders and says so.
}

async function load(): Promise<void> {
  try {
    const list = await fetchMyOrders();
    orders.clear();
    for (const o of list) orders.set(o.id, o);
    render();
  } catch (e) {
    toast(messageOf(e));
  }
}

/** Short buzz and a sound, so a customer with the phone in a pocket notices. */
function alertReady(o: OrderDto): void {
  toast(`주문번호 ${pickupNo(o.number)} 준비 완료! 카운터에서 받아 가세요.`);
  navigator.vibrate?.([200, 100, 200]);
  document.title = `🔔 ${pickupNo(o.number)} 준비 완료`;
}

// Live updates of this customer's orders only.
function connect(): void {
  const es = new EventSource(`/api/orders/mine/stream?token=${encodeURIComponent(customerToken())}`);
  // Fired on every (re)connect: reload so nothing missed while offline is lost.
  es.addEventListener('connected', () => void load());
  onOrderEvent(es, 'order-updated', (order) => {
    orders.set(order.id, order);
    render();
    if (order.status === 'READY') alertReady(order);
    if (order.status === 'CANCELED') toast(`주문번호 ${pickupNo(order.number)}이(가) 취소되었어요.`);
  });
  // An order placed from another tab of this browser.
  onOrderEvent(es, 'order-created', (order) => {
    orders.set(order.id, order);
    render();
  });
}

connect();
