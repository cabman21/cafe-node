// Online payment: checkout -> pay -> confirm -> order, refunds on cancel, and what can go wrong
// in between. A fake payment company stands in for Toss Payments.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { createApp } from '../src/app.ts';
import { PaymentError } from '../src/payments.ts';
import type { Payment, PaymentGateway } from '../src/payments.ts';
import { createStore } from '../src/store.ts';
import type { CheckoutDto, ErrorBody, OrderDto, PaymentConfig } from '../src/types.ts';

/** 12:00 in Seoul. */
const NOON = new Date('2026-12-15T03:00:00Z');

interface FakeOptions {
  /** Thrown by the next confirm. */
  confirmError?: PaymentError;
  /** Payment status the next confirm returns (default DONE). */
  status?: string;
  /** Thrown by cancel. */
  cancelError?: PaymentError;
  /** cancel waits for this before finishing. */
  cancelGate?: Promise<void>;
}

/** A payment company that records what it was asked and does what the test says. */
function fakeGateway() {
  const confirms: { paymentKey: string; orderId: string; amount: number }[] = [];
  const cancels: { paymentKey: string; reason: string; requestId: string }[] = [];
  const next: FakeOptions = {};
  const gateway: PaymentGateway = {
    clientKey: 'test_gck_fake',
    async confirm(r): Promise<Payment> {
      confirms.push(r);
      const err = next.confirmError;
      next.confirmError = undefined;
      if (err) throw err;
      return { paymentKey: r.paymentKey, method: '카드', amount: r.amount, status: next.status ?? 'DONE', approvedAt: NOON.toISOString() };
    },
    async cancel(paymentKey, reason, requestId) {
      cancels.push({ paymentKey, reason, requestId });
      if (next.cancelGate) await next.cancelGate;
      if (next.cancelError) throw next.cancelError;
    },
  };
  return { gateway, confirms, cancels, next };
}

/** A store with online payment and one shop open all day. */
function setup() {
  let clock = NOON;
  const fake = fakeGateway();
  const store = createStore({ now: () => clock, payments: fake.gateway });
  store.shops.create({ id: 'gn', name: '강남점', pin: '1234', openTime: '00:00', closeTime: '00:00' });
  const token = randomUUID();
  const cart = {
    shopId: 'gn',
    // 아메리카노 4,500 x2 + 카페라떼 라지 6,000 = 15,000
    items: [
      { menuId: 1, quantity: 2 },
      { menuId: 2, quantity: 1, options: { size: ['L'] } },
    ],
    type: 'TAKEOUT',
    memo: '얼음 적게',
  };
  return {
    store,
    fake,
    token,
    cart,
    checkout: (): CheckoutDto => store.createCheckout(cart, token),
    pay: (c: CheckoutDto, amount = c.amount): Promise<OrderDto> => store.confirmCheckout(c.id, token, `pk_${c.id}`, amount),
    later: (minutes: number): void => {
      clock = new Date(clock.getTime() + minutes * 60_000);
    },
  };
}

/** Asserts `promise` fails with this HTTP status and a message matching `pattern`. */
async function rejects(promise: Promise<unknown>, status: number, pattern: RegExp): Promise<void> {
  await assert.rejects(promise, (e: { status: number; message: string }) => {
    assert.equal(e.status, status, e.message);
    assert.match(e.message, pattern);
    return true;
  });
}

test('without payment keys, customers pay at the counter as before', () => {
  const store = createStore({ now: () => NOON });
  assert.deepEqual(store.paymentConfig(), { online: false });
  assert.throws(() => store.createCheckout({}, randomUUID()), /카운터/);
  store.close();
});

test('a checkout fixes the price but is not an order until it is paid', async () => {
  const { store, fake, token, cart, checkout, pay } = setup();
  assert.deepEqual(store.paymentConfig(), { online: true, clientKey: 'test_gck_fake', test: true });
  assert.throws(() => store.createOrder(cart, token), /결제해야 주문/, 'no unpaid orders when payment is on');

  const c = checkout();
  assert.match(c.id, /^co_[0-9a-f]{32}$/, 'a valid Toss orderId');
  assert.equal(c.amount, 15000);
  assert.equal(c.orderName, '아메리카노 외 2건');
  assert.equal(c.status, 'PENDING');
  assert.deepEqual(store.listActive('gn'), [], 'staff do not see it');
  assert.equal(store.sales.report(store.sales.query({})).summary.orders, 0, 'not in the sales');

  const order = await pay(c);
  assert.deepEqual(fake.confirms, [{ paymentKey: `pk_${c.id}`, orderId: c.id, amount: 15000 }]);
  assert.equal(order.status, 'RECEIVED');
  assert.equal(order.number, 1);
  assert.equal(order.totalPrice, 15000);
  assert.equal(order.memo, '얼음 적게');
  assert.deepEqual(order.payment, { method: '카드', paidAt: NOON.toISOString(), refunded: false });
  assert.equal('paymentKey' in order, false, 'the payment key never leaves the server');
  assert.deepEqual(store.listActive('gn').map((o) => o.id), [order.id]);
  assert.deepEqual(store.listMine(token).map((o) => o.id), [order.id]);
  assert.equal(store.sales.report(store.sales.query({})).summary.revenue, 15000);

  // Coming back to the success page again (refresh): same order, not paid twice.
  assert.equal((await pay(c)).id, order.id);
  assert.equal(fake.confirms.length, 1);
  assert.deepEqual([store.getCheckout(c.id, token).status, store.getCheckout(c.id, token).orderId], ['PAID', order.id]);
  store.close();
});

test("someone else's checkout cannot be seen or paid", async () => {
  const { store, checkout } = setup();
  const c = checkout();
  const other = randomUUID();
  assert.throws(() => store.getCheckout(c.id, other), (e: { status: number }) => e.status === 404);
  await rejects(store.confirmCheckout(c.id, other, 'pk', c.amount), 404, /없는 결제/);
  await rejects(store.confirmCheckout('co_nope', other, 'pk', 1), 404, /없는 결제/);
  store.close();
});

test('a changed amount is refused without asking the payment company', async () => {
  const { store, fake, checkout, pay } = setup();
  const c = checkout();
  await rejects(pay(c, 100), 400, /금액이 주문 금액과 달라/);
  assert.equal(fake.confirms.length, 0);
  await rejects(pay(c), 409, /장바구니에서 다시/); // that checkout is over
  store.close();
});

test('sold out, shop paused or too late while paying: not charged, and told why', async () => {
  const { store, fake, checkout, pay, later } = setup();
  const soldOut = checkout();
  store.setAvailable('gn', 2, false);
  await rejects(pay(soldOut), 409, /방금 품절됐어요: 카페라떼 결제는 되지 않았어요/);
  store.setAvailable('gn', 2, true);

  const paused = checkout();
  store.shops.setPaused('gn', true);
  await rejects(pay(paused), 409, /결제는 되지 않았어요/);
  store.shops.setPaused('gn', false);

  const slow = checkout();
  later(31);
  await rejects(pay(slow), 409, /결제 시간이 지났어요/);
  assert.equal(fake.confirms.length, 0);
  assert.deepEqual(store.listActive('gn'), []);
  store.close();
});

test("a declined card shows the payment company's reason and ends that checkout", async () => {
  const { store, fake, token, checkout, pay } = setup();
  const c = checkout();
  fake.next.confirmError = new PaymentError(400, 'REJECT_CARD_COMPANY', '카드사에서 거절했습니다.');
  await rejects(pay(c), 400, /카드사에서 거절/);
  assert.equal(store.getCheckout(c.id, token).status, 'FAILED');
  assert.deepEqual(store.listActive('gn'), []);
  store.close();
});

test('a network error leaves the checkout open; asking again finishes it once', async () => {
  const { store, fake, token, checkout, pay, later } = setup();
  const c = checkout();
  fake.next.confirmError = new PaymentError(502, 'NETWORK', '결제 회사와 연결하지 못했습니다.');
  await rejects(pay(c), 502, /연결하지 못했습니다/);
  assert.equal(store.getCheckout(c.id, token).status, 'PENDING');
  // Even after the time limit: the money may already be taken, so it must be finished.
  later(40);
  const order = await pay(c);
  assert.equal(order.status, 'RECEIVED');
  assert.equal(fake.confirms.length, 2, 'asked again with the same orderId (same idempotency key)');
  store.close();
});

test('a payment that is not finished (e.g. virtual account) is canceled and refused', async () => {
  const { store, fake, token, checkout, pay } = setup();
  const c = checkout();
  fake.next.status = 'WAITING_FOR_DEPOSIT';
  await rejects(pay(c), 400, /이 결제 수단은 쓸 수 없어요/);
  assert.deepEqual(fake.cancels.map((x) => x.requestId), [`cancel-${c.id}`]);
  assert.equal(store.getCheckout(c.id, token).status, 'FAILED');
  assert.deepEqual(store.listActive('gn'), []);
  store.close();
});

test('canceling a paid order refunds it first; sales and the CSV show it', async () => {
  const { store, fake, token, checkout, pay } = setup();
  const byCustomer = await pay(checkout());
  const canceled = await store.cancelByCustomer(byCustomer.id, token);
  assert.equal(canceled.status, 'CANCELED');
  assert.equal(canceled.payment?.refunded, true);
  assert.deepEqual(fake.cancels, [{ paymentKey: `pk_${fake.confirms[0]?.orderId}`, reason: '고객 요청으로 주문 취소', requestId: `cancel-${byCustomer.id}` }]);

  const byStaff = await pay(checkout());
  store.changeStatus('gn', byStaff.id, 'PREPARING');
  assert.equal((await store.cancelByStaff('gn', byStaff.id)).payment?.refunded, true);
  assert.equal(fake.cancels[1]?.reason, '매장 사정으로 주문 취소');

  const kept = await pay(checkout());
  const report = store.sales.report(store.sales.query({}));
  assert.deepEqual([report.summary.orders, report.summary.revenue, report.summary.canceled], [1, 15000, 2]);
  const csv = store.sales.csv(store.sales.query({})).split('\r\n');
  assert.match(csv[0] ?? '', /,금액,결제$/);
  assert.match(csv[1] ?? '', /,취소,.*,카드 \(환불\)$/);
  assert.match(csv[3] ?? '', new RegExp(`^2026-12-15,강남점,${kept.number},.*,접수,.*,카드$`));
  store.close();
});

test('a failed refund leaves the order as it was', async () => {
  const { store, fake, token, checkout, pay } = setup();
  const order = await pay(checkout());
  fake.next.cancelError = new PaymentError(502, 'PROVIDER_ERROR', '잠시 후 다시 시도해 주세요.');
  await rejects(store.cancelByCustomer(order.id, token), 502, /잠시 후/);
  assert.equal(store.listActive('gn')[0]?.status, 'RECEIVED');
  fake.next.cancelError = undefined;
  assert.equal((await store.cancelByCustomer(order.id, token)).status, 'CANCELED', 'trying again works');
  store.close();
});

test('while a refund is under way the order is locked', async () => {
  const { store, fake, token, checkout, pay } = setup();
  const order = await pay(checkout());
  let release = (): void => {};
  fake.next.cancelGate = new Promise((r) => (release = r));
  const first = store.cancelByCustomer(order.id, token);
  assert.throws(() => store.changeStatus('gn', order.id, 'PREPARING'), /환불하고 있어요/);
  await rejects(store.cancelByStaff('gn', order.id), 409, /환불을 처리하고 있어요/);
  release();
  assert.equal((await first).status, 'CANCELED');
  assert.equal(fake.cancels.length, 1, 'refunded once');
  store.close();
});

test('payment API: config, checkout, confirm; tokens required; payment key never sent', async () => {
  const { store, fake } = setup();
  const app = createApp({ adminPin: '99887766', store, log: () => {} });
  const server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  const base = `http://localhost:${(server.address() as AddressInfo).port}`;
  const token = randomUUID();
  const json = { 'Content-Type': 'application/json', 'Customer-Token': token };
  try {
    assert.deepEqual(await (await fetch(`${base}/api/payments/config`)).json() as PaymentConfig, { online: true, clientKey: 'test_gck_fake', test: true });

    const body = JSON.stringify({ shopId: 'gn', items: [{ menuId: 1, quantity: 1 }] });
    assert.equal((await fetch(`${base}/api/orders`, { method: 'POST', headers: json, body })).status, 400, 'no unpaid orders');
    assert.equal((await fetch(`${base}/api/checkouts`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body })).status, 400, 'token needed');

    const created = await fetch(`${base}/api/checkouts`, { method: 'POST', headers: json, body });
    assert.equal(created.status, 201);
    const c = (await created.json()) as CheckoutDto;
    assert.equal(c.amount, 4500);
    assert.equal(((await (await fetch(`${base}/api/checkouts/${c.id}`, { headers: json })).json()) as CheckoutDto).id, c.id);
    assert.equal((await fetch(`${base}/api/checkouts/${c.id}`)).status, 400);

    const confirm = (amount: unknown): Promise<Response> =>
      fetch(`${base}/api/checkouts/${c.id}/confirm`, { method: 'POST', headers: json, body: JSON.stringify({ paymentKey: 'pk_1', amount }) });
    const res = await confirm(4500);
    const text = await res.text();
    assert.equal(res.status, 200, text);
    assert.doesNotMatch(text, /pk_1|paymentKey/, 'payment key stays on the server');
    assert.equal((JSON.parse(text) as OrderDto).payment?.method, '카드');
    assert.equal(fake.confirms[0]?.amount, 4500);

    const mine = await (await fetch(`${base}/api/orders/mine`, { headers: json })).text();
    assert.doesNotMatch(mine, /pk_1|paymentKey/);

    // Refund through the API.
    const id = (JSON.parse(text) as OrderDto).id;
    const cancel = await fetch(`${base}/api/orders/${id}/cancel`, { method: 'POST', headers: json });
    assert.equal(cancel.status, 200, await cancel.clone().text());
    assert.equal(((await cancel.json()) as OrderDto).payment?.refunded, true);

    fake.next.cancelError = new PaymentError(400, 'X', 'y');
    const bad = await fetch(`${base}/api/checkouts/co_unknown/confirm`, { method: 'POST', headers: json, body: '{}' });
    assert.equal(bad.status, 404);
    assert.match(((await bad.json()) as ErrorBody).message, /없는 결제/);
  } finally {
    server.closeAllConnections();
    server.close();
    store.close();
  }
});
