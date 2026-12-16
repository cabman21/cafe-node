/**
 * Order lifecycle: RECEIVED -> PREPARING -> READY -> COMPLETED, one step at a time.
 * CANCELED: by the customer while RECEIVED, or by staff while RECEIVED or PREPARING.
 */
export type OrderStatus = 'RECEIVED' | 'PREPARING' | 'READY' | 'COMPLETED' | 'CANCELED';

/** Eat in the shop or take away. */
export type OrderType = 'DINE_IN' | 'TAKEOUT';

export type Badge = 'NEW' | 'BEST';

/** One choice in an option group, e.g. "라지 +1,000원". */
export interface OptionChoice {
  id: string;
  name: string;
  /** Extra price in KRW, added to the menu price. */
  price: number;
}

/**
 * An option group on a menu, e.g. 온도 (HOT/ICE) or 시럽 추가.
 * single: exactly one choice; the first is the default.
 * multi: any number of different choices, up to `max`.
 */
export interface OptionGroup {
  id: string;
  name: string;
  type: 'single' | 'multi';
  max?: number;
  choices: OptionChoice[];
}

/** One shop (매장) of the franchise. All shops sell the same menu at the same prices. */
export interface Shop {
  /** Short code used in links and QR codes, e.g. "gangnam" -> /?shop=gangnam. Never changes. */
  id: string;
  name: string;
  address: string;
  phone: string;
  /** Opening hours in Korea time, "HH:MM". Equal times mean open all day; close < open runs past midnight. */
  openTime: string;
  closeTime: string;
  /** Staff paused ordering, e.g. when too busy. */
  paused: boolean;
  /** Inactive shops are hidden from customers and staff login (closed down, not open yet). */
  active: boolean;
}

/** A shop as the API sends it, with whether it takes orders right now. */
export interface ShopDto extends Shop {
  /** Open, active and not paused: orders are accepted. */
  ordering: boolean;
  /** Why not, for the screen; empty when ordering. */
  notice: string;
}

export interface Menu {
  /** Stable id: sold-out state and past orders refer to it. Never reuse one. */
  id: number;
  name: string;
  category: string;
  /** Base price in KRW, before options. */
  price: number;
  /** Photo URL: a file in web/public (e.g. /menus/americano.jpg) or an HQ upload (/uploads/menus/...). */
  image: string;
  description: string;
  badge?: Badge;
  options: OptionGroup[];
  /** False when sold out. Sold-out menus are still listed, so customers see them greyed out. */
  available: boolean;
}

/** A menu as HQ edits it: option groups by id, and whether it is on the menu at all. */
export interface AdminMenu extends Omit<Menu, 'available' | 'options'> {
  /** Option groups, in the order shown to customers. */
  groupIds: string[];
  /** False when HQ took it off the menu (discontinued): hidden everywhere, cannot be ordered. */
  active: boolean;
}

/** What the HQ menu screen loads. */
export interface Catalog {
  menus: AdminMenu[];
  groups: OptionGroup[];
}

export interface MenuCategory {
  category: string;
  menus: Menu[];
}

/** Chosen options as sent by the browser: option group id -> choice ids. */
export type OptionPicks = Record<string, string[]>;

/** One chosen option, copied into the order so later menu changes do not alter it. */
export interface OrderOption {
  group: string;
  choice: string;
  price: number;
}

/** One line of an order. Name, prices and options are copied from the menu at order time. */
export interface OrderItem {
  menuId: number;
  menuName: string;
  /** Menu price plus options, for one. */
  unitPrice: number;
  quantity: number;
  options: OrderOption[];
}

/** How an order was paid online. Orders without one are paid at the counter. */
export interface OrderPayment {
  /** "카드", "간편결제" … as the payment company names it. */
  method: string;
  paidAt: string;
  /** The payment was refunded because the order was canceled. */
  refunded: boolean;
}

/** An order as stored on the server. */
export interface Order {
  id: number;
  shopId: string;
  /** Shop name, filled in when the order is read (the shop's current name). */
  shopName: string;
  /** Pickup number shown to customer and staff; per shop, starts again at 1 every day (Korea time). */
  number: number;
  status: OrderStatus;
  type: OrderType;
  /** Customer's request to staff, e.g. "얼음 적게". Empty if none. */
  memo: string;
  /** Total in KRW, always computed on the server from menu prices. */
  totalPrice: number;
  /** ISO-8601 time the order was placed. */
  createdAt: string;
  /** Identifies the customer's browser. Never sent to any browser. */
  customerToken: string | undefined;
  items: OrderItem[];
  /** Paid online before the order was made; undefined: pay at the counter. */
  payment?: OrderPayment;
  /** The payment company's id of the payment, for refunds. Never sent to any browser. */
  paymentKey?: string;
}

/** What the API and the live streams send: an order without the customer token. */
export interface OrderDto extends Omit<Order, 'customerToken' | 'paymentKey'> {
  statusLabel: string;
}

export interface OrderEvent {
  type: 'order-created' | 'order-updated';
  order: OrderDto;
}

/** Events the store emits, for a typed EventEmitter. `token` is the customer's, never sent out. */
export interface StoreEvents {
  order: [OrderEvent & { customerToken: string | undefined }];
}

/** Error JSON, same shape as Spring Boot's, so the pages read `message` the same way. */
export interface ErrorBody {
  timestamp: string;
  status: number;
  error: string | undefined;
  message: string;
  path: string;
}

/** Sales numbers for a set of orders. Sales (매출) are the orders not canceled, at their order-time prices. */
export interface SalesFigures {
  /** Orders not canceled. */
  orders: number;
  /** Their total, KRW. */
  revenue: number;
}

/** A sales report: one shop or all, over business days `from`..`to` (Korea time). */
export interface SalesReport {
  from: string;
  to: string;
  /** The shop reported on, or null for every shop. */
  shopId: string | null;
  summary: SalesFigures & {
    /** Revenue per order, rounded. 0 when there are no orders. */
    average: number;
    /** Items sold (quantities added up). */
    items: number;
    canceled: number;
    canceledAmount: number;
    /** Orders still being made (접수, 제조중, 픽업대기); they are counted in the sales. */
    inProgress: number;
  };
  /** Every shop that is open or had orders in the period, most revenue first. */
  byShop: (SalesFigures & { shopId: string; shopName: string; canceled: number })[];
  /** Every day of the period, oldest first, days without orders included. */
  byDay: (SalesFigures & { date: string })[];
  /** Hours 0-23 (Korea time) the orders were placed. */
  byHour: (SalesFigures & { hour: number })[];
  /** Menus sold, most revenue first. Revenue includes the options' extra prices. */
  byMenu: { menuId: number; name: string; category: string; quantity: number; revenue: number }[];
  byType: Record<OrderType, SalesFigures>;
}

/**
 * A cart the customer is paying for. It becomes an order (with a pickup number) only once
 * the payment is confirmed; until then staff do not see it and it is not in the sales.
 */
export interface CheckoutDto {
  /** Also the payment company's orderId. */
  id: string;
  shopId: string;
  shopName: string;
  type: OrderType;
  memo: string;
  items: OrderItem[];
  /** KRW to pay, fixed when the checkout was made. */
  amount: number;
  /** "아메리카노 외 2건", shown in the payment window. */
  orderName: string;
  /** PENDING: waiting for payment. PAID: the order is made. FAILED: start again from the cart. */
  status: 'PENDING' | 'PAID' | 'FAILED';
  /** The order, once paid. */
  orderId: number | null;
}

/** What the customer screen needs to know about payment. */
export interface PaymentConfig {
  /** Customers pay in the app before the order goes to the shop. False: pay at the counter. */
  online: boolean;
  /** Toss Payments client key for the payment widget, when online. */
  clientKey?: string;
  /** Test keys: no real money moves. */
  test?: boolean;
}
