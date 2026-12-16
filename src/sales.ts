// Sales reports for HQ (every shop or one) and for a shop's staff (their own shop).
import type { DatabaseSync } from 'node:sqlite';
import type { createCatalog } from './catalog.ts';
import { HttpError } from './errors.ts';
import { ORDER_TYPE_LABEL, STATUS_LABEL } from './labels.ts';
import { optionText } from './options.ts';
import type { createShops } from './shops.ts';
import { businessDate, datesBetween, daySpan, isDate, seoulHour } from './time.ts';
import type { OrderItem, OrderStatus, OrderType, SalesFigures, SalesReport } from './types.ts';

/** Longest period one report covers. */
export const MAX_DAYS = 366;


interface Row {
  id: number;
  shop_id: string;
  business_date: string;
  number: number;
  status: OrderStatus;
  type: OrderType;
  total_price: number;
  created_at: string;
  items: string;
  payment_method: string | null;
  refunded_at: string | null;
}

/** Which orders a report covers. */
export interface SalesQuery {
  from: string;
  to: string;
  shopId: string | null;
}

const zero = (): SalesFigures => ({ orders: 0, revenue: 0 });
const add = (f: SalesFigures, amount: number): void => {
  f.orders += 1;
  f.revenue += amount;
};

/** A CSV cell. Cells Excel would run as a formula (=, +, -, @) get a leading apostrophe. */
function cell(value: string | number): string {
  let s = String(value);
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const kstTime = (iso: string): string => {
  const d = new Date(Date.parse(iso) + 9 * 3_600_000);
  return d.toISOString().slice(0, 16).replace('T', ' ');
};

export function createSales(
  db: DatabaseSync,
  shops: ReturnType<typeof createShops>,
  catalog: ReturnType<typeof createCatalog>,
  now: () => Date,
) {
  const sql = {
    all: db.prepare('SELECT * FROM orders WHERE business_date BETWEEN ? AND ? ORDER BY id'),
    shop: db.prepare('SELECT * FROM orders WHERE business_date BETWEEN ? AND ? AND shop_id = ? ORDER BY id'),
  };

  function rows({ from, to, shopId }: SalesQuery): Row[] {
    return (shopId === null ? sql.all.all(from, to) : sql.shop.all(from, to, shopId)) as unknown as Row[];
  }

  return {
    /**
     * Checks the request's from / to / shop. Missing dates mean today (Korea time);
     * `to` before `from`, or more than MAX_DAYS days, is refused. An unknown shop is 404.
     */
    query(raw: { from?: unknown; to?: unknown; shop?: unknown }): SalesQuery {
      const today = businessDate(now());
      const from = raw.from === undefined || raw.from === '' ? today : raw.from;
      const to = raw.to === undefined || raw.to === '' ? from : raw.to;
      if (!isDate(from) || !isDate(to)) throw new HttpError(400, '날짜는 YYYY-MM-DD 형식으로 보내 주세요.');
      if (to < from) throw new HttpError(400, '끝 날짜가 시작 날짜보다 앞설 수 없습니다.');
      if (daySpan(from, to) > MAX_DAYS) throw new HttpError(400, `한 번에 ${MAX_DAYS}일까지 볼 수 있습니다.`);
      let shopId: string | null = null;
      if (raw.shop !== undefined && raw.shop !== '') {
        if (typeof raw.shop !== 'string') throw new HttpError(400, '매장 값이 올바르지 않습니다.');
        // Closed-down shops count too: their past sales are still sales.
        if (!shops.list(true).some((s) => s.id === raw.shop)) throw new HttpError(404, `없는 매장입니다: ${raw.shop}`);
        shopId = raw.shop;
      }
      return { from, to, shopId };
    },

    report(q: SalesQuery): SalesReport {
      const menus = new Map(catalog.admin().menus.map((m) => [m.id, m]));
      const days = new Map(datesBetween(q.from, q.to).map((date) => [date, zero()]));
      const hours = Array.from({ length: 24 }, zero);
      const byType: Record<OrderType, SalesFigures> = { DINE_IN: zero(), TAKEOUT: zero() };
      const byShop = new Map<string, SalesFigures & { canceled: number }>();
      const byMenu = new Map<number, SalesReport['byMenu'][number]>();
      const total = zero();
      let items = 0;
      let canceled = 0;
      let canceledAmount = 0;
      let inProgress = 0;

      // Open shops are listed even with no sales, so HQ sees which ones sold nothing.
      for (const s of shops.list(true)) {
        if ((q.shopId === null && s.active) || s.id === q.shopId) byShop.set(s.id, { ...zero(), canceled: 0 });
      }

      for (const r of rows(q)) {
        const shop = byShop.get(r.shop_id) ?? { ...zero(), canceled: 0 };
        byShop.set(r.shop_id, shop);
        if (r.status === 'CANCELED') {
          canceled += 1;
          canceledAmount += r.total_price;
          shop.canceled += 1;
          continue;
        }
        if (r.status !== 'COMPLETED') inProgress += 1;
        add(total, r.total_price);
        add(shop, r.total_price);
        const day = days.get(r.business_date);
        if (day) add(day, r.total_price);
        const hour = hours[seoulHour(new Date(r.created_at))];
        if (hour) add(hour, r.total_price);
        add(byType[r.type], r.total_price);

        for (const item of JSON.parse(r.items) as OrderItem[]) {
          items += item.quantity;
          const menu = menus.get(item.menuId);
          const line = byMenu.get(item.menuId) ?? {
            menuId: item.menuId,
            // The menu's current name, so a renamed menu is one line; the order's copy if it is gone.
            name: menu?.name ?? item.menuName,
            category: menu?.category ?? '',
            quantity: 0,
            revenue: 0,
          };
          line.quantity += item.quantity;
          line.revenue += item.unitPrice * item.quantity;
          byMenu.set(item.menuId, line);
        }
      }

      return {
        from: q.from,
        to: q.to,
        shopId: q.shopId,
        summary: {
          ...total,
          average: total.orders ? Math.round(total.revenue / total.orders) : 0,
          items,
          canceled,
          canceledAmount,
          inProgress,
        },
        byShop: [...byShop]
          .map(([shopId, f]) => ({ shopId, shopName: shops.name(shopId), ...f }))
          .sort((a, b) => b.revenue - a.revenue || a.shopName.localeCompare(b.shopName, 'ko')),
        byDay: [...days].map(([date, f]) => ({ date, ...f })),
        byHour: hours.map((f, hour) => ({ hour, ...f })),
        byMenu: [...byMenu.values()].sort((a, b) => b.revenue - a.revenue || b.quantity - a.quantity),
        byType,
      };
    },

    /** Every order of the period, one per line, for Excel (UTF-8 with BOM so Korean shows). */
    csv(q: SalesQuery): string {
      const head = ['영업일', '매장', '주문번호', '주문시각', '상태', '매장/포장', '주문내역', '수량', '금액', '결제'];
      const lines = rows(q).map((r) => {
        const list = JSON.parse(r.items) as OrderItem[];
        const text = list
          .map((i) => `${i.menuName}${i.options.length ? `(${optionText(i.options)})` : ''} x${i.quantity}`)
          .join(', ');
        return [
          r.business_date,
          shops.name(r.shop_id),
          r.number,
          kstTime(r.created_at),
          STATUS_LABEL[r.status],
          ORDER_TYPE_LABEL[r.type],
          text,
          list.reduce((n, i) => n + i.quantity, 0),
          r.total_price,
          // Paid in the app (and how), or at the counter.
          r.payment_method === null ? '현장' : `${r.payment_method || '온라인'}${r.refunded_at ? ' (환불)' : ''}`,
        ]
          .map(cell)
          .join(',');
      });
      return `﻿${[head.join(','), ...lines].join('\r\n')}\r\n`;
    },
  };
}
