import express from 'express';
import type { CookieOptions, ErrorRequestHandler, Express, Request, Response } from 'express';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { STATUS_CODES } from 'node:http';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ADMIN_COOKIE,
  createLockout,
  createSessions,
  readCookie,
  samePin,
  SESSION_MS,
  STAFF_COOKIE,
} from './auth.ts';
import { PIN } from './shops.ts';
import { checkToken, createStore, HttpError } from './store.ts';
import type { Store } from './store.ts';
import type { ErrorBody, OrderEvent, StoreEvents } from './types.ts';

/**
 * Every screen (customer, staff, HQ): the Next.js app in web/, exported as static pages by
 * `npm run build`. Served at the root.
 */
export const WEB_DIR = fileURLToPath(new URL('../web/out', import.meta.url));

/** Where uploaded menu photos are kept when the app is not told otherwise. */
export const DEFAULT_UPLOADS_DIR = fileURLToPath(new URL('../data/uploads', import.meta.url));

/** Largest menu photo HQ can upload. */
const MAX_PHOTO = '5mb';

/** File type of an uploaded photo, from its first bytes (not from what the browser claims). */
function photoType(data: Buffer): 'jpg' | 'png' | 'webp' | undefined {
  if (data.length > 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return 'jpg';
  if (data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (data.subarray(0, 4).toString('latin1') === 'RIFF' && data.subarray(8, 12).toString('latin1') === 'WEBP') return 'webp';
  return undefined;
}

/** Header the customer screen sends to say which browser it is (no login). */
const CUSTOMER_TOKEN = 'Customer-Token';

export interface AppOptions {
  /** HQ PIN for the HQ screens (/admin): 4 to 12 digits. */
  adminPin: string;
  store?: Store;
  log?: (message: string) => void;
  /** The built screens (web/out), served at the root. Default: WEB_DIR. */
  webDir?: string;
  /** Folder for menu photos HQ uploads, served at /uploads. Back it up with the database. */
  uploadsDir?: string;
  /**
   * Behind a reverse proxy (Caddy, nginx, a load balancer) that terminates HTTPS: how many
   * proxies to trust. Then req.secure says whether the customer used HTTPS (secure cookies)
   * and req.ip is the customer's address (PIN lockout), not the proxy's. Default: none.
   */
  trustProxy?: number;
}

type OrderEventWithToken = StoreEvents['order'][0];

/** The order id or menu id in the URL. */
const idParam = (req: Request): number => Number(req.params.id);

/** The Customer-Token header, or 400. */
function customerToken(req: Request): string {
  const token = req.get(CUSTOMER_TOKEN);
  if (token === undefined) throw new HttpError(400, `${CUSTOMER_TOKEN} 헤더가 필요합니다.`);
  return token;
}

/** A field of the JSON body, or undefined. */
function field(req: Request, name: string): unknown {
  const body: unknown = req.body;
  return typeof body === 'object' && body !== null && name in body ? (body as Record<string, unknown>)[name] : undefined;
}

/** Who is asking, for the PIN lockout. */
const clientAddress = (req: Request): string => req.ip ?? req.socket.remoteAddress ?? '';

/**
 * Opens a Server-Sent Events stream and forwards the store's order events that `keep`
 * lets through. Sends 'connected' first, so a page that reconnects knows to reload.
 */
function openStream(req: Request, res: Response, store: Store, keep: (e: OrderEventWithToken) => boolean): void {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
  });
  const send = (event: string, data: unknown): void => {
    res.write(`event:${event}\ndata:${typeof data === 'string' ? data : JSON.stringify(data)}\n\n`);
  };
  send('connected', 'ok');

  const onOrder = (e: OrderEventWithToken): void => {
    if (!keep(e)) return;
    const { type, order }: OrderEvent = e; // never the customer token
    send(type, order);
  };
  store.events.on('order', onOrder);
  // A comment line now and then keeps proxies from closing an idle connection.
  const ping = setInterval(() => res.write(': ping\n\n'), 25_000);

  req.on('close', () => {
    clearInterval(ping);
    store.events.off('order', onOrder);
  });
}

/** Builds the web app. Tests call this to get a fresh app with empty data. */
export function createApp({
  adminPin,
  store = createStore(),
  log = console.log,
  webDir = WEB_DIR,
  uploadsDir = DEFAULT_UPLOADS_DIR,
  trustProxy = 0,
}: AppOptions): Express {
  const menuPhotos = join(uploadsDir, 'menus');
  mkdirSync(menuPhotos, { recursive: true });
  if (!PIN.test(adminPin)) throw new Error('ADMIN_PIN은 숫자 4~12자리여야 합니다.');
  const staffSessions = createSessions<{ shopId: string }>();
  const adminSessions = createSessions<true>();
  const lockout = createLockout();

  const app = express();
  app.disable('x-powered-by');
  if (trustProxy > 0) app.set('trust proxy', trustProxy);
  app.use((_req, res, next) => {
    res.set({ 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', 'X-Frame-Options': 'DENY' });
    next();
  });
  app.use(express.json({ limit: '32kb' }));

  const cookieOptions = (req: Request): CookieOptions => ({
    httpOnly: true,
    sameSite: 'strict', // not sent from other sites' pages, which stops forged requests
    secure: req.secure,
    path: '/',
  });

  // ---------------------------------------------------------------- customers

  /** For uptime monitors and the container health check: 200 when the database answers. */
  app.get('/api/health', (_req, res) => {
    store.health();
    res.set('Cache-Control', 'no-store').json({ status: 'ok' });
  });

  /** Shops customers can choose, with whether each takes orders right now. */
  app.get('/api/shops', (_req, res) => {
    res.json(store.shops.list());
  });

  app.get('/api/shops/:shopId', (req, res) => {
    const shop = store.shops.get(req.params.shopId);
    if (!shop.active) throw new HttpError(404, `없는 매장입니다: ${req.params.shopId}`);
    res.json(shop);
  });

  /**
   * Menu API, versioned by the API-Version header; no header means version 1.
   * ?shop=gangnam marks that shop's sold-out menus (available: false).
   */
  app.get('/api/menus', (req, res) => {
    const shop = typeof req.query.shop === 'string' ? req.query.shop : undefined;
    const version = req.get('API-Version') ?? '1';
    if (version === '1') {
      res.json(store.listMenus(shop)); // v1: flat list
    } else if (version === '2') {
      res.json(store.listMenusByCategory(shop)); // v2: grouped by category
    } else {
      throw new HttpError(400, `지원하지 않는 API 버전입니다: ${version}`);
    }
  });

  // Fixed paths (/mine, /mine/stream) come before /:id.

  /** Customer places an order: { shopId, items, type, memo }. */
  app.post('/api/orders', (req, res) => {
    res.status(201).json(store.createOrder(req.body, req.get(CUSTOMER_TOKEN)));
  });

  /** Customer's "내 주문" screen: this browser's recent orders at any shop, newest first. */
  app.get('/api/orders/mine', (req, res) => {
    const token = req.get(CUSTOMER_TOKEN);
    if (token === undefined) throw new HttpError(400, `${CUSTOMER_TOKEN} 헤더가 필요합니다.`);
    res.json(store.listMine(token));
  });

  /**
   * Live updates of this customer's orders only. EventSource cannot send headers, so the
   * token comes in the query string.
   */
  app.get('/api/orders/mine/stream', (req, res) => {
    const token = req.query.token;
    if (typeof token !== 'string') throw new HttpError(400, 'token 값이 필요합니다.');
    checkToken(token);
    openStream(req, res, store, (e) => e.customerToken === token);
  });

  /** Customer cancels their own order before it is started. */
  app.post('/api/orders/:id/cancel', async (req, res) => {
    res.json(await store.cancelByCustomer(idParam(req), customerToken(req)));
  });

  // ---- online payment (only when payment keys are set) ----

  /** Whether customers pay in the app, and the payment widget's public client key. */
  app.get('/api/payments/config', (_req, res) => {
    res.json(store.paymentConfig());
  });

  /** Customer starts paying for the cart: { shopId, items, type, memo } -> the checkout with its amount. */
  app.post('/api/checkouts', (req, res) => {
    res.status(201).json(store.createCheckout(req.body, req.get(CUSTOMER_TOKEN)));
  });

  app.get('/api/checkouts/:id', (req, res) => {
    res.json(store.getCheckout(req.params.id, customerToken(req)));
  });

  /** Back from the payment widget: { paymentKey, amount } -> the order, once the payment is confirmed. */
  app.post('/api/checkouts/:id/confirm', async (req, res) => {
    const order = await store.confirmCheckout(req.params.id, customerToken(req), field(req, 'paymentKey'), field(req, 'amount'));
    res.json(order);
  });

  // ---------------------------------------------------------------- shop staff

  /** Staff sign in to one shop with that shop's PIN: { shopId, pin }. */
  app.post('/api/staff/login', (req, res) => {
    const shopId = field(req, 'shopId');
    const key = `staff|${String(shopId)}|${clientAddress(req)}`;
    lockout.check(key);
    const shop = typeof shopId === 'string' ? store.shops.list().find((s) => s.id === shopId) : undefined;
    if (!shop || !store.shops.verifyPin(shopId, field(req, 'pin'))) {
      lockout.fail(key);
      throw new HttpError(401, '매장 또는 PIN이 올바르지 않습니다.');
    }
    lockout.clear(key);
    res.cookie(STAFF_COOKIE, staffSessions.create({ shopId: shop.id }), { ...cookieOptions(req), maxAge: SESSION_MS });
    log(`staff login: ${shop.name}`);
    res.json(shop);
  });

  app.post('/api/staff/logout', (req, res) => {
    staffSessions.delete(readCookie(req.headers.cookie, STAFF_COOKIE));
    res.clearCookie(STAFF_COOKIE, cookieOptions(req));
    res.status(204).end();
  });

  /** Every other staff API needs a session; it acts on that session's shop only. */
  app.use('/api/staff', (req, res, next) => {
    const session = staffSessions.get(readCookie(req.headers.cookie, STAFF_COOKIE));
    // A shop HQ has closed down stops working at once.
    if (!session || !store.shops.list().some((s) => s.id === session.shopId)) {
      throw new HttpError(401, '직원 로그인이 필요합니다.');
    }
    res.locals.shopId = session.shopId;
    next();
  });
  const shopOf = (res: Response): string => res.locals.shopId as string;

  /** The signed-in shop, with its pause switch and hours. */
  app.get('/api/staff/session', (_req, res) => {
    res.json(store.shops.get(shopOf(res)));
  });

  /** Pause or resume taking orders: { paused: true }. */
  app.patch('/api/staff/shop', (req, res) => {
    const shop = store.shops.setPaused(shopOf(res), field(req, 'paused'));
    log(`${shop.name}: 주문 ${shop.paused ? '일시중지' : '재개'}`);
    res.json(shop);
  });

  /** The shop's board: every order not yet completed or canceled. */
  app.get('/api/staff/orders', (_req, res) => {
    res.json(store.listActive(shopOf(res)));
  });

  /** The shop's orders of business days ?from=&to= (default today), every status, newest first. */
  app.get('/api/staff/orders/history', (req, res) => {
    res.json(store.listOrders(store.sales.query({ ...req.query, shop: shopOf(res) })));
  });

  /** Live stream (Server-Sent Events) of the shop's order events. */
  app.get('/api/staff/orders/stream', (req, res) => {
    const shopId = shopOf(res);
    openStream(req, res, store, (e) => e.order.shopId === shopId);
  });

  app.get('/api/staff/orders/:id', (req, res) => {
    res.json(store.getOrder(idParam(req), shopOf(res)));
  });

  /** Staff move an order to its next status. */
  app.patch('/api/staff/orders/:id/status', (req, res) => {
    res.json(store.changeStatus(shopOf(res), idParam(req), field(req, 'status')));
  });

  app.post('/api/staff/orders/:id/cancel', async (req, res) => {
    res.json(await store.cancelByStaff(shopOf(res), idParam(req)));
  });

  /** Staff mark a menu sold out or back on sale at their shop: { available: false }. */
  app.patch('/api/staff/menus/:id', (req, res) => {
    const menu = store.setAvailable(shopOf(res), idParam(req), field(req, 'available'));
    log(`${store.shops.name(shopOf(res))}: ${menu.name} -> ${menu.available ? '판매중' : '품절'}`);
    res.json(menu);
  });

  /** The shop's sales: ?from=YYYY-MM-DD&to=YYYY-MM-DD (default today). */
  app.get('/api/staff/sales', (req, res) => {
    res.json(store.sales.report(store.sales.query({ ...req.query, shop: shopOf(res) })));
  });

  // ---------------------------------------------------------------- HQ (본사)

  app.post('/api/admin/login', (req, res) => {
    const key = `admin|${clientAddress(req)}`;
    lockout.check(key);
    if (!samePin(field(req, 'pin'), adminPin)) {
      lockout.fail(key);
      throw new HttpError(401, 'PIN이 올바르지 않습니다.');
    }
    lockout.clear(key);
    res.cookie(ADMIN_COOKIE, adminSessions.create(true), { ...cookieOptions(req), maxAge: SESSION_MS });
    res.status(204).end();
  });

  app.post('/api/admin/logout', (req, res) => {
    adminSessions.delete(readCookie(req.headers.cookie, ADMIN_COOKIE));
    res.clearCookie(ADMIN_COOKIE, cookieOptions(req));
    res.status(204).end();
  });

  app.use('/api/admin', (req, _res, next) => {
    if (!adminSessions.get(readCookie(req.headers.cookie, ADMIN_COOKIE))) {
      throw new HttpError(401, '본사 로그인이 필요합니다.');
    }
    next();
  });

  app.get('/api/admin/session', (_req, res) => {
    res.status(204).end();
  });

  /** Every shop, inactive ones included. */
  app.get('/api/admin/shops', (_req, res) => {
    res.json(store.shops.list(true));
  });

  /** Add a shop: { id, name, address, phone, openTime, closeTime, pin }. */
  app.post('/api/admin/shops', (req, res) => {
    const shop = store.shops.create(req.body);
    log(`HQ: 매장 추가 ${shop.id} ${shop.name}`);
    res.status(201).json(shop);
  });

  /** Change a shop; fields left out stay. A new PIN or deactivation signs its staff out. */
  app.patch('/api/admin/shops/:shopId', (req, res) => {
    const shopId = req.params.shopId;
    const shop = store.shops.update(shopId, req.body);
    if (field(req, 'pin') !== undefined || !shop.active) staffSessions.deleteWhere((s) => s.shopId === shopId);
    log(`HQ: 매장 변경 ${shop.id} ${shop.name}`);
    res.json(shop);
  });

  // ---- HQ: menu, prices and options ----

  /** The whole menu, discontinued items included, and every option group. */
  app.get('/api/admin/catalog', (_req, res) => {
    res.json(store.catalog.admin());
  });

  /** Add a menu: { name, category, price, description, badge, groupIds, active }. */
  app.post('/api/admin/menus', (req, res) => {
    const menu = store.catalog.createMenu(req.body);
    log(`HQ: 메뉴 추가 #${menu.id} ${menu.name} ${menu.price}원`);
    res.status(201).json(menu);
  });

  /** Change a menu; fields left out stay. Orders already placed keep their prices. */
  app.patch('/api/admin/menus/:id', (req, res) => {
    const before = store.catalog.admin().menus.find((m) => m.id === idParam(req));
    const menu = store.catalog.updateMenu(idParam(req), req.body);
    const price = before && before.price !== menu.price ? ` 가격 ${before.price}→${menu.price}원` : '';
    log(`HQ: 메뉴 변경 #${menu.id} ${menu.name}${price}${menu.active ? '' : ' (판매 종료)'}`);
    res.json(menu);
  });

  /** Move a menu up or down: { direction: -1 | 1 }. Returns the whole new order. */
  app.post('/api/admin/menus/:id/move', (req, res) => {
    res.json(store.catalog.moveMenu(idParam(req), field(req, 'direction')));
  });

  /** Upload a menu photo: the image file itself as the body (JPG, PNG or WEBP). */
  app.put(
    '/api/admin/menus/:id/image',
    express.raw({ type: ['image/jpeg', 'image/png', 'image/webp'], limit: MAX_PHOTO }),
    (req, res) => {
      const data: unknown = req.body;
      const type = Buffer.isBuffer(data) ? photoType(data) : undefined;
      if (!Buffer.isBuffer(data) || !type) {
        throw new HttpError(400, `JPG, PNG, WEBP 사진만 올릴 수 있습니다 (${MAX_PHOTO.toUpperCase()}까지).`);
      }
      const id = idParam(req);
      if (!store.catalog.admin().menus.some((m) => m.id === id)) throw new HttpError(404, `없는 메뉴입니다: ${id}`);
      // A new name every time, so browsers never show the old photo from their cache.
      const file = `menu-${id}-${randomBytes(6).toString('hex')}.${type}`;
      writeFileSync(join(menuPhotos, file), data);
      const { menu, old } = store.catalog.setImage(id, `/uploads/menus/${file}`);
      if (old.startsWith('/uploads/menus/')) rmSync(join(menuPhotos, basename(old)), { force: true });
      log(`HQ: 메뉴 사진 변경 #${id} ${menu.name}`);
      res.json(menu);
    },
  );

  /** Add an option group: { name, type: 'single' | 'multi', max, choices: [{ name, price }] }. */
  app.post('/api/admin/option-groups', (req, res) => {
    const group = store.catalog.createGroup(req.body);
    log(`HQ: 옵션 추가 ${group.name}`);
    res.status(201).json(group);
  });

  /** Change an option group; every menu using it changes with it. */
  app.patch('/api/admin/option-groups/:groupId', (req, res) => {
    const group = store.catalog.updateGroup(req.params.groupId, req.body);
    log(`HQ: 옵션 변경 ${group.name}`);
    res.json(group);
  });

  /** Sales of every shop or one: ?from=YYYY-MM-DD&to=YYYY-MM-DD&shop=gangnam (default today, all shops). */
  app.get('/api/admin/sales', (req, res) => {
    res.json(store.sales.report(store.sales.query(req.query)));
  });

  /** Orders of a period (?from=&to=&shop=), every status, newest first. */
  app.get('/api/admin/orders', (req, res) => {
    res.json(store.listOrders(store.sales.query(req.query)));
  });

  app.get('/api/admin/orders/:id', (req, res) => {
    res.json(store.getOrder(idParam(req)));
  });

  /** The same period's orders as a CSV file for Excel. */
  app.get('/api/admin/sales.csv', (req, res) => {
    const q = store.sales.query(req.query);
    const name = `sales-${q.shopId ?? 'all'}-${q.from}${q.to === q.from ? '' : `_${q.to}`}.csv`;
    res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${name}"` });
    res.send(store.sales.csv(q));
  });

  app.delete('/api/admin/option-groups/:groupId', (req, res) => {
    store.catalog.deleteGroup(req.params.groupId);
    res.status(204).end();
  });

  store.events.on('order', ({ type, order }) => {
    log(`${type} #${order.id} ${order.shopName} ${order.number}번 (${order.statusLabel})`);
  });

  // ---- Errors: same JSON shape as Spring Boot, so the pages read err.message the same way ----
  app.use('/api', () => {
    throw new HttpError(404, '없는 API 주소입니다.');
  });

  // ---- Uploaded menu photos. Each upload has a new name, so they can be cached for long. ----
  app.use('/uploads', express.static(uploadsDir, { maxAge: '30d', index: false }));

  // ---- Old addresses: printed QR codes, bookmarks, notes on the counter, payments in flight ----
  for (const [from, to] of OLD_PAGES) {
    app.get(from, (req, res) => res.redirect(301, to + queryOf(req)));
  }
  app.get('/console{/*path}', (req, res) => {
    const rest = req.path.slice('/console'.length);
    res.redirect(301, (rest || '/') + queryOf(req));
  });

  // ---- Screens (after the API, so /api/... never reaches the pages) ----
  app.use(webPages(webDir));

  const handleError: ErrorRequestHandler = (err: unknown, req, res, _next) => {
    let status = 500;
    let message = '서버 오류가 발생했습니다.';
    if (err instanceof HttpError) {
      ({ status, message } = err);
    } else if (typeof err === 'object' && err !== null && 'type' in err && err.type === 'entity.parse.failed') {
      status = 400;
      message = '요청 형식(JSON)이 올바르지 않습니다.';
    } else if (typeof err === 'object' && err !== null && 'type' in err && err.type === 'entity.too.large') {
      status = 413;
      message = `요청이 너무 큽니다. (사진은 ${MAX_PHOTO.toUpperCase()}까지)`;
    } else {
      console.error(err);
    }
    const body: ErrorBody = {
      timestamp: new Date().toISOString(),
      status,
      error: STATUS_CODES[status],
      message,
      path: req.originalUrl,
    };
    res.status(status).json(body);
  };
  app.use(handleError);

  return app;
}

/** Pages of the app before web/ (Vite pages and /console), and where they are now. */
const OLD_PAGES: [string, string][] = [
  ['/index.html', '/'],
  ['/shops.html', '/shops'],
  ['/orders.html', '/orders'],
  // Toss sends customers back here with ?paymentKey=&orderId=&amount=; the query goes along.
  ['/checkout.html', '/checkout'],
  ['/staff.html', '/staff'],
  ['/admin.html', '/admin'],
];

/** The request's query string with its "?", or "". */
function queryOf(req: Request): string {
  const at = req.originalUrl.indexOf('?');
  return at < 0 ? '' : req.originalUrl.slice(at);
}

/**
 * The static export of web/: /staff/menus is staff/menus.html, / is index.html, and files such
 * as /menus/latte.jpg are served as they are. Scripts and styles under _next have content
 * hashes in their names, so they are cached for good; the pages are checked again on every
 * visit, so an update shows at once.
 */
function webPages(dir: string): express.Router {
  const router = express.Router();
  router.use('/_next', express.static(join(dir, '_next'), { maxAge: '365d', immutable: true, index: false }));
  router.use(express.static(dir, {
      index: false,
      redirect: false,
      maxAge: '1h',
      // Pages change with every build; photos and icons can stay for an hour.
      setHeaders: (res, file) => file.endsWith('.html') && res.setHeader('Cache-Control', 'no-cache'),
    }));
  router.get('/{*path}', (req, res, next) => {
    const path = req.path.replace(/\/+$/, '');
    // Only plain page names: letters, digits, - and / (no dots, so never outside the folder).
    const page = path === '' ? 'index' : /^(\/[a-z0-9-]+)+$/.test(path) ? path.slice(1) : undefined;
    if (page !== undefined && !existsSync(join(dir, 'index.html'))) {
      res.status(503).type('text/plain; charset=utf-8').send('화면이 아직 빌드되지 않았습니다. `npm run build`를 실행해 주세요.');
      return;
    }
    const file = page !== undefined && existsSync(join(dir, `${page}.html`)) ? `${page}.html` : undefined;
    res.set('Cache-Control', 'no-cache');
    if (file) res.sendFile(file, { root: dir }, (err) => err && next(err));
    else if (existsSync(join(dir, '404.html'))) res.status(404).sendFile('404.html', { root: dir }, (err) => err && next(err));
    else res.status(404).type('text/plain; charset=utf-8').send('없는 페이지입니다.');
  });
  return router;
}
