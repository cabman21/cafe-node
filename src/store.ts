import { randomBytes } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { backup } from 'node:sqlite';
import { createCatalog } from './catalog.ts';
import { openDatabase } from './db.ts';
import { HttpError } from './errors.ts';
import { STATUS_LABEL } from './labels.ts';
import { OptionError, resolveOptions } from './options.ts';
import { isTestKey, PaymentError } from './payments.ts';
import type { PaymentGateway } from './payments.ts';
import { createSales } from './sales.ts';
import type { SalesQuery } from './sales.ts';
import { createShops } from './shops.ts';
import { businessDate } from './time.ts';
import type {
  CheckoutDto,
  Menu,
  MenuCategory,
  Order,
  OrderDto,
  OrderItem,
  OrderStatus,
  OrderType,
  PaymentConfig,
  Shop,
  StoreEvents,
} from './types.ts';

export { HttpError };

export { STATUS_LABEL };

/** The only status each one may move to with the staff's "next" button. */
const NEXT: Record<OrderStatus, OrderStatus | null> = {
  RECEIVED: 'PREPARING',
  PREPARING: 'READY',
  READY: 'COMPLETED',
  COMPLETED: null,
  CANCELED: null,
};

const ACTIVE: readonly OrderStatus[] = ['RECEIVED', 'PREPARING', 'READY'];
const STAFF_CANCELABLE: ReadonlySet<OrderStatus> = new Set(['RECEIVED', 'PREPARING']);
const ORDER_TYPES: ReadonlySet<string> = new Set<OrderType>(['DINE_IN', 'TAKEOUT']);

export const MAX_QUANTITY = 20;
export const MAX_LINES = 30;
export const MAX_MEMO = 50;
/** How many past orders "내 주문" shows. */
const MY_ORDERS_LIMIT = 30;
/**
 * How long a checkout can be paid. The payment company lets a payment be confirmed for
 * about 10 minutes after the customer authorizes it; this also covers choosing a card.
 */
export const CHECKOUT_MINUTES = 30;

/** Browser-generated id: letters, digits and dashes, e.g. a UUID. */
const CUSTOMER_TOKEN = /^[A-Za-z0-9-]{16,64}$/;

export function isOrderStatus(value: unknown): value is OrderStatus {
  return typeof value === 'string' && Object.hasOwn(STATUS_LABEL, value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function checkToken(token: string): void {
  if (!CUSTOMER_TOKEN.test(token)) throw new HttpError(400, '손님 식별값 형식이 올바르지 않습니다.');
}

/** The request's memo: trimmed, control characters removed, at most MAX_MEMO characters. */
function toMemo(value: unknown): string {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') throw new HttpError(400, '요청사항 형식이 올바르지 않습니다.');
  const memo = value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim();
  if ([...memo].length > MAX_MEMO) throw new HttpError(400, `요청사항은 ${MAX_MEMO}자까지 쓸 수 있습니다.`);
  return memo;
}

interface OrderRow {
  id: number;
  shop_id: string;
  number: number;
  status: OrderStatus;
  type: OrderType;
  memo: string;
  total_price: number;
  created_at: string;
  customer_token: string | null;
  items: string;
  payment_key: string | null;
  payment_method: string | null;
  paid_at: string | null;
  refunded_at: string | null;
}

/** PENDING -> CONFIRMING (asking the payment company) -> PAID or FAILED. */
type CheckoutStatus = 'PENDING' | 'CONFIRMING' | 'PAID' | 'FAILED';

interface CheckoutRow {
  id: string;
  shop_id: string;
  customer_token: string;
  type: OrderType;
  memo: string;
  items: string;
  amount: number;
  order_name: string;
  status: CheckoutStatus;
  order_id: number | null;
  created_at: string;
}

/** A checked order request: the shop takes orders and every line is on sale and priced. */
interface Prepared {
  shop: Shop;
  type: OrderType;
  memo: string;
  items: OrderItem[];
  total: number;
}

export interface StoreOptions {
  /** SQLite file. Default ':memory:' (gone when the process ends), which tests use. */
  dbPath?: string;
  /** Clock, for tests of pickup numbers and opening hours. */
  now?: () => Date;
  /**
   * Online payment. With it, customers pay in the app before an order reaches the shop,
   * and canceled orders are refunded. Without it, customers pay at the counter.
   */
  payments?: PaymentGateway;
}

export type Store = ReturnType<typeof createStore>;

/**
 * Shops, menus, sold-out state and orders, kept in SQLite so they survive a restart.
 * Every shop sells the same menu; orders, pickup numbers and sold-out state are per shop.
 * Emits 'order' events.
 *
 * Node runs JavaScript on one thread and node:sqlite is synchronous, so each function
 * below runs to the end before any other request is handled. Two staff pressing the
 * same button at once are therefore handled one after the other: the first moves the
 * order on, the second gets 409.
 */
export function createStore({ dbPath = ':memory:', now = () => new Date(), payments }: StoreOptions = {}) {
  const db = openDatabase(dbPath);
  const shops = createShops(db, now);
  const catalog = createCatalog(db);
  const sales = createSales(db, shops, catalog, now);

  const sql = {
    insert: db.prepare(`
      INSERT INTO orders (shop_id, business_date, number, status, type, memo, total_price, created_at, customer_token, items,
                          payment_key, payment_method, paid_at)
      VALUES (?, ?, (SELECT COALESCE(MAX(number), 0) + 1 FROM orders WHERE shop_id = ? AND business_date = ?),
              ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      RETURNING *`),
    refunded: db.prepare(
      "UPDATE orders SET status = 'CANCELED', refunded_at = ? WHERE id = ? AND status = ? RETURNING *",
    ),
    checkout: db.prepare('SELECT * FROM checkouts WHERE id = ?'),
    insertCheckout: db.prepare(`
      INSERT INTO checkouts (id, shop_id, customer_token, type, memo, items, amount, order_name, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?)`),
    setCheckout: db.prepare('UPDATE checkouts SET status = ?, order_id = ? WHERE id = ?'),
    // Unpaid checkouts are of no use after a day; paid ones point at their order and stay.
    dropOldCheckouts: db.prepare("DELETE FROM checkouts WHERE status <> 'PAID' AND created_at < ?"),
    byId: db.prepare('SELECT * FROM orders WHERE id = ?'),
    active: db.prepare(
      `SELECT * FROM orders WHERE shop_id = ? AND status IN (${ACTIVE.map(() => '?').join(', ')}) ORDER BY id`,
    ),
    mine: db.prepare('SELECT * FROM orders WHERE customer_token = ? ORDER BY id DESC LIMIT ?'),
    period: db.prepare('SELECT * FROM orders WHERE business_date BETWEEN ? AND ? ORDER BY id DESC'),
    periodShop: db.prepare('SELECT * FROM orders WHERE business_date BETWEEN ? AND ? AND shop_id = ? ORDER BY id DESC'),
    setStatus: db.prepare('UPDATE orders SET status = ? WHERE id = ? AND status = ? RETURNING *'),
    soldOut: db.prepare('SELECT shop_id, menu_id FROM sold_out'),
    markSoldOut: db.prepare('INSERT OR IGNORE INTO sold_out (shop_id, menu_id) VALUES (?, ?)'),
    markAvailable: db.prepare('DELETE FROM sold_out WHERE shop_id = ? AND menu_id = ?'),
  };

  /** shop id -> ids of its sold-out menus */
  const soldOut = new Map<string, Set<number>>();
  for (const r of sql.soldOut.all() as { shop_id: string; menu_id: number }[]) {
    soldOut.set(r.shop_id, (soldOut.get(r.shop_id) ?? new Set()).add(r.menu_id));
  }
  const isSoldOut = (shopId: string | undefined, menuId: number): boolean =>
    shopId !== undefined && (soldOut.get(shopId)?.has(menuId) ?? false);

  const events = new EventEmitter<StoreEvents>();
  events.setMaxListeners(0); // one listener per open browser; no limit

  function toOrder(row: OrderRow): Order {
    return {
      id: row.id,
      shopId: row.shop_id,
      shopName: shops.name(row.shop_id),
      number: row.number,
      status: row.status,
      type: row.type,
      memo: row.memo,
      totalPrice: row.total_price,
      createdAt: row.created_at,
      customerToken: row.customer_token ?? undefined,
      items: JSON.parse(row.items) as OrderItem[],
      ...(row.payment_key
        ? {
            paymentKey: row.payment_key,
            payment: { method: row.payment_method ?? '', paidAt: row.paid_at ?? '', refunded: row.refunded_at !== null },
          }
        : {}),
    };
  }

  /** What the API and the live streams send. The customer token and payment key are never included. */
  function toDto({ customerToken: _, paymentKey: __, ...order }: Order): OrderDto {
    return { ...order, statusLabel: STATUS_LABEL[order.status] };
  }

  function publish(type: 'order-created' | 'order-updated', order: Order): void {
    events.emit('order', { type, order: toDto(order), customerToken: order.customerToken });
  }

  /** The order, or 404. With `shopId`, an order of another shop counts as missing. */
  function find(id: number, shopId?: string): Order {
    const row = Number.isSafeInteger(id) ? (sql.byId.get(id) as OrderRow | undefined) : undefined;
    if (!row || (shopId !== undefined && row.shop_id !== shopId)) throw new HttpError(404, `없는 주문입니다: ${id}`);
    return toOrder(row);
  }

  /** Moves the order from its current status to `to`, or 409 if it changed meanwhile. */
  function move(order: Order, to: OrderStatus): OrderDto {
    const row = sql.setStatus.get(to, order.id, order.status) as OrderRow | undefined;
    if (!row) throw new HttpError(409, '주문 상태가 방금 바뀌었습니다. 화면을 새로고침해 주세요.');
    const updated = toOrder(row);
    publish('order-updated', updated);
    return toDto(updated);
  }

  /** A menu on sale, or 404. */
  function menu(menuId: number): Omit<Menu, 'available'> {
    const m = catalog.orderable(menuId);
    if (!m) throw new HttpError(404, `없는 메뉴입니다: ${menuId}`);
    return m;
  }

  /** Checks one order line from the request body, which can be anything. */
  function toItem(shopId: string, line: unknown): OrderItem {
    const { menuId, quantity, options } = isRecord(line) ? line : {};
    if (typeof menuId !== 'number' || !Number.isInteger(menuId)) {
      throw new HttpError(400, '메뉴 번호가 올바르지 않습니다.');
    }
    if (typeof quantity !== 'number' || !Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QUANTITY) {
      throw new HttpError(400, `수량은 1~${MAX_QUANTITY}개까지 주문할 수 있습니다.`);
    }
    const m = catalog.orderable(menuId);
    if (!m) {
      throw new HttpError(400, catalog.exists(menuId) ? '판매가 끝난 메뉴가 있습니다. 장바구니를 확인해 주세요.' : `없는 메뉴입니다: ${menuId}`);
    }
    if (isSoldOut(shopId, m.id)) throw new HttpError(400, `품절된 메뉴입니다: ${m.name}`);
    try {
      const { options: chosen, unitPrice } = resolveOptions({ ...m, available: true }, options ?? {});
      return { menuId: m.id, menuName: m.name, unitPrice, quantity, options: chosen };
    } catch (e) {
      if (e instanceof OptionError) throw new HttpError(400, e.message);
      throw e;
    }
  }

  /**
   * Checks an order request (the raw request body, so field by field): the shop takes
   * orders and every line is on sale, not sold out and priced with its options. Every
   * line is checked before anything is saved, so a bad line leaves nothing half made.
   */
  function prepare(body: unknown): Prepared {
    const { shopId, items: lines, type = 'TAKEOUT', memo } = isRecord(body) ? body : {};
    const shop = shops.requireOrdering(shopId);
    if (!Array.isArray(lines) || lines.length === 0) {
      throw new HttpError(400, '주문할 메뉴를 하나 이상 담아 주세요.');
    }
    if (lines.length > MAX_LINES) throw new HttpError(400, `한 번에 ${MAX_LINES}가지까지 주문할 수 있습니다.`);
    if (typeof type !== 'string' || !ORDER_TYPES.has(type)) {
      throw new HttpError(400, '매장/포장 선택이 올바르지 않습니다.');
    }
    const items = lines.map((line) => toItem(shop.id, line));
    const total = items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
    return { shop, type: type as OrderType, memo: toMemo(memo), items, total };
  }

  /** Saves a new order with the next pickup number of its shop and day, and tells the staff screen. */
  function insertOrder(
    o: { shopId: string; type: OrderType; memo: string; items: OrderItem[]; total: number },
    customerToken: string | undefined,
    payment?: { paymentKey: string; method: string; paidAt: string },
  ): Order {
    const today = businessDate(now()); // pickup numbers start again at 1 each day
    const row = sql.insert.get(
      o.shopId,
      today,
      o.shopId,
      today,
      'RECEIVED',
      o.type,
      o.memo,
      o.total,
      now().toISOString(),
      customerToken ?? null,
      JSON.stringify(o.items),
      payment?.paymentKey ?? null,
      payment?.method ?? null,
      payment?.paidAt ?? null,
    ) as unknown as OrderRow;
    const order = toOrder(row);
    publish('order-created', order);
    return order;
  }

  // ---- online payment ----

  /** Checkouts being confirmed with the payment company right now (one at a time each). */
  const confirming = new Set<string>();
  /** Orders being refunded right now; their status cannot change until it is done. */
  const refunding = new Set<number>();

  const orderName = (items: OrderItem[]): string => {
    const first = items[0]?.menuName ?? '주문';
    const more = items.reduce((n, i) => n + i.quantity, 0) - 1;
    return more > 0 ? `${first} 외 ${more}건` : first;
  };

  function checkoutDto(row: CheckoutRow): CheckoutDto {
    return {
      id: row.id,
      shopId: row.shop_id,
      shopName: shops.name(row.shop_id),
      type: row.type,
      memo: row.memo,
      items: JSON.parse(row.items) as OrderItem[],
      amount: row.amount,
      orderName: row.order_name,
      // Being confirmed still looks like waiting to the customer.
      status: row.status === 'CONFIRMING' ? 'PENDING' : row.status,
      orderId: row.order_id,
    };
  }

  /** The customer's own checkout, or 404 (someone else's looks the same as a missing one). */
  function ownCheckout(id: unknown, customerToken: string): CheckoutRow {
    checkToken(customerToken);
    const row = typeof id === 'string' ? (sql.checkout.get(id) as CheckoutRow | undefined) : undefined;
    if (!row || row.customer_token !== customerToken) throw new HttpError(404, '없는 결제입니다. 장바구니에서 다시 결제해 주세요.');
    return row;
  }

  function failCheckout(row: CheckoutRow): void {
    sql.setCheckout.run('FAILED', null, row.id);
  }

  /**
   * Refunds a paid order, then cancels it. While the refund is under way the order is
   * locked, so staff cannot start making it and nobody can cancel it twice.
   */
  async function cancelOrder(order: Order, reason: string): Promise<OrderDto> {
    if (!order.paymentKey || order.payment?.refunded) return move(order, 'CANCELED');
    if (!payments) throw new HttpError(409, '온라인 결제 설정이 없어 환불할 수 없습니다. 본사에 문의해 주세요.');
    if (refunding.has(order.id)) throw new HttpError(409, '환불을 처리하고 있어요. 잠시만 기다려 주세요.');
    refunding.add(order.id);
    try {
      // Same request id on a retry: the payment company refunds only once.
      await payments.cancel(order.paymentKey, reason, `cancel-${order.id}`);
      const row = sql.refunded.get(now().toISOString(), order.id, order.status) as OrderRow | undefined;
      if (!row) throw new HttpError(409, '주문 상태가 방금 바뀌었습니다. 화면을 새로고침해 주세요.');
      const updated = toOrder(row);
      publish('order-updated', updated);
      return toDto(updated);
    } finally {
      refunding.delete(order.id);
    }
  }

  return {
    events,
    shops,
    catalog,
    sales,

    /** What the customer screen needs to know about paying. */
    paymentConfig(): PaymentConfig {
      return payments ? { online: true, clientKey: payments.clientKey, test: isTestKey(payments.clientKey) } : { online: false };
    },

    /**
     * Every menu on sale. With a shop, `available` says whether that shop has it; sold-out
     * menus are still listed. Without one (no shop chosen yet), every menu is available.
     */
    listMenus(shopId?: string): Menu[] {
      if (shopId !== undefined) shops.get(shopId); // 404 for an unknown shop
      return catalog.onSale().map((m) => ({ ...m, available: !isSoldOut(shopId, m.id) }));
    },

    /** Menus grouped by category, in menu order. */
    listMenusByCategory(shopId?: string): MenuCategory[] {
      const groups = new Map<string, Menu[]>();
      for (const m of this.listMenus(shopId)) {
        const group = groups.get(m.category) ?? [];
        group.push(m);
        groups.set(m.category, group);
      }
      return [...groups].map(([category, list]) => ({ category, menus: list }));
    },

    /** Staff mark a menu sold out (available: false) or back on sale at their shop. */
    setAvailable(shopId: string, menuId: number, available: unknown): Menu {
      if (typeof available !== 'boolean') throw new HttpError(400, 'available 값은 true 또는 false여야 합니다.');
      const m = menu(menuId);
      if (available) {
        sql.markAvailable.run(shopId, menuId);
        soldOut.get(shopId)?.delete(menuId);
      } else {
        sql.markSoldOut.run(shopId, menuId);
        soldOut.set(shopId, (soldOut.get(shopId) ?? new Set()).add(menuId));
      }
      return { ...m, available };
    },

    /**
     * Places an order at `body.shopId`, paid at the counter. customerToken may be undefined
     * (e.g. an old client); such an order works normally but is in nobody's "내 주문" list.
     * With online payment on, orders come only through a paid checkout.
     */
    createOrder(body: unknown, customerToken: string | undefined): OrderDto {
      if (payments) throw new HttpError(400, '앱에서 결제해야 주문할 수 있어요. 화면을 새로고침해 주세요.');
      if (customerToken !== undefined) checkToken(customerToken);
      const o = prepare(body);
      return toDto(insertOrder({ ...o, shopId: o.shop.id }, customerToken));
    },

    /**
     * Starts paying for a cart: checks it like an order and fixes its price. Nothing reaches
     * the shop until the payment is confirmed (confirmCheckout).
     */
    createCheckout(body: unknown, customerToken: string | undefined): CheckoutDto {
      if (!payments) throw new HttpError(400, '이 매장은 카운터에서 결제합니다.');
      if (customerToken === undefined) throw new HttpError(400, '손님 식별값이 필요합니다.');
      checkToken(customerToken);
      const o = prepare(body);
      if (o.total <= 0) throw new HttpError(400, '결제할 금액이 없습니다.');
      sql.dropOldCheckouts.run(new Date(now().getTime() - 86_400_000).toISOString());
      // The payment company's orderId: 6-64 letters, digits, - _ =.
      const id = `co_${randomBytes(16).toString('hex')}`;
      sql.insertCheckout.run(id, o.shop.id, customerToken, o.type, o.memo, JSON.stringify(o.items), o.total, orderName(o.items), now().toISOString());
      return checkoutDto(sql.checkout.get(id) as unknown as CheckoutRow);
    },

    getCheckout(id: unknown, customerToken: string): CheckoutDto {
      return checkoutDto(ownCheckout(id, customerToken));
    },

    /**
     * The customer paid in the widget and came back with a paymentKey. Checks the amount and
     * that the shop can still make the order, then asks the payment company to confirm,
     * which is when the money is taken. Only then does the order reach the shop.
     * Calling it again for a paid checkout (a refresh) returns the same order.
     */
    async confirmCheckout(id: unknown, customerToken: string, paymentKey: unknown, amount: unknown): Promise<OrderDto> {
      if (!payments) throw new HttpError(400, '온라인 결제를 쓰지 않는 매장입니다.');
      const row = ownCheckout(id, customerToken);
      if (row.status === 'PAID' && row.order_id !== null) return toDto(find(row.order_id));
      if (row.status === 'FAILED') throw new HttpError(409, '이 결제는 진행할 수 없어요. 장바구니에서 다시 결제해 주세요.');
      if (confirming.has(row.id)) throw new HttpError(409, '결제를 확인하고 있어요. 잠시만 기다려 주세요.');
      if (typeof paymentKey !== 'string' || paymentKey.length < 1 || paymentKey.length > 200) {
        throw new HttpError(400, '결제 정보가 올바르지 않습니다.');
      }
      if (row.status === 'PENDING') {
        // A CONFIRMING checkout (the server stopped halfway) skips these: the payment company
        // may already have taken the money, and asking again with the same key is safe.
        if (now().getTime() - Date.parse(row.created_at) > CHECKOUT_MINUTES * 60_000) {
          failCheckout(row);
          throw new HttpError(409, '결제 시간이 지났어요. 장바구니에서 다시 결제해 주세요.');
        }
        if (amount !== row.amount) {
          failCheckout(row);
          throw new HttpError(400, '결제 금액이 주문 금액과 달라 결제하지 않았습니다.');
        }
        // The shop may have closed or a menu sold out while the customer was paying.
        try {
          shops.requireOrdering(row.shop_id);
          for (const item of JSON.parse(row.items) as OrderItem[]) {
            const m = catalog.orderable(item.menuId);
            if (!m) throw new HttpError(409, `판매가 끝난 메뉴가 있어요: ${item.menuName}`);
            if (isSoldOut(row.shop_id, item.menuId)) throw new HttpError(409, `방금 품절됐어요: ${item.menuName}`);
          }
        } catch (e) {
          failCheckout(row);
          if (e instanceof HttpError) throw new HttpError(409, `${e.message} 결제는 되지 않았어요.`);
          throw e;
        }
        sql.setCheckout.run('CONFIRMING', null, row.id);
      }

      confirming.add(row.id);
      try {
        let paid;
        try {
          paid = await payments.confirm({ paymentKey, orderId: row.id, amount: row.amount });
        } catch (e) {
          // Refused (card declined, expired …): this checkout is over. A network or payment
          // company error leaves it CONFIRMING, so trying again asks with the same key.
          if (e instanceof PaymentError && e.status < 500) failCheckout(row);
          throw e;
        }
        if (paid.status !== 'DONE' || paid.amount !== row.amount) {
          // E.g. a virtual account, paid later by bank transfer: not supported, so undo it.
          failCheckout(row);
          await payments.cancel(paid.paymentKey, '지원하지 않는 결제 수단', `cancel-${row.id}`).catch(() => {});
          throw new HttpError(400, '이 결제 수단은 쓸 수 없어요. 카드나 간편결제로 다시 결제해 주세요.');
        }
        const order = insertOrder(
          { shopId: row.shop_id, type: row.type, memo: row.memo, items: JSON.parse(row.items) as OrderItem[], total: row.amount },
          customerToken,
          { paymentKey: paid.paymentKey, method: paid.method, paidAt: paid.approvedAt },
        );
        sql.setCheckout.run('PAID', order.id, row.id);
        return toDto(order);
      } finally {
        confirming.delete(row.id);
      }
    },

    /** Staff board: the shop's orders not yet completed or canceled, oldest first. */
    listActive(shopId: string): OrderDto[] {
      return (sql.active.all(shopId, ...ACTIVE) as unknown as OrderRow[]).map((r) => toDto(toOrder(r)));
    },

    /** Orders of business days from..to (one shop or all), newest first, every status. */
    listOrders({ from, to, shopId }: SalesQuery): OrderDto[] {
      const rows = shopId === null ? sql.period.all(from, to) : sql.periodShop.all(from, to, shopId);
      return (rows as unknown as OrderRow[]).map((r) => toDto(toOrder(r)));
    },

    /** One order, or 404. With `shopId`, only that shop's. */
    getOrder(id: number, shopId?: string): OrderDto {
      return toDto(find(id, shopId));
    },

    /** This customer's recent orders at any shop, newest first, finished and canceled ones included. */
    listMine(customerToken: string): OrderDto[] {
      checkToken(customerToken);
      return (sql.mine.all(customerToken, MY_ORDERS_LIMIT) as unknown as OrderRow[]).map((r) => toDto(toOrder(r)));
    },

    /** Staff move one of their shop's orders one step forward; anything else is rejected. */
    changeStatus(shopId: string, id: number, newStatus: unknown): OrderDto {
      if (!isOrderStatus(newStatus)) throw new HttpError(400, '주문 상태 값이 올바르지 않습니다.');
      const order = find(id, shopId);
      if (refunding.has(order.id)) throw new HttpError(409, '이 주문은 환불하고 있어요. 잠시 후 다시 확인해 주세요.');
      if (NEXT[order.status] !== newStatus) {
        throw new HttpError(
          409,
          `주문 상태를 ${STATUS_LABEL[order.status]}에서 ${STATUS_LABEL[newStatus]}(으)로 바꿀 수 없습니다.`,
        );
      }
      return move(order, newStatus);
    },

    /** Staff cancel one of their shop's orders that is not made yet (접수 or 제조중). Paid ones are refunded. */
    async cancelByStaff(shopId: string, id: number): Promise<OrderDto> {
      const order = find(id, shopId);
      if (!STAFF_CANCELABLE.has(order.status)) {
        throw new HttpError(409, `${STATUS_LABEL[order.status]} 상태의 주문은 취소할 수 없습니다.`);
      }
      return cancelOrder(order, '매장 사정으로 주문 취소');
    },

    /** Customer cancels their own order, only while it is still 접수 (not started). Paid ones are refunded. */
    async cancelByCustomer(id: number, customerToken: string): Promise<OrderDto> {
      checkToken(customerToken);
      const order = find(id);
      // Someone else's order looks the same as a missing one.
      if (order.customerToken !== customerToken) throw new HttpError(404, `없는 주문입니다: ${id}`);
      if (order.status !== 'RECEIVED') {
        throw new HttpError(409, '이미 제조가 시작되어 앱에서 취소할 수 없습니다. 카운터에 말씀해 주세요.');
      }
      return cancelOrder(order, '고객 요청으로 주문 취소');
    },

    /** Throws if the database does not answer. */
    health(): void {
      db.prepare('SELECT 1').get();
    },

    /** Copies the database, consistently, while the app keeps running. */
    async backupTo(path: string): Promise<void> {
      await backup(db, path);
    },

    close(): void {
      db.close();
    },
  };
}
