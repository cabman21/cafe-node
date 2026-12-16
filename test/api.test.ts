// API tests: shops, menus and options, ordering, pickup numbers, cancel, sold-out, pause,
// staff and HQ sign-in, live streams, saved data and upgrades, and the built pages.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { createApp } from '../src/app.ts';
import { withinHours } from '../src/shops.ts';
import { createStore } from '../src/store.ts';
import type { Store } from '../src/store.ts';
import type {
  AdminMenu,
  Catalog,
  ErrorBody,
  Menu,
  MenuCategory,
  OptionGroup,
  OptionPicks,
  OrderDto,
  OrderStatus,
  SalesReport,
  ShopDto,
} from '../src/types.ts';

const ADMIN_PIN = '99887766';
const GANGNAM_PIN = '246810';
const HONGDAE_PIN = '135790';
/** 12:00 in Seoul, inside every test shop's opening hours whenever the tests run. */
const NOON = new Date('2026-12-15T03:00:00Z');

let store: Store;
/** Uploaded photos go here during the tests, not into the project's data folder. */
const uploadsDir = mkdtempSync(join(tmpdir(), 'cafe-uploads-'));
let server: Server;
let base: string;
/** Cookie headers of signed-in sessions. */
let admin: string;
let gangnam: string;
let hongdae: string;

async function listen(app: ReturnType<typeof createApp>): Promise<{ server: Server; base: string }> {
  const s = await new Promise<Server>((resolve, reject) => {
    const srv = app.listen(0, (err?: Error) => (err ? reject(err) : resolve(srv)));
  });
  return { server: s, base: `http://localhost:${(s.address() as AddressInfo).port}` };
}

const json = { 'Content-Type': 'application/json' };

/** The screens' static files (menu photos), as they are before a build. */
const PUBLIC_DIR = fileURLToPath(new URL('../web/public', import.meta.url));

function post(at: string, path: string, body: unknown, cookie = ''): Promise<Response> {
  return fetch(at + path, { method: 'POST', headers: { ...json, Cookie: cookie }, body: JSON.stringify(body) });
}

/** Signs in and returns the session cookie ("name=value"). */
async function cookieOf(res: Response): Promise<string> {
  assert.ok(res.ok, `login failed: ${res.status}`);
  const cookie = res.headers.get('set-cookie') ?? '';
  assert.match(cookie, /HttpOnly/i);
  assert.match(cookie, /SameSite=Strict/i);
  await res.arrayBuffer();
  return cookie.split(';')[0] ?? '';
}

before(async () => {
  // A fresh app with an empty in-memory database on a random free port.
  store = createStore({ now: () => NOON });
  // Pages are left out (web/public: photos only); the page tests below bring their own build.
  ({ server, base } = await listen(createApp({ adminPin: ADMIN_PIN, store, log: () => {}, uploadsDir, webDir: PUBLIC_DIR })));

  admin = await cookieOf(await post(base, '/api/admin/login', { pin: ADMIN_PIN }));
  for (const [id, name, pin] of [
    ['gangnam', '강남역점', GANGNAM_PIN],
    ['hongdae', '홍대입구점', HONGDAE_PIN],
  ] as const) {
    const res = await post(base, '/api/admin/shops', { id, name, address: `서울 ${name}`, pin }, admin);
    assert.equal(res.status, 201);
  }
  gangnam = await cookieOf(await post(base, '/api/staff/login', { shopId: 'gangnam', pin: GANGNAM_PIN }));
  hongdae = await cookieOf(await post(base, '/api/staff/login', { shopId: 'hongdae', pin: HONGDAE_PIN }));
});

after(() => {
  server.closeAllConnections();
  server.close();
  rmSync(uploadsDir, { recursive: true, force: true });
});

/** Reads a JSON response body as the given type. */
async function read<T>(res: Response): Promise<T> {
  return (await res.json()) as T;
}

async function message(res: Response): Promise<string> {
  return (await read<ErrorBody>(res)).message;
}

interface Line {
  menuId: number;
  quantity: number;
  options?: OptionPicks;
}

function order(items: Line[], token?: string, extra: Record<string, unknown> = {}): Promise<Response> {
  const headers = token ? { ...json, 'Customer-Token': token } : json;
  return fetch(`${base}/api/orders`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ shopId: 'gangnam', items, ...extra }),
  });
}

async function placeOrder(token?: string, shopId = 'gangnam'): Promise<OrderDto> {
  // Menu 1 = 아메리카노 4,500원, menu 2 = 카페라떼 5,000원, default options (ICE, 레귤러)
  const res = await order([{ menuId: 1, quantity: 2 }, { menuId: 2, quantity: 1 }], token, { shopId });
  assert.equal(res.status, 201, await res.clone().text());
  const body = await read<OrderDto & { customerToken?: string }>(res);
  assert.equal(body.status, 'RECEIVED');
  assert.equal(body.shopId, shopId);
  assert.equal(body.totalPrice, 4500 * 2 + 5000);
  assert.equal(body.items.length, 2);
  assert.equal(body.customerToken, undefined, 'token must never be sent back');
  return body;
}

/** A staff API call as the given shop (default 강남역점). */
function staffFetch(path: string, init: RequestInit = {}, cookie = gangnam): Promise<Response> {
  return fetch(base + path, { ...init, headers: { ...json, ...init.headers, Cookie: cookie } });
}

function changeStatus(id: number, status: OrderStatus, cookie = gangnam): Promise<Response> {
  return staffFetch(`/api/staff/orders/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }, cookie);
}

async function activeIds(cookie = gangnam): Promise<number[]> {
  return (await read<OrderDto[]>(await staffFetch('/api/staff/orders', {}, cookie))).map((o) => o.id);
}

function mine(token?: string): Promise<Response> {
  return fetch(`${base}/api/orders/mine`, token ? { headers: { 'Customer-Token': token } } : {});
}

function customerCancel(id: number, token: string): Promise<Response> {
  return fetch(`${base}/api/orders/${id}/cancel`, { method: 'POST', headers: { 'Customer-Token': token } });
}

function adminPatch(shopId: string, body: unknown): Promise<Response> {
  return fetch(`${base}/api/admin/shops/${shopId}`, {
    method: 'PATCH',
    headers: { ...json, Cookie: admin },
    body: JSON.stringify(body),
  });
}

// ---- shops ----

test('customers see the active shops with whether each takes orders', async () => {
  const shops = await read<ShopDto[]>(await fetch(`${base}/api/shops`));
  assert.deepEqual(shops.map((s) => s.id), ['gangnam', 'hongdae']);
  assert.equal(shops[0]?.name, '강남역점');
  assert.equal(shops[0]?.ordering, true);
  assert.ok(!JSON.stringify(shops).includes('pin'), 'PIN data must never be sent');

  assert.equal((await read<ShopDto>(await fetch(`${base}/api/shops/hongdae`))).name, '홍대입구점');
  assert.equal((await fetch(`${base}/api/shops/nowhere`)).status, 404);
});

test('opening hours, including hours past midnight', () => {
  assert.ok(withinHours('08:00', '08:00', '22:00'));
  assert.ok(!withinHours('22:00', '08:00', '22:00'));
  assert.ok(!withinHours('07:59', '08:00', '22:00'));
  assert.ok(withinHours('01:30', '18:00', '02:00'));
  assert.ok(!withinHours('02:00', '18:00', '02:00'));
  assert.ok(withinHours('03:00', '00:00', '00:00'), 'equal times: open all day');
});

test('a shop outside its opening hours does not take orders', () => {
  const s = createStore({ now: () => new Date('2026-12-15T14:30:00Z') }); // 23:30 in Seoul
  s.shops.create({ id: 'late', name: '늦은점', pin: '1234', openTime: '08:00', closeTime: '22:00' });
  s.shops.create({ id: 'night', name: '심야점', pin: '1234', openTime: '18:00', closeTime: '02:00' });
  assert.equal(s.shops.get('late').ordering, false);
  assert.match(s.shops.get('late').notice, /영업시간/);
  assert.throws(() => s.createOrder({ shopId: 'late', items: [{ menuId: 1, quantity: 1 }] }, undefined), /영업시간/);
  assert.equal(s.createOrder({ shopId: 'night', items: [{ menuId: 1, quantity: 1 }] }, undefined).number, 1);
  s.close();
});

test('an order needs an existing shop', async () => {
  assert.equal((await order([{ menuId: 1, quantity: 1 }], undefined, { shopId: undefined })).status, 400);
  assert.equal((await order([{ menuId: 1, quantity: 1 }], undefined, { shopId: 'nowhere' })).status, 404);
});

// ---- menus & API versions ----

test('no API-Version header gets v1: flat menu list with photos, descriptions and options', async () => {
  const menus = await read<Menu[]>(await fetch(`${base}/api/menus`));
  assert.equal(menus.length, 10);
  assert.equal(menus[0]?.name, '아메리카노');
  assert.equal(menus[0]?.price, 4500);
  assert.equal(menus[0]?.badge, 'BEST');
  assert.ok(menus.every((m) => m.description.length > 0 && m.image.startsWith('/menus/')));
  assert.deepEqual(menus[0]?.options.map((g) => g.id), ['temp', 'size', 'shot', 'syrup']);
});

test('API-Version 2 groups menus by category in menu order', async () => {
  const groups = await read<MenuCategory[]>(
    await fetch(`${base}/api/menus?shop=gangnam`, { headers: { 'API-Version': '2' } }),
  );
  assert.deepEqual(groups.map((g) => g.category), ['커피', '음료', '디저트']);
  assert.equal(groups[0]?.menus.length, 5);
  assert.equal(groups[2]?.menus[0]?.name, '치즈케이크');
});

test('every menu has a photo the server can serve', async () => {
  const menus = await read<Menu[]>(await fetch(`${base}/api/menus`));
  for (const m of menus) {
    const res = await fetch(`${base}${m.image}`);
    assert.equal(res.status, 200, `${m.name}: ${m.image}`);
    assert.equal(res.headers.get('content-type'), 'image/jpeg', `${m.name}: ${m.image}`);
    await res.arrayBuffer();
  }
});

test('unknown API version or shop is rejected', async () => {
  assert.equal((await fetch(`${base}/api/menus`, { headers: { 'API-Version': '3' } })).status, 400);
  assert.equal((await fetch(`${base}/api/menus?shop=nowhere`)).status, 404);
});

// ---- options and prices ----

test('options are priced on the server and copied into the order', async () => {
  const res = await order([
    { menuId: 1, quantity: 2, options: { temp: ['HOT'], size: ['L'], shot: ['1'], syrup: ['vanilla', 'hazelnut'] } },
  ]);
  assert.equal(res.status, 201);
  const o = await read<OrderDto>(res);
  const item = o.items[0];
  assert.equal(item?.unitPrice, 4500 + 1000 + 500 + 500 + 500);
  assert.equal(o.totalPrice, (4500 + 1000 + 500 + 500 + 500) * 2);
  assert.deepEqual(
    item?.options.map((x) => x.choice),
    ['HOT', '라지', '1샷 추가', '바닐라 시럽', '헤이즐넛 시럽'],
  );
});

test('left-out options get their defaults; "추가 안 함" is not listed', async () => {
  const o = await read<OrderDto>(await order([{ menuId: 1, quantity: 1 }]));
  assert.deepEqual(o.items[0]?.options.map((x) => x.choice), ['ICE', '레귤러']);
  assert.equal(o.items[0]?.unitPrice, 4500);
});

test('wrong options are rejected with a reason', async () => {
  const bad: [OptionPicks, RegExp][] = [
    [{ temp: ['WARM'] }, /없는 항목/],
    [{ temp: ['HOT', 'ICE'] }, /하나만/],
    [{ syrup: ['vanilla', 'hazelnut', 'caramel'] }, /2개까지/],
    [{ syrup: ['vanilla', 'vanilla'] }, /두 번/],
    [{ topping: ['x'] }, /없는 옵션/],
  ];
  for (const [options, reason] of bad) {
    const res = await order([{ menuId: 1, quantity: 1, options }]);
    assert.equal(res.status, 400, JSON.stringify(options));
    assert.match(await message(res), reason);
  }
  // 콜드브루 is ICE only: its 온도 group has no HOT.
  assert.equal((await order([{ menuId: 5, quantity: 1, options: { 'temp-ice': ['HOT'] } }])).status, 400);
  assert.equal((await order([{ menuId: 5, quantity: 1, options: { temp: ['HOT'] } }])).status, 400);
});

// ---- order type, memo, pickup number ----

test('dine-in / takeout and the memo are kept; takeout is the default', async () => {
  const o = await read<OrderDto>(await order([{ menuId: 9, quantity: 1 }], undefined, { type: 'DINE_IN', memo: '  포크 2개 주세요 \n' }));
  assert.equal(o.type, 'DINE_IN');
  assert.equal(o.memo, '포크 2개 주세요');
  assert.equal((await read<OrderDto>(await order([{ menuId: 9, quantity: 1 }]))).type, 'TAKEOUT');

  assert.equal((await order([{ menuId: 9, quantity: 1 }], undefined, { type: 'DELIVERY' })).status, 400);
  assert.equal((await order([{ menuId: 9, quantity: 1 }], undefined, { memo: '가'.repeat(51) })).status, 400);
});

test('pickup numbers count per shop and start again at 1 the next day (Korea time)', () => {
  let clock = new Date('2026-12-15T14:59:00Z'); // 23:59 in Seoul
  const s = createStore({ now: () => clock });
  for (const id of ['a1', 'b2']) s.shops.create({ id, name: id, pin: '1234', openTime: '00:00', closeTime: '00:00' });
  const place = (shopId: string): number => s.createOrder({ shopId, items: [{ menuId: 1, quantity: 1 }] }, undefined).number;
  assert.equal(place('a1'), 1);
  assert.equal(place('a1'), 2);
  assert.equal(place('b2'), 1, 'another shop has its own numbers');
  clock = new Date('2026-12-15T15:00:00Z'); // 00:00 next day in Seoul
  assert.equal(place('a1'), 1);
  assert.equal(place('b2'), 1);
  s.close();
});

// ---- order flow (staff) ----

test('order goes through every status and leaves the staff board', async () => {
  const { id } = await placeOrder();
  assert.ok((await activeIds()).includes(id));

  assert.equal((await changeStatus(id, 'PREPARING')).status, 200);
  const ready = await read<OrderDto>(await changeStatus(id, 'READY'));
  assert.equal(ready.statusLabel, '픽업대기');

  assert.equal((await changeStatus(id, 'COMPLETED')).status, 200);
  assert.ok(!(await activeIds()).includes(id));
});

test("each shop's staff see and handle only their own shop's orders", async () => {
  const g = await placeOrder(undefined, 'gangnam');
  const h = await placeOrder(undefined, 'hongdae');
  assert.ok((await activeIds(gangnam)).includes(g.id));
  assert.ok(!(await activeIds(gangnam)).includes(h.id));
  assert.ok((await activeIds(hongdae)).includes(h.id));

  assert.equal((await changeStatus(g.id, 'PREPARING', hongdae)).status, 404);
  assert.equal((await staffFetch(`/api/staff/orders/${g.id}/cancel`, { method: 'POST' }, hongdae)).status, 404);
  assert.equal((await changeStatus(g.id, 'PREPARING', gangnam)).status, 200);
});

test('cannot skip a status, and the reason comes back for the screen', async () => {
  const { id } = await placeOrder();
  const res = await changeStatus(id, 'READY');
  assert.equal(res.status, 409);
  assert.equal(await message(res), '주문 상태를 접수에서 픽업대기(으)로 바꿀 수 없습니다.');
});

test('rejects unknown menu, empty order, bad quantity, bad status and bad JSON', async () => {
  assert.equal((await order([{ menuId: 999, quantity: 1 }])).status, 400);
  assert.equal((await order([])).status, 400);
  assert.equal((await order([{ menuId: 1, quantity: 0 }])).status, 400);
  assert.equal((await order([{ menuId: 1, quantity: 21 }])).status, 400);

  const { id } = await placeOrder();
  const badStatus = await staffFetch(`/api/staff/orders/${id}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status: 'BURNT' }),
  });
  assert.equal(badStatus.status, 400);

  const badJson = await fetch(`${base}/api/orders`, { method: 'POST', headers: json, body: '{oops' });
  assert.equal(badJson.status, 400);
});

test('unknown order is 404', async () => {
  const res = await changeStatus(99999, 'PREPARING');
  assert.equal(res.status, 404);
  assert.equal(await message(res), '없는 주문입니다: 99999');
});

test('only one of many simultaneous clicks wins; the rest get 409', async () => {
  const { id } = await placeOrder();
  const results = await Promise.all(Array.from({ length: 8 }, () => changeStatus(id, 'PREPARING')));
  const codes = results.map((r) => r.status).sort();
  assert.deepEqual(codes, [200, 409, 409, 409, 409, 409, 409, 409]);
});

// ---- cancel ----

test('customer can cancel only their own order, and only before it is started', async () => {
  const alice = randomUUID();
  const a1 = await placeOrder(alice);
  assert.equal((await customerCancel(a1.id, randomUUID())).status, 404, "someone else's order");
  const canceled = await read<OrderDto>(await customerCancel(a1.id, alice));
  assert.equal(canceled.status, 'CANCELED');
  assert.ok(!(await activeIds()).includes(a1.id));

  const a2 = await placeOrder(alice);
  await changeStatus(a2.id, 'PREPARING');
  const late = await customerCancel(a2.id, alice);
  assert.equal(late.status, 409);
  assert.match(await message(late), /카운터/);
});

test('staff can cancel while 접수 or 제조중, not once it is made', async () => {
  const a = await placeOrder();
  await changeStatus(a.id, 'PREPARING');
  const res = await staffFetch(`/api/staff/orders/${a.id}/cancel`, { method: 'POST' });
  assert.equal((await read<OrderDto>(res)).status, 'CANCELED');

  const b = await placeOrder();
  await changeStatus(b.id, 'PREPARING');
  await changeStatus(b.id, 'READY');
  assert.equal((await staffFetch(`/api/staff/orders/${b.id}/cancel`, { method: 'POST' })).status, 409);
});

// ---- sold out and pause, per shop ----

test('sold out at one shop: still listed there, cannot be ordered there, other shops unaffected', async () => {
  const off = await staffFetch('/api/staff/menus/2', { method: 'PATCH', body: JSON.stringify({ available: false }) });
  assert.equal((await read<Menu>(off)).available, false);

  const at = async (shop: string): Promise<boolean | undefined> =>
    (await read<Menu[]>(await fetch(`${base}/api/menus?shop=${shop}`))).find((m) => m.id === 2)?.available;
  assert.equal(await at('gangnam'), false);
  assert.equal(await at('hongdae'), true);

  const res = await order([{ menuId: 2, quantity: 1 }]);
  assert.equal(res.status, 400);
  assert.match(await message(res), /품절/);
  assert.equal((await order([{ menuId: 2, quantity: 1 }], undefined, { shopId: 'hongdae' })).status, 201);

  await staffFetch('/api/staff/menus/2', { method: 'PATCH', body: JSON.stringify({ available: true }) });
  assert.equal((await order([{ menuId: 2, quantity: 1 }])).status, 201);

  const bad = await staffFetch('/api/staff/menus/2', { method: 'PATCH', body: JSON.stringify({ available: 'no' }) });
  assert.equal(bad.status, 400);
});

test('staff can pause taking orders at their shop, and resume', async () => {
  const paused = await read<ShopDto>(await staffFetch('/api/staff/shop', { method: 'PATCH', body: JSON.stringify({ paused: true }) }, hongdae));
  assert.equal(paused.paused, true);
  assert.equal(paused.ordering, false);

  const res = await order([{ menuId: 1, quantity: 1 }], undefined, { shopId: 'hongdae' });
  assert.equal(res.status, 409);
  assert.match(await message(res), /홍대입구점: .*잠시/);
  assert.equal((await order([{ menuId: 1, quantity: 1 }])).status, 201, 'other shops still take orders');

  await staffFetch('/api/staff/shop', { method: 'PATCH', body: JSON.stringify({ paused: false }) }, hongdae);
  assert.equal((await order([{ menuId: 1, quantity: 1 }], undefined, { shopId: 'hongdae' })).status, 201);
});

// ---- staff sign-in ----

test('staff APIs need a signed-in session', async () => {
  for (const [method, path] of [
    ['GET', '/api/staff/orders'],
    ['GET', '/api/staff/orders/stream'],
    ['GET', '/api/staff/session'],
    ['PATCH', '/api/staff/shop'],
    ['PATCH', '/api/staff/orders/1/status'],
    ['POST', '/api/staff/orders/1/cancel'],
    ['PATCH', '/api/staff/menus/1'],
  ] as const) {
    const res = await fetch(base + path, { method, headers: { ...json, Cookie: 'staff_session=forged' } });
    assert.equal(res.status, 401, `${method} ${path}`);
  }
  const session = await read<ShopDto>(await staffFetch('/api/staff/session'));
  assert.equal(session.id, 'gangnam');
  // The old public staff endpoint is gone.
  assert.equal((await fetch(`${base}/api/orders`)).status, 404);
});

test("one shop's PIN does not open another shop", async () => {
  assert.equal((await post(base, '/api/staff/login', { shopId: 'hongdae', pin: GANGNAM_PIN })).status, 401);
  assert.equal((await post(base, '/api/staff/login', { shopId: 'nowhere', pin: GANGNAM_PIN })).status, 401);
});

test('wrong PIN is refused, and an address that keeps guessing is locked out', async () => {
  // Own app, so the lock does not affect the other tests.
  const other = await listen(createApp({ adminPin: ADMIN_PIN, store, log: () => {}, uploadsDir }));
  try {
    for (let i = 0; i < 5; i++) {
      assert.equal((await post(other.base, '/api/staff/login', { shopId: 'gangnam', pin: '000000' })).status, 401);
    }
    const locked = await post(other.base, '/api/staff/login', { shopId: 'gangnam', pin: GANGNAM_PIN });
    assert.equal(locked.status, 429, 'even the right PIN, while locked');
    assert.match(await message(locked), /분 뒤/);

    for (let i = 0; i < 5; i++) assert.equal((await post(other.base, '/api/admin/login', { pin: '0000' })).status, 401);
    assert.equal((await post(other.base, '/api/admin/login', { pin: ADMIN_PIN })).status, 429);
  } finally {
    other.server.closeAllConnections();
    other.server.close();
  }
});

test('logout ends the session', async () => {
  const cookie = await cookieOf(await post(base, '/api/staff/login', { shopId: 'gangnam', pin: GANGNAM_PIN }));
  assert.equal((await staffFetch('/api/staff/session', {}, cookie)).status, 200);
  await staffFetch('/api/staff/logout', { method: 'POST' }, cookie);
  assert.equal((await staffFetch('/api/staff/session', {}, cookie)).status, 401);
});

// ---- HQ ----

test('HQ APIs need the HQ PIN; a shop PIN is not enough', async () => {
  assert.equal((await post(base, '/api/admin/login', { pin: GANGNAM_PIN })).status, 401);
  for (const [method, path] of [
    ['GET', '/api/admin/shops'],
    ['POST', '/api/admin/shops'],
    ['PATCH', '/api/admin/shops/gangnam'],
  ] as const) {
    assert.equal((await fetch(base + path, { method, headers: { ...json, Cookie: gangnam } })).status, 401, `${method} ${path}`);
  }
});

test('HQ checks new shops: code format, duplicates, name and PIN', async () => {
  const add = (body: unknown): Promise<Response> => post(base, '/api/admin/shops', body, admin);
  assert.match(await message(await add({ id: 'Gang Nam', name: 'x', pin: '1234' })), /매장 코드/);
  assert.equal((await add({ id: 'gangnam', name: '중복', pin: '1234' })).status, 409);
  assert.equal((await add({ id: 'jamsil', name: '', pin: '1234' })).status, 400);
  assert.equal((await add({ id: 'jamsil', name: '잠실점', pin: '12' })).status, 400);
  assert.equal((await add({ id: 'jamsil', name: '잠실점', pin: '1234', openTime: '25:00' })).status, 400);
});

test('HQ changes a shop: details, hours, and a new PIN signs its staff out', async () => {
  await post(base, '/api/admin/shops', { id: 'seongsu', name: '성수점', pin: '1111' }, admin);
  const staff = await cookieOf(await post(base, '/api/staff/login', { shopId: 'seongsu', pin: '1111' }));

  const res = await adminPatch('seongsu', { name: '성수역점', openTime: '07:00', closeTime: '23:30' });
  const shop = await read<ShopDto>(res);
  assert.deepEqual([shop.name, shop.openTime, shop.closeTime], ['성수역점', '07:00', '23:30']);
  assert.equal((await staffFetch('/api/staff/session', {}, staff)).status, 200, 'details only: still signed in');

  await adminPatch('seongsu', { pin: '2222' });
  assert.equal((await staffFetch('/api/staff/session', {}, staff)).status, 401, 'new PIN signs staff out');
  assert.equal((await post(base, '/api/staff/login', { shopId: 'seongsu', pin: '1111' })).status, 401);
  assert.equal((await post(base, '/api/staff/login', { shopId: 'seongsu', pin: '2222' })).status, 200);
});

test('a shop HQ turns off disappears for customers and staff, and takes no orders', async () => {
  await post(base, '/api/admin/shops', { id: 'closing', name: '폐점예정점', pin: '3333' }, admin);
  const staff = await cookieOf(await post(base, '/api/staff/login', { shopId: 'closing', pin: '3333' }));

  const off = await read<ShopDto>(await adminPatch('closing', { active: false }));
  assert.equal(off.active, false);
  assert.ok(!(await read<ShopDto[]>(await fetch(`${base}/api/shops`))).some((s) => s.id === 'closing'));
  assert.equal((await fetch(`${base}/api/shops/closing`)).status, 404);
  assert.equal((await staffFetch('/api/staff/session', {}, staff)).status, 401);
  assert.equal((await post(base, '/api/staff/login', { shopId: 'closing', pin: '3333' })).status, 401);
  assert.equal((await order([{ menuId: 1, quantity: 1 }], undefined, { shopId: 'closing' })).status, 409);

  const all = await read<ShopDto[]>(await fetch(`${base}/api/admin/shops`, { headers: { Cookie: admin } }));
  assert.ok(all.some((s) => s.id === 'closing' && !s.active), 'HQ still sees it');
});

// ---- HQ: menu, prices and options (own app, so other tests keep the starting menu) ----

/** An app with its own empty database, an HQ session and one shop. */
async function hqApp() {
  const s = createStore({ now: () => NOON });
  s.shops.create({ id: 'test', name: '테스트점', pin: '1234' });
  const app = await listen(createApp({ adminPin: ADMIN_PIN, store: s, log: () => {}, uploadsDir }));
  const cookie = await cookieOf(await post(app.base, '/api/admin/login', { pin: ADMIN_PIN }));
  const send = (method: string, path: string, body?: unknown): Promise<Response> =>
    fetch(app.base + path, {
      method,
      headers: { ...json, Cookie: cookie },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  const orderAt = (items: Line[]): Promise<Response> => post(app.base, '/api/orders', { shopId: 'test', items });
  const menus = async (): Promise<Menu[]> => read<Menu[]>(await fetch(`${app.base}/api/menus?shop=test`));
  const close = (): void => {
    app.server.closeAllConnections();
    app.server.close();
    s.close();
  };
  return { ...app, cookie, send, orderAt, menus, close };
}

test('HQ menu APIs need the HQ PIN', async () => {
  for (const [method, path] of [
    ['GET', '/api/admin/catalog'],
    ['POST', '/api/admin/menus'],
    ['PATCH', '/api/admin/menus/1'],
    ['POST', '/api/admin/menus/1/move'],
    ['PUT', '/api/admin/menus/1/image'],
    ['POST', '/api/admin/option-groups'],
    ['PATCH', '/api/admin/option-groups/size'],
    ['DELETE', '/api/admin/option-groups/size'],
  ] as const) {
    assert.equal((await fetch(base + path, { method, headers: { ...json, Cookie: gangnam } })).status, 401, `${method} ${path}`);
  }
  const catalog = await read<Catalog>(await fetch(`${base}/api/admin/catalog`, { headers: { Cookie: admin } }));
  assert.equal(catalog.menus.length, 10);
  assert.deepEqual(catalog.groups.map((g) => g.id), ['temp', 'temp-ice', 'size', 'shot', 'syrup', 'warm']);
});

test('HQ adds a menu: customers see it at the end of its category and can order it', async () => {
  const hq = await hqApp();
  try {
    const res = await hq.send('POST', '/api/admin/menus', {
      name: '아인슈페너', category: '커피', price: 6000, description: '크림을 올린 커피', badge: 'NEW', groupIds: ['size', 'shot'],
    });
    assert.equal(res.status, 201);
    const added = await read<AdminMenu>(res);
    assert.equal(added.id, 11, 'new ids continue after the starting menu');
    assert.equal(added.active, true);
    assert.equal(added.image, '');

    const menus = await hq.menus();
    assert.equal(menus.at(-1)?.name, '아인슈페너');
    assert.deepEqual(menus.at(-1)?.options.map((g) => g.id), ['size', 'shot']);
    const o = await read<OrderDto>(await hq.orderAt([{ menuId: 11, quantity: 1, options: { size: ['L'] } }]));
    assert.equal(o.totalPrice, 7000);

    // A new category appears after the others.
    await hq.send('POST', '/api/admin/menus', { name: '쿠키', category: '베이커리', price: 2500 });
    const groups = await read<MenuCategory[]>(await fetch(`${hq.base}/api/menus`, { headers: { 'API-Version': '2' } }));
    assert.deepEqual(groups.map((g) => g.category), ['커피', '음료', '디저트', '베이커리']);
  } finally {
    hq.close();
  }
});

test('HQ checks menu fields', async () => {
  const hq = await hqApp();
  try {
    const bad: [Record<string, unknown>, RegExp][] = [
      [{ name: '', category: '커피', price: 1000 }, /메뉴 이름/],
      [{ name: 'x', category: '', price: 1000 }, /분류/],
      [{ name: 'x', category: '커피', price: -1 }, /가격/],
      [{ name: 'x', category: '커피', price: 10.5 }, /가격/],
      [{ name: 'x', category: '커피', price: '4500' }, /가격/],
      [{ name: 'x', category: '커피', price: 1000, badge: 'HOT' }, /배지/],
      [{ name: 'x', category: '커피', price: 1000, groupIds: ['nope'] }, /없는 옵션 그룹/],
      [{ name: 'x', category: '커피', price: 1000, groupIds: ['size', 'size'] }, /두 번/],
      [{ name: 'x'.repeat(31), category: '커피', price: 1000 }, /30자/],
    ];
    for (const [body, reason] of bad) {
      const res = await hq.send('POST', '/api/admin/menus', body);
      assert.ok(res.status === 400 || res.status === 404, JSON.stringify(body));
      assert.match(await message(res), reason, JSON.stringify(body));
    }
    assert.equal((await hq.send('PATCH', '/api/admin/menus/999', { price: 1000 })).status, 404);
  } finally {
    hq.close();
  }
});

test('a new price applies to new orders; orders already placed keep theirs', async () => {
  const hq = await hqApp();
  try {
    const before = await read<OrderDto>(await hq.orderAt([{ menuId: 1, quantity: 1 }]));
    assert.equal(before.totalPrice, 4500);

    const changed = await read<AdminMenu>(await hq.send('PATCH', '/api/admin/menus/1', { price: 4800 }));
    assert.equal(changed.price, 4800);
    assert.equal(changed.name, '아메리카노', 'fields left out stay');
    assert.equal(changed.badge, 'BEST');

    assert.equal((await hq.menus()).find((m) => m.id === 1)?.price, 4800);
    assert.equal((await read<OrderDto>(await hq.orderAt([{ menuId: 1, quantity: 1 }]))).totalPrice, 4800);
    // The first order still says 4,500.
    const s = await cookieOf(await post(hq.base, '/api/staff/login', { shopId: 'test', pin: '1234' }));
    const board = await read<OrderDto[]>(await fetch(`${hq.base}/api/staff/orders`, { headers: { Cookie: s } }));
    assert.equal(board.find((o) => o.id === before.id)?.totalPrice, 4500);

    // Taking the badge off.
    assert.equal((await read<AdminMenu>(await hq.send('PATCH', '/api/admin/menus/1', { badge: null }))).badge, undefined);
  } finally {
    hq.close();
  }
});

test('a discontinued menu disappears for customers and cannot be ordered, then comes back', async () => {
  const hq = await hqApp();
  try {
    await hq.send('PATCH', '/api/admin/menus/4', { active: false });
    assert.ok(!(await hq.menus()).some((m) => m.id === 4));
    const res = await hq.orderAt([{ menuId: 4, quantity: 1 }]);
    assert.equal(res.status, 400);
    assert.match(await message(res), /판매가 끝난/);
    const catalog = await read<Catalog>(await hq.send('GET', '/api/admin/catalog'));
    assert.equal(catalog.menus.find((m) => m.id === 4)?.active, false, 'HQ still sees it');

    await hq.send('PATCH', '/api/admin/menus/4', { active: true });
    assert.equal((await hq.orderAt([{ menuId: 4, quantity: 1 }])).status, 201);
  } finally {
    hq.close();
  }
});

test('HQ reorders menus', async () => {
  const hq = await hqApp();
  try {
    const res = await hq.send('POST', '/api/admin/menus/2/move', { direction: -1 });
    assert.deepEqual((await read<AdminMenu[]>(res)).slice(0, 3).map((m) => m.id), [2, 1, 3]);
    assert.deepEqual((await hq.menus()).slice(0, 3).map((m) => m.name), ['카페라떼', '아메리카노', '바닐라라떼']);
    // The first one cannot go further up; nothing changes.
    await hq.send('POST', '/api/admin/menus/2/move', { direction: -1 });
    assert.equal((await hq.menus())[0]?.id, 2);
    assert.equal((await hq.send('POST', '/api/admin/menus/2/move', { direction: 5 })).status, 400);
  } finally {
    hq.close();
  }
});

test('changing an option group changes every menu that uses it', async () => {
  const hq = await hqApp();
  try {
    const res = await hq.send('PATCH', '/api/admin/option-groups/size', {
      name: '사이즈',
      type: 'single',
      choices: [
        { id: 'R', name: '레귤러', price: 0 },
        { id: 'L', name: '라지', price: 700 },
        { name: '엑스트라 라지', price: 1500 },
      ],
    });
    const size = await read<OptionGroup>(res);
    assert.deepEqual(size.choices.map((c) => c.id), ['R', 'L', 'c3'], 'existing choices keep their ids');

    for (const menuId of [1, 6]) {
      const o = await read<OrderDto>(await hq.orderAt([{ menuId, quantity: 1, options: { size: ['L'] } }]));
      const base = (await hq.menus()).find((m) => m.id === menuId)?.price ?? 0;
      assert.equal(o.totalPrice, base + 700);
    }
    const xl = await read<OrderDto>(await hq.orderAt([{ menuId: 1, quantity: 1, options: { size: ['c3'] } }]));
    assert.equal(xl.items[0]?.options.find((x) => x.group === '사이즈')?.choice, '엑스트라 라지');
  } finally {
    hq.close();
  }
});

test('HQ adds an option group, puts it on a menu, and can delete it only when unused', async () => {
  const hq = await hqApp();
  try {
    const res = await hq.send('POST', '/api/admin/option-groups', {
      name: '우유 변경', type: 'single', choices: [{ name: '우유', price: 0 }, { name: '오트', price: 600 }],
    });
    assert.equal(res.status, 201);
    const milk = await read<OptionGroup>(res);
    assert.match(milk.id, /^g-/);

    await hq.send('PATCH', '/api/admin/menus/2', { groupIds: ['temp', 'size', milk.id] });
    const o = await read<OrderDto>(await hq.orderAt([{ menuId: 2, quantity: 1, options: { [milk.id]: ['c2'] } }]));
    assert.equal(o.totalPrice, 5000 + 600);

    const inUse = await hq.send('DELETE', `/api/admin/option-groups/${milk.id}`);
    assert.equal(inUse.status, 409);
    assert.match(await message(inUse), /카페라떼/);
    await hq.send('PATCH', '/api/admin/menus/2', { groupIds: ['temp', 'size'] });
    assert.equal((await hq.send('DELETE', `/api/admin/option-groups/${milk.id}`)).status, 204);

    const bad = await hq.send('POST', '/api/admin/option-groups', { name: '토핑', type: 'multi', max: 5, choices: [{ name: '펄', price: 500 }] });
    assert.equal(bad.status, 400);
    assert.equal((await hq.send('POST', '/api/admin/option-groups', { name: '빈', type: 'single', choices: [] })).status, 400);
  } finally {
    hq.close();
  }
});

test('HQ uploads a menu photo; the old upload is removed; only real images are accepted', async () => {
  const hq = await hqApp();
  try {
    const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64)]);
    const put = (body: Buffer, type = 'image/png'): Promise<Response> =>
      fetch(`${hq.base}/api/admin/menus/9/image`, { method: 'PUT', headers: { 'Content-Type': type, Cookie: hq.cookie }, body: new Uint8Array(body) });

    const first = await read<AdminMenu>(await put(png));
    assert.match(first.image, /^\/uploads\/menus\/menu-9-[0-9a-f]+\.png$/);
    const served = await fetch(hq.base + first.image);
    assert.equal(served.status, 200);
    assert.equal(served.headers.get('content-type'), 'image/png');
    assert.equal((await served.arrayBuffer()).byteLength, png.length);
    assert.equal((await hq.menus()).find((m) => m.id === 9)?.image, first.image);

    const second = await read<AdminMenu>(await put(png));
    assert.notEqual(second.image, first.image, 'a new name, so caches never show the old photo');
    assert.equal((await fetch(hq.base + first.image)).status, 404, 'old upload removed');

    assert.equal((await put(Buffer.from('<svg onload=alert(1)>'), 'image/png')).status, 400, 'not really a PNG');
    assert.equal((await put(png, 'image/svg+xml')).status, 400);
    assert.equal((await put(Buffer.alloc(6 * 1024 * 1024, 0xff), 'image/jpeg')).status, 413);
  } finally {
    hq.close();
  }
});

// ---- sales ----

test('sales report: totals, per shop, day, hour, menu and order type; canceled orders kept apart', async () => {
  let clock = new Date('2026-12-14T00:30:00Z'); // 09:30 in Seoul, 12월 14일
  const s = createStore({ now: () => clock });
  try {
    for (const [id, name] of [['a1', '가점'], ['b2', '나점']]) {
      s.shops.create({ id, name, pin: '1234', openTime: '00:00', closeTime: '00:00' });
    }
    const place = (shopId: string, items: Line[], type = 'TAKEOUT'): OrderDto => s.createOrder({ shopId, items, type }, undefined);
    const a = place('a1', [{ menuId: 1, quantity: 2 }]); // 아메리카노 4,500 x2 = 9,000
    for (const st of ['PREPARING', 'READY', 'COMPLETED'] as const) s.changeStatus('a1', a.id, st);
    place('a1', [{ menuId: 2, quantity: 1, options: { size: ['L'] } }], 'DINE_IN'); // 카페라떼 라지 6,000
    await s.cancelByStaff('a1', place('a1', [{ menuId: 1, quantity: 1 }]).id); // 4,500, canceled
    clock = new Date('2026-12-15T05:10:00Z'); // 14:10 in Seoul, 12월 15일
    place('b2', [{ menuId: 9, quantity: 1 }]); // 치즈케이크 6,500

    const r = s.sales.report(s.sales.query({ from: '2026-12-14', to: '2026-12-16' }));
    assert.equal(r.shopId, null);
    assert.deepEqual(r.summary, {
      orders: 3, revenue: 21500, average: 7167, items: 4, canceled: 1, canceledAmount: 4500, inProgress: 2,
    });
    assert.deepEqual(r.byShop.map((x) => [x.shopId, x.shopName, x.orders, x.revenue, x.canceled]), [
      ['a1', '가점', 2, 15000, 1],
      ['b2', '나점', 1, 6500, 0],
    ]);
    assert.deepEqual(r.byDay, [
      { date: '2026-12-14', orders: 2, revenue: 15000 },
      { date: '2026-12-15', orders: 1, revenue: 6500 },
      { date: '2026-12-16', orders: 0, revenue: 0 },
    ], 'days without orders are listed too');
    assert.equal(r.byHour.length, 24);
    assert.deepEqual(r.byHour[9], { hour: 9, orders: 2, revenue: 15000 }, 'hours are Korea time');
    assert.deepEqual(r.byHour[14], { hour: 14, orders: 1, revenue: 6500 });
    assert.deepEqual(r.byMenu.map((m) => [m.name, m.quantity, m.revenue]), [
      ['아메리카노', 2, 9000],
      ['치즈케이크', 1, 6500],
      ['카페라떼', 1, 6000],
    ], 'most revenue first, options included, canceled orders left out');
    assert.deepEqual(r.byType, { DINE_IN: { orders: 1, revenue: 6000 }, TAKEOUT: { orders: 2, revenue: 15500 } });

    // One shop, one day.
    const b = s.sales.report(s.sales.query({ from: '2026-12-15', shop: 'b2' }));
    assert.equal(b.to, '2026-12-15', 'to defaults to from');
    assert.deepEqual([b.summary.orders, b.summary.revenue], [1, 6500]);
    assert.deepEqual(b.byShop.map((x) => x.shopId), ['b2']);

    // No dates: today (Korea time).
    const today = s.sales.report(s.sales.query({}));
    assert.deepEqual([today.from, today.to, today.summary.revenue], ['2026-12-15', '2026-12-15', 6500]);

    // A renamed menu stays one line, under its new name.
    s.catalog.updateMenu(1, { name: '아메리카노 R' });
    assert.equal(s.sales.report(s.sales.query({ from: '2026-12-14' })).byMenu[0]?.name, '아메리카노 R');
  } finally {
    s.close();
  }
});

test('sales report checks its period and shop', () => {
  const s = createStore({ now: () => NOON });
  try {
    const bad = (q: Record<string, unknown>, status: number, pattern: RegExp): void =>
      assert.throws(() => s.sales.query(q), (e: { status: number; message: string }) => e.status === status && pattern.test(e.message));
    bad({ from: '2026-13-01' }, 400, /YYYY-MM-DD/);
    bad({ from: '2026-02-30' }, 400, /YYYY-MM-DD/);
    bad({ from: ['2026-12-01', '2026-12-02'] }, 400, /YYYY-MM-DD/);
    bad({ from: '2026-12-10', to: '2026-12-01' }, 400, /앞설 수 없습니다/);
    bad({ from: '2025-01-01', to: '2026-12-31' }, 400, /366일/);
    bad({ shop: 'nowhere' }, 404, /없는 매장/);
    assert.equal(s.sales.query({ from: '2025-12-15', to: '2026-12-15' }).from, '2025-12-15', '366 days is fine');
  } finally {
    s.close();
  }
});

test('sales CSV: every order of the period, Korean labels, and no Excel formulas', async () => {
  const s = createStore({ now: () => NOON });
  try {
    s.shops.create({ id: 'x1', name: '=HYPERLINK("evil")', pin: '1234', openTime: '00:00', closeTime: '00:00' });
    const o = s.createOrder({ shopId: 'x1', items: [{ menuId: 1, quantity: 2, options: { temp: ['HOT'] } }] }, undefined);
    await s.cancelByStaff('x1', o.id);
    const csv = s.sales.csv(s.sales.query({}));
    assert.ok(csv.startsWith('\uFEFF영업일,매장,주문번호,주문시각,상태,매장/포장,주문내역,수량,금액,결제\r\n'), 'BOM and header');
    const line = csv.split('\r\n')[1] ?? '';
    assert.equal(line, `2026-12-15,"'=HYPERLINK(""evil"")",1,2026-12-15 12:00,취소,포장,아메리카노(HOT · 레귤러) x2,2,9000,현장`);
  } finally {
    s.close();
  }
});

test('sales APIs: HQ sees any shop; staff only their own; both need signing in', async () => {
  await placeOrder(undefined, 'hongdae');
  const all = await read<SalesReport>(await fetch(`${base}/api/admin/sales`, { headers: { Cookie: admin } }));
  assert.equal(all.shopId, null);
  assert.ok(['gangnam', 'hongdae'].every((id) => all.byShop.some((x) => x.shopId === id)));

  const one = await read<SalesReport>(await fetch(`${base}/api/admin/sales?shop=hongdae`, { headers: { Cookie: admin } }));
  assert.deepEqual(one.byShop.map((x) => x.shopId), ['hongdae']);
  assert.ok(one.summary.revenue >= 14000);

  // Staff asking for another shop still get their own.
  const own = await read<SalesReport>(await staffFetch('/api/staff/sales?shop=hongdae'));
  assert.equal(own.shopId, 'gangnam');

  const csv = await fetch(`${base}/api/admin/sales.csv?from=2026-12-01&to=2026-12-15&shop=hongdae`, { headers: { Cookie: admin } });
  assert.equal(csv.status, 200);
  assert.match(csv.headers.get('content-type') ?? '', /text\/csv/);
  assert.match(csv.headers.get('content-disposition') ?? '', /sales-hongdae-2026-12-01_2026-12-15\.csv/);
  assert.match(await csv.text(), /홍대입구점/);

  assert.equal((await fetch(`${base}/api/admin/sales`)).status, 401);
  assert.equal((await fetch(`${base}/api/admin/sales.csv`, { headers: { Cookie: gangnam } })).status, 401, 'a shop PIN is not HQ');
  assert.equal((await fetch(`${base}/api/staff/sales`)).status, 401);
  assert.equal((await fetch(`${base}/api/admin/sales?from=bad`, { headers: { Cookie: admin } })).status, 400);
});

// ---- "내 주문" ----

test('my orders: every order of this customer at any shop, newest first, with current status', async () => {
  const alice = randomUUID();
  const bob = randomUUID();
  const a1 = (await placeOrder(alice)).id;
  const b1 = (await placeOrder(bob)).id;
  const a2 = (await placeOrder(alice, 'hongdae')).id;
  const a3 = (await placeOrder(alice)).id;

  for (const s of ['PREPARING', 'READY', 'COMPLETED'] as const) await changeStatus(a1, s);
  for (const s of ['PREPARING', 'READY'] as const) await changeStatus(a2, s, hongdae);

  const alices = await read<(OrderDto & { customerToken?: string })[]>(await mine(alice));
  assert.deepEqual(alices.map((o) => o.id), [a3, a2, a1]);
  assert.deepEqual(alices.map((o) => o.status), ['RECEIVED', 'READY', 'COMPLETED']);
  assert.deepEqual(alices.map((o) => o.shopName), ['강남역점', '홍대입구점', '강남역점']);
  assert.ok(alices.every((o) => o.customerToken === undefined));

  const bobs = await read<OrderDto[]>(await mine(bob));
  assert.deepEqual(bobs.map((o) => o.id), [b1]);
});

test('new customer has no orders', async () => {
  assert.deepEqual(await read<OrderDto[]>(await mine(randomUUID())), []);
});

test('missing or malformed customer token is rejected', async () => {
  assert.equal((await mine()).status, 400);
  for (const token of ['short', "' OR 1=1 --------------"]) {
    assert.equal((await mine(token)).status, 400);
  }
});

test('orders without a token still work', async () => {
  assert.equal((await order([{ menuId: 1, quantity: 1 }])).status, 201);
});

// ---- live streams ----

/** Opens an SSE stream and returns a reader that waits for text. */
async function openStream(url: string, headers: Record<string, string> = {}) {
  const controller = new AbortController();
  const res = await fetch(url, { signal: controller.signal, headers });
  assert.equal(res.headers.get('content-type'), 'text/event-stream; charset=utf-8');
  assert.ok(res.body);
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  const stream = {
    received: '',
    async until(text: string): Promise<void> {
      while (!stream.received.includes(text)) {
        const { value, done } = await reader.read();
        if (done) throw new Error(`stream ended before "${text}"`);
        stream.received += value;
      }
    },
    close: () => controller.abort(),
  };
  return stream;
}

test("staff stream carries only the shop's orders, without customer tokens", async () => {
  const s = await openStream(`${base}/api/staff/orders/stream`, { Cookie: gangnam });
  await s.until('event:connected');
  const token = randomUUID();
  const elsewhere = await placeOrder(token, 'hongdae');
  const { id } = await placeOrder(token);
  await changeStatus(id, 'PREPARING');
  await s.until(`"id":${id},`);
  await s.until('"status":"PREPARING"');
  s.close();

  assert.match(s.received, new RegExp(`event:order-created\\ndata:\\{"id":${id},`));
  assert.match(s.received, /event:order-updated\ndata:/);
  assert.ok(!s.received.includes(`"id":${elsewhere.id},`), "another shop's order leaked");
  assert.ok(!s.received.includes(token), 'customer token must not go out on the stream');
});

test("customer stream carries only that customer's orders", async () => {
  const alice = randomUUID();
  const s = await openStream(`${base}/api/orders/mine/stream?token=${alice}`);
  await s.until('event:connected');
  const other = await placeOrder(randomUUID());
  const own = await placeOrder(alice);
  await changeStatus(own.id, 'PREPARING');
  await s.until(`"id":${own.id},`);
  await s.until('"status":"PREPARING"');
  s.close();

  assert.ok(!s.received.includes(`"id":${other.id},`), "another customer's order leaked");
  assert.ok(!s.received.includes(alice), 'token must not be echoed');
  assert.equal((await fetch(`${base}/api/orders/mine/stream?token=bad`)).status, 400);
});

// ---- saved data ----

test('shops, orders, pickup numbers and sold-out menus survive a restart', () => {
  const dir = mkdtempSync(join(tmpdir(), 'cafe-test-'));
  const dbPath = join(dir, 'cafe.db');
  try {
    const first = createStore({ dbPath, now: () => NOON });
    first.shops.create({ id: 'gangnam', name: '강남역점', pin: '5678' });
    const o = first.createOrder({ shopId: 'gangnam', items: [{ menuId: 3, quantity: 2 }], memo: '시럽 적게' }, 'customer-token-123456');
    first.setAvailable('gangnam', 4, false);
    first.close();

    const second = createStore({ dbPath, now: () => NOON });
    assert.equal(second.shops.get('gangnam').name, '강남역점');
    assert.ok(second.shops.verifyPin('gangnam', '5678'));
    assert.ok(!second.shops.verifyPin('gangnam', '0000'));
    const [saved] = second.listMine('customer-token-123456');
    assert.equal(saved?.id, o.id);
    assert.equal(saved?.memo, '시럽 적게');
    assert.equal(saved?.items[0]?.menuName, '바닐라라떼');
    assert.equal(second.listMenus('gangnam').find((m) => m.id === 4)?.available, false);
    const next = second.createOrder({ shopId: 'gangnam', items: [{ menuId: 1, quantity: 1 }] }, undefined);
    assert.equal(next.number, o.number + 1);
    second.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a single-shop database is upgraded: its orders and sold-out menus move to shop "main"', () => {
  const dir = mkdtempSync(join(tmpdir(), 'cafe-test-'));
  const dbPath = join(dir, 'cafe.db');
  try {
    // The schema before shops existed, with one order and one sold-out menu.
    const old = new DatabaseSync(dbPath);
    old.exec(`
      CREATE TABLE orders (id INTEGER PRIMARY KEY AUTOINCREMENT, business_date TEXT NOT NULL, number INTEGER NOT NULL,
        status TEXT NOT NULL, type TEXT NOT NULL, memo TEXT NOT NULL DEFAULT '', total_price INTEGER NOT NULL,
        created_at TEXT NOT NULL, customer_token TEXT, items TEXT NOT NULL, UNIQUE (business_date, number));
      CREATE TABLE sold_out (menu_id INTEGER PRIMARY KEY);
      INSERT INTO orders (business_date, number, status, type, total_price, created_at, customer_token, items)
        VALUES ('2026-12-15', 1, 'RECEIVED', 'TAKEOUT', 4500, '2026-12-15T03:00:00.000Z', 'customer-token-old-1', '[]');
      INSERT INTO sold_out VALUES (7);
    `);
    old.close();

    const s = createStore({ dbPath, now: () => NOON });
    const [o] = s.listMine('customer-token-old-1');
    assert.equal(o?.shopId, 'main');
    assert.equal(o?.shopName, '본점');
    assert.equal(s.listMenus().length, 10, 'the menu moved into the database');
    assert.equal(s.listMenus('main').find((m) => m.id === 7)?.available, false);
    assert.ok(!s.shops.verifyPin('main', ''), 'no PIN until one is set');
    assert.equal(s.shops.ensureDefault(() => '4321'), true);
    assert.ok(s.shops.verifyPin('main', '4321'));
    assert.equal(s.shops.ensureDefault(() => '9999'), false, 'only once');
    assert.equal(s.createOrder({ shopId: 'main', items: [{ menuId: 1, quantity: 1 }] }, undefined).number, 2);
    s.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a new install gets shop "main" with the given PIN', () => {
  const s = createStore();
  assert.equal(s.shops.ensureDefault(() => '8642'), true);
  assert.equal(s.shops.get('main').name, '본점');
  assert.ok(s.shops.verifyPin('main', '8642'));
  s.close();
});

// ---- pages ----

test('the screens are served at the root from the web build, and the old addresses lead there', async () => {
  // A stand-in for web/out (the real one is built by `npm run build`).
  const dir = mkdtempSync(join(tmpdir(), 'cafe-web-'));
  mkdirSync(join(dir, 'staff'));
  mkdirSync(join(dir, 'menus'));
  mkdirSync(join(dir, '_next', 'static'), { recursive: true });
  const files: [string, string][] = [
    ['index.html', 'menu page'],
    ['checkout.html', 'checkout page'],
    ['staff.html', 'order board'],
    ['staff/menus.html', 'sold out'],
    ['404.html', 'not found page'],
    ['menus/placeholder.svg', '<svg/>'],
    ['_next/static/app.js', 'js'],
  ];
  for (const [file, text] of files) {
    writeFileSync(join(dir, file), text);
  }
  const other = await listen(createApp({ adminPin: ADMIN_PIN, store, log: () => {}, uploadsDir, webDir: dir }));
  try {
    const page = async (path: string) => {
      const res = await fetch(other.base + path);
      return { status: res.status, text: await res.text(), cache: res.headers.get('cache-control') };
    };
    assert.deepEqual(await page('/'), { status: 200, text: 'menu page', cache: 'no-cache' });
    assert.equal((await page('/?shop=gangnam')).text, 'menu page');
    assert.equal((await page('/staff')).text, 'order board');
    assert.equal((await page('/staff/')).text, 'order board');
    assert.equal((await page('/staff/menus')).text, 'sold out');
    assert.equal((await page('/menus/placeholder.svg')).status, 200);
    // Unknown pages and anything that is not a plain page name: the 404 page, never other files.
    for (const path of ['/nope', '/staff/nope', '/..%2Fpackage.json', '/%2e%2e/src/app.ts']) {
      assert.deepEqual([path, (await page(path)).status], [path, 404]);
    }
    // The API never falls through to the pages.
    assert.equal((await fetch(`${other.base}/api/nope`)).status, 404);
    assert.match((await fetch(`${other.base}/api/nope`)).headers.get('content-type') ?? '', /json/);

    const asset = await fetch(`${other.base}/_next/static/app.js`);
    assert.equal(asset.status, 200);
    assert.match(asset.headers.get('cache-control') ?? '', /immutable/);
    assert.equal((await fetch(`${other.base}/_next/static/none.js`)).status, 404);

    // Printed QR codes, bookmarks and payments in flight from the old pages keep working.
    const moved: [string, string][] = [
      ['/index.html?shop=gangnam', '/?shop=gangnam'],
      ['/shops.html', '/shops'],
      ['/orders.html', '/orders'],
      ['/checkout.html?result=success&paymentKey=k1&orderId=7&amount=4500', '/checkout?result=success&paymentKey=k1&orderId=7&amount=4500'],
      ['/staff.html', '/staff'],
      ['/admin.html', '/admin'],
      ['/console', '/'],
      ['/console/staff/menus', '/staff/menus'],
      ['/console/admin', '/admin'],
    ];
    for (const [old, now] of moved) {
      const res = await fetch(other.base + old, { redirect: 'manual' });
      assert.deepEqual([old, res.status, res.headers.get('location')], [old, 301, now]);
    }
  } finally {
    other.server.close();
    rmSync(dir, { recursive: true, force: true });
  }

  // Not built yet: says how to build it.
  const empty = mkdtempSync(join(tmpdir(), 'cafe-web-'));
  const bare = await listen(createApp({ adminPin: ADMIN_PIN, store, log: () => {}, uploadsDir, webDir: empty }));
  try {
    const res = await fetch(`${bare.base}/staff`);
    assert.equal(res.status, 503);
    assert.match(await res.text(), /npm run build/);
  } finally {
    bare.server.close();
    rmSync(empty, { recursive: true, force: true });
  }
});
