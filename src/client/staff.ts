// Staff page: PIN login, live board of orders to make, sold-out switches and the shop's sales.
import type { Menu, OrderDto, OrderStatus, SalesReport, ShopDto } from '../types.ts';
import {
  byId,
  errorMessage,
  esc,
  onOrderEvent,
  photo,
  optionText,
  ORDER_TYPE_LABEL,
  pickupNo,
  readJson,
  time,
  toast,
  won,
} from './common.ts';
import { addDays, periodText, renderSales, todayKst } from './sales-view.ts';

/** Statuses that have a column on the board. */
type BoardStatus = 'RECEIVED' | 'PREPARING' | 'READY';

const COLUMNS: readonly BoardStatus[] = ['RECEIVED', 'PREPARING', 'READY'];
const NEXT: Record<BoardStatus, OrderStatus> = { RECEIVED: 'PREPARING', PREPARING: 'READY', READY: 'COMPLETED' };
const NEXT_LABEL: Record<BoardStatus, string> = { RECEIVED: '제조 시작', PREPARING: '제조 완료', READY: '픽업 완료' };
const isBoard = (s: OrderStatus): s is BoardStatus => (COLUMNS as readonly string[]).includes(s);
const TITLE = document.title;

/** The shop this device last signed in to, preselected on the login form. */
const SHOP_KEY = 'staffShopId';

let shop: ShopDto | undefined;
const orders = new Map<number, OrderDto>();
const fresh = new Set<number>(); // ids that just arrived, to highlight once
let stream: EventSource | undefined;

// ---------------------------------------------------------------- staff API

class SignedOut extends Error {}

/** Calls a staff API. A 401 (session ended) shows the login form again. */
async function staffFetch(url: string, init?: RequestInit): Promise<Response> {
  const res = await fetch(url, init);
  if (res.status === 401) {
    showLogin();
    throw new SignedOut();
  }
  return res;
}

function showLogin(): void {
  stream?.close();
  stream = undefined;
  shop = undefined;
  byId('shopLabel').textContent = '';
  byId('pausedBanner').hidden = true;
  void fillShopSelect();
  byId('login').hidden = false;
  byId('board').hidden = true;
  byId('menuAdmin').hidden = true;
  byId('salesView').hidden = true;
  byId('headerRight').hidden = true;
  byId<HTMLInputElement>('pin').focus();
}

async function fillShopSelect(): Promise<void> {
  const select = byId<HTMLSelectElement>('shopSelect');
  try {
    const shops = await readJson<ShopDto[]>(await fetch('/api/shops'));
    const last = localStorage.getItem(SHOP_KEY);
    select.innerHTML = shops
      .map((s) => `<option value="${esc(s.id)}" ${s.id === last ? 'selected' : ''}>${esc(s.name)}</option>`)
      .join('');
  } catch {
    byId('loginErr').textContent = '매장 목록을 불러오지 못했습니다. 새로고침해 주세요.';
  }
}

/** Header: shop name and the pause switch. */
function renderShop(): void {
  if (!shop) return;
  byId('shopLabel').textContent = '· ' + shop.name;
  document.title = `${shop.name} - ${TITLE}`;
  const btn = byId<HTMLButtonElement>('pauseBtn');
  btn.textContent = shop.paused ? '⏸ 주문 중지됨 (누르면 재개)' : '● 주문 받는 중';
  btn.classList.toggle('paused', shop.paused);
  byId('pausedBanner').hidden = !shop.paused;
}

byId('pauseBtn').addEventListener('click', () => {
  if (!shop) return;
  const paused = !shop.paused;
  if (paused && !confirm('손님 주문 받기를 잠시 멈출까요? 이미 들어온 주문은 그대로 처리할 수 있어요.')) return;
  void staffFetch('/api/staff/shop', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ paused }),
  })
    .then(async (res) => {
      if (!res.ok) throw new Error(await errorMessage(res, '바꾸지 못했습니다.'));
      shop = await readJson<ShopDto>(res);
      renderShop();
      toast(shop.paused ? '주문 받기를 멈췄어요.' : '다시 주문을 받아요.');
    })
    .catch((e: unknown) => {
      if (!(e instanceof SignedOut)) toast(e instanceof Error ? e.message : '바꾸지 못했습니다.');
    });
});

function showApp(signedIn: ShopDto): void {
  shop = signedIn;
  localStorage.setItem(SHOP_KEY, signedIn.id);
  renderShop();
  byId('login').hidden = true;
  byId('headerRight').hidden = false;
  showTab('orders');
  connect();
}

byId<HTMLFormElement>('login').addEventListener('submit', (e) => {
  e.preventDefault();
  void (async () => {
    const pin = byId<HTMLInputElement>('pin');
    const res = await fetch('/api/staff/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ shopId: byId<HTMLSelectElement>('shopSelect').value, pin: pin.value }),
    });
    pin.value = '';
    if (!res.ok) {
      byId('loginErr').textContent = await errorMessage(res, '로그인하지 못했습니다.');
      pin.focus();
      return;
    }
    byId('loginErr').textContent = '';
    showApp(await readJson<ShopDto>(res));
  })();
});

byId('logoutBtn').addEventListener('click', () => {
  void fetch('/api/staff/logout', { method: 'POST' }).then(showLogin);
});

// ---------------------------------------------------------------- tabs

function showTab(tab: 'orders' | 'menus' | 'sales'): void {
  byId('board').hidden = tab !== 'orders';
  byId('menuAdmin').hidden = tab !== 'menus';
  byId('salesView').hidden = tab !== 'sales';
  byId('tabOrders').setAttribute('aria-pressed', String(tab === 'orders'));
  byId('tabMenus').setAttribute('aria-pressed', String(tab === 'menus'));
  byId('tabSales').setAttribute('aria-pressed', String(tab === 'sales'));
  if (tab === 'menus') void loadMenus();
  if (tab === 'sales') void loadSales(salesDate.value || todayKst());
}
byId('tabOrders').addEventListener('click', () => showTab('orders'));
byId('tabMenus').addEventListener('click', () => showTab('menus'));
byId('tabSales').addEventListener('click', () => showTab('sales'));

// ---------------------------------------------------------------- sales (one business day)

const salesDate = byId<HTMLInputElement>('salesDate');
/** Only the latest request may draw. */
let salesSeq = 0;

async function loadSales(date: string): Promise<void> {
  const mine = ++salesSeq;
  salesDate.value = date;
  salesDate.max = todayKst();
  byId<HTMLButtonElement>('salesNext').disabled = date >= todayKst();
  try {
    const r = await readJson<SalesReport>(await staffFetch(`/api/staff/sales?from=${date}&to=${date}`));
    if (mine !== salesSeq) return;
    byId('salesPeriod').textContent = `${periodText(r.from, r.to)} · ${shop?.name ?? ''}`;
    byId('salesBody').innerHTML = renderSales(r, { perShop: false });
  } catch (e) {
    if (mine === salesSeq && !(e instanceof SignedOut)) toast(e instanceof Error ? e.message : '매출을 불러오지 못했습니다.');
  }
}
salesDate.addEventListener('change', () => salesDate.value && void loadSales(salesDate.value));
byId('salesPrev').addEventListener('click', () => void loadSales(addDays(salesDate.value || todayKst(), -1)));
byId('salesNext').addEventListener('click', () => void loadSales(addDays(salesDate.value || todayKst(), 1)));
byId('salesToday').addEventListener('click', () => void loadSales(todayKst()));

/** Today's sales on screen change with every order: reload them, at most once a second. */
let salesTimer: ReturnType<typeof setTimeout> | undefined;
function salesChanged(): void {
  if (byId('salesView').hidden || salesDate.value !== todayKst() || salesTimer) return;
  salesTimer = setTimeout(() => {
    salesTimer = undefined;
    void loadSales(todayKst());
  }, 1000);
}

// ---------------------------------------------------------------- sound

// Browsers only allow sound after the user has clicked something on the page.
let audio: AudioContext | null = null;
const soundBtn = byId<HTMLButtonElement>('soundBtn');
soundBtn.addEventListener('click', () => {
  audio = new AudioContext();
  soundBtn.textContent = '🔔 알림음 켜짐';
  soundBtn.disabled = true;
  beep();
});

function beep(): void {
  const ctx = audio;
  if (!ctx) return;
  for (const delay of [0, 0.25]) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.value = 880;
    o.connect(g);
    g.connect(ctx.destination);
    g.gain.setValueAtTime(0.2, ctx.currentTime + delay);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + delay + 0.2);
    o.start(ctx.currentTime + delay);
    o.stop(ctx.currentTime + delay + 0.2);
  }
}

// ---------------------------------------------------------------- order board

function card(o: OrderDto, column: BoardStatus): string {
  const cancelable = column === 'RECEIVED' || column === 'PREPARING';
  return `
    <div class="order ${fresh.has(o.id) ? 'new' : ''}">
      <div class="top">
        <span class="num">${pickupNo(o.number)}</span>
        <span class="right">
          <span class="tag type ${o.type}">${ORDER_TYPE_LABEL[o.type]}</span><br>
          <span class="muted">${time(o.createdAt)}</span>
        </span>
      </div>
      <ul>${o.items
        .map(
          (i) => `<li>${esc(i.menuName)} × <b>${i.quantity}</b>
            ${i.options.length ? `<span class="opts">${esc(optionText(i.options))}</span>` : ''}</li>`,
        )
        .join('')}</ul>
      ${o.memo ? `<div class="memo">💬 ${esc(o.memo)}</div>` : ''}
      <div class="bottom">
        <span class="price muted">${won(o.totalPrice)}
          ${o.payment ? `<span class="paid">결제완료 · ${esc(o.payment.method || '온라인')}</span>` : '<span class="unpaid">카운터 결제</span>'}</span>
        <span class="btns">
          ${cancelable ? `<button class="cancel" data-cancel="${o.id}">취소</button>` : ''}
          <button class="next" data-id="${o.id}">${NEXT_LABEL[column]}</button>
        </span>
      </div>
    </div>`;
}

function render(): void {
  for (const column of COLUMNS) {
    const list = [...orders.values()].filter((o) => o.status === column).sort((a, b) => a.id - b.id);
    byId(`c-${column}`).textContent = String(list.length);
    byId(column).innerHTML =
      list.length === 0 ? '<p class="empty">주문 없음</p>' : list.map((o) => card(o, column)).join('');
  }
  fresh.clear();
  document.querySelectorAll<HTMLButtonElement>('.next').forEach((b) =>
    b.addEventListener('click', () => void advance(Number(b.dataset.id), b)),
  );
  document.querySelectorAll<HTMLButtonElement>('[data-cancel]').forEach((b) =>
    b.addEventListener('click', () => void cancel(Number(b.dataset.cancel), b)),
  );
}

function upsert(order: OrderDto): void {
  if (isBoard(order.status)) orders.set(order.id, order);
  else orders.delete(order.id);
}

/** Runs a staff action on an order; on failure says why and reloads the board. */
async function act(btn: HTMLButtonElement, url: string, init: RequestInit, failure: string): Promise<void> {
  btn.disabled = true;
  try {
    const res = await staffFetch(url, init);
    if (!res.ok) {
      toast(await errorMessage(res, failure));
      await loadActive();
    }
    // On success the change comes back through the live stream and re-renders the board.
  } catch (e) {
    if (!(e instanceof SignedOut)) toast(failure);
    btn.disabled = false;
  }
}

function advance(id: number, btn: HTMLButtonElement): Promise<void> {
  const order = orders.get(id);
  if (!order || !isBoard(order.status)) return Promise.resolve();
  return act(
    btn,
    `/api/staff/orders/${id}/status`,
    { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: NEXT[order.status] }) },
    '상태를 바꾸지 못했습니다.',
  );
}

function cancel(id: number, btn: HTMLButtonElement): Promise<void> {
  const order = orders.get(id);
  const refund = order?.payment && !order.payment.refunded ? ' 앱에서 결제한 금액은 손님에게 자동으로 환불됩니다.' : '';
  if (!order || !confirm(`주문번호 ${pickupNo(order.number)}을(를) 취소할까요? 손님 화면에도 취소로 표시됩니다.${refund}`)) {
    return Promise.resolve();
  }
  return act(btn, `/api/staff/orders/${id}/cancel`, { method: 'POST' }, '취소하지 못했습니다.');
}

async function loadActive(): Promise<void> {
  const list = await readJson<OrderDto[]>(await staffFetch('/api/staff/orders'));
  orders.clear();
  list.forEach(upsert);
  render();
}

function connect(): void {
  stream?.close();
  const conn = byId('conn');
  const es = new EventSource('/api/staff/orders/stream');
  stream = es;

  // Fired on every (re)connect: reload the board so nothing missed while offline is lost.
  es.addEventListener('connected', () => {
    conn.textContent = '실시간 연결됨';
    conn.classList.add('on');
    void loadActive().catch(() => {});
  });
  es.onerror = () => {
    conn.textContent = '재연결 중…';
    conn.classList.remove('on');
    // The session may have ended (401 closes the stream for good): check and show login.
    if (es.readyState === EventSource.CLOSED) void staffFetch('/api/staff/session').catch(() => {});
  };

  onOrderEvent(es, 'order-created', (order) => {
    salesChanged();
    fresh.add(order.id);
    upsert(order);
    render();
    beep();
    toast(`새 주문 ${pickupNo(order.number)}`);
    document.title = '(새 주문) ' + TITLE;
    setTimeout(() => (document.title = TITLE), 4000);
  });
  onOrderEvent(es, 'order-updated', (order) => {
    salesChanged();
    if (order.status === 'CANCELED' && orders.has(order.id)) toast(`주문 ${pickupNo(order.number)} 취소됨`);
    upsert(order);
    render();
  });
}

// ---------------------------------------------------------------- sold-out switches

async function loadMenus(): Promise<void> {
  if (!shop) return;
  const menus = await readJson<Menu[]>(await fetch(`/api/menus?shop=${encodeURIComponent(shop.id)}`));
  const byCategory = new Map<string, Menu[]>();
  for (const m of menus) byCategory.set(m.category, [...(byCategory.get(m.category) ?? []), m]);

  const el = byId('menuAdmin');
  el.innerHTML =
    `<p class="muted">${esc(shop.name)} 매장에만 적용됩니다. 품절로 바꾸면 손님 화면에 "품절"로 보이고 주문할 수 없습니다.</p>` +
    [...byCategory]
      .map(
        ([category, list]) => `
      <h2>${esc(category)}</h2>
      ${list
        .map(
          (m) => `
        <div class="mrow ${m.available ? '' : 'off'}">
          <img src="${esc(photo(m.image))}" alt="">
          <span class="n">${esc(m.name)}</span>
          <button class="switch ${m.available ? 'on' : 'off'}" data-id="${m.id}" data-available="${m.available}">
            ${m.available ? '판매중' : '품절'}
          </button>
        </div>`,
        )
        .join('')}`,
      )
      .join('');

  el.querySelectorAll<HTMLButtonElement>('.switch').forEach((b) =>
    b.addEventListener('click', () => void toggle(b)),
  );
}

async function toggle(b: HTMLButtonElement): Promise<void> {
  b.disabled = true;
  try {
    const res = await staffFetch(`/api/staff/menus/${b.dataset.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ available: b.dataset.available !== 'true' }),
    });
    if (!res.ok) toast(await errorMessage(res, '바꾸지 못했습니다.'));
    else {
      const m = await readJson<Menu>(res);
      toast(`${m.name}: ${m.available ? '판매중' : '품절'}`);
    }
    await loadMenus();
  } catch (e) {
    if (!(e instanceof SignedOut)) toast('바꾸지 못했습니다.');
    b.disabled = false;
  }
}

// ---------------------------------------------------------------- start

void staffFetch('/api/staff/session')
  .then((res) => readJson<ShopDto>(res))
  .then(showApp)
  .catch(() => {});
