// Customer page: menu, product options, cart and checkout.
import { OptionError, resolveOptions } from '../options.ts';
import type { CheckoutDto, Menu, MenuCategory, OptionGroup, OptionPicks, OrderDto, OrderType, PaymentConfig, ShopDto } from '../types.ts';
import { lineKey, loadCart, saveCart } from './cart.ts';
import type { CartLine } from './cart.ts';
import { byId, errorMessage, esc, messageOf, optionText, photo, readJson, toast, won } from './common.ts';
import { customerToken, fetchMyOrders, forgetShop, savedShopId, saveShopId } from './customer.ts';

const MAX_QUANTITY = 20;

/** The pickup shop: ?shop=… in the link (e.g. a QR code on the table), else the last one chosen. */
const shopId = new URLSearchParams(location.search).get('shop') ?? savedShopId();
let shop: ShopDto | undefined;

let menus: Menu[] = [];
let cart: CartLine[] = loadCart();
/** True while an order request is on its way, so a double tap orders only once. */
let ordering = false;
/** Pay in the app before ordering (online payment on), or at the counter. */
let payOnline = false;

const detail = byId<HTMLDialogElement>('detail');
const detailForm = byId<HTMLFormElement>('detailForm');
const addBtn = byId<HTMLButtonElement>('addBtn');
const cartSheet = byId<HTMLDialogElement>('cart');
const orderBtn = byId<HTMLButtonElement>('orderBtn');
const memo = byId<HTMLInputElement>('memo');

const menuById = (id: number): Menu | undefined => menus.find((m) => m.id === id);

/** Price of one with these options, or null if the options no longer fit the menu. */
function unitPrice(menu: Menu, picks: OptionPicks): number | null {
  try {
    return resolveOptions(menu, picks).unitPrice;
  } catch (e) {
    if (e instanceof OptionError) return null;
    throw e;
  }
}

// ---------------------------------------------------------------- shop

async function loadShop(id: string): Promise<void> {
  const res = await fetch(`/api/shops/${encodeURIComponent(id)}`);
  if (res.status === 404) {
    // Closed down or a wrong link: choose again.
    forgetShop();
    location.replace('/shops.html');
    return;
  }
  if (!res.ok) throw new Error(await errorMessage(res, '매장 정보를 불러오지 못했습니다.'));
  shop = await readJson<ShopDto>(res);
  saveShopId(shop.id);
  // Keep the shop in the address, so the page can be bookmarked or shared as is.
  if (new URLSearchParams(location.search).get('shop') !== shop.id) {
    history.replaceState(null, '', `/?shop=${encodeURIComponent(shop.id)}`);
  }
  byId('shopName').textContent = shop.name;
  byId('shopSub').textContent = [shop.address, `${shop.openTime}~${shop.closeTime}`].filter(Boolean).join(' · ');
  byId('payShop').textContent = shop.name;
  const closed = byId('closed');
  closed.hidden = shop.ordering;
  closed.textContent = shop.ordering ? '' : `⏸ ${shop.notice} 메뉴는 둘러볼 수 있어요.`;
  renderCart();
}

// ---------------------------------------------------------------- menu

async function loadMenus(): Promise<void> {
  // Menu API v2 returns the menus already grouped by category; ?shop= marks its sold-out ones.
  const res = await fetch(`/api/menus?shop=${encodeURIComponent(shopId ?? '')}`, { headers: { 'API-Version': '2' } });
  if (!res.ok) throw new Error(await errorMessage(res, '메뉴를 불러오지 못했습니다.'));
  const groups = await readJson<MenuCategory[]>(res);
  menus = groups.flatMap((g) => g.menus);
  // Drop cart lines whose menu is gone from the menu entirely.
  cart = cart.filter((l) => menuById(l.menuId));
  renderMenus(groups);
  renderCart();
}

function menuCard(m: Menu): string {
  return `
    <button class="menu" data-id="${m.id}" ${m.available ? '' : 'disabled'}
            aria-label="${esc(m.name)} ${won(m.price)}${m.available ? '' : ' 품절'}">
      <img class="photo" src="${esc(photo(m.image))}" alt="" loading="lazy" width="300" height="300">
      ${m.available ? '' : '<span class="soldout">품절</span>'}
      ${m.badge ? `<span class="tag ${m.badge}">${m.badge}</span>` : ''}
      <div class="info">
        <div class="name">${esc(m.name)}</div>
        <div class="price">${won(m.price)}</div>
      </div>
    </button>`;
}

function renderMenus(groups: MenuCategory[]): void {
  byId('tabs').innerHTML = groups
    .map((g, i) => `<button data-target="cat-${i}" aria-current="${i === 0}">${esc(g.category)}</button>`)
    .join('');
  byId('menus').innerHTML = groups
    .map(
      (g, i) => `
      <section class="category" id="cat-${i}">
        <h2>${esc(g.category)}</h2>
        <div class="menus">${g.menus.map(menuCard).join('')}</div>
      </section>`,
    )
    .join('');

  document.querySelectorAll<HTMLButtonElement>('.menu').forEach((b) =>
    b.addEventListener('click', () => {
      const menu = menuById(Number(b.dataset.id));
      if (menu) openDetail(menu);
    }),
  );
  document.querySelectorAll<HTMLButtonElement>('.tabs button').forEach((b) =>
    b.addEventListener('click', () => {
      document.getElementById(b.dataset.target ?? '')?.scrollIntoView({ behavior: 'smooth' });
    }),
  );
  watchTabs();
}

let tabObserver: IntersectionObserver | undefined;

/** Highlights the tab of the category being looked at. */
function watchTabs(): void {
  tabObserver?.disconnect();
  tabObserver = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        document.querySelectorAll<HTMLButtonElement>('.tabs button').forEach((b) => {
          const on = b.dataset.target === e.target.id;
          b.setAttribute('aria-current', String(on));
          if (on) b.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        });
      }
    },
    { rootMargin: '-120px 0px -60% 0px' },
  );
  document.querySelectorAll('section.category').forEach((s) => tabObserver?.observe(s));
}

// ---------------------------------------------------------------- product detail

let current: Menu | undefined;
let detailQty = 1;

function groupHtml(g: OptionGroup): string {
  const type = g.type === 'single' ? 'radio' : 'checkbox';
  const hint = g.type === 'multi' && g.max ? `<small>최대 ${g.max}개</small>` : '';
  return `
    <fieldset class="group">
      <legend>${esc(g.name)}${hint}</legend>
      <div class="seg">
        ${g.choices
          .map(
            (c, i) => `
          <label>
            <input type="${type}" name="${esc(g.id)}" value="${esc(c.id)}" ${type === 'radio' && i === 0 ? 'checked' : ''}>
            <span>${esc(c.name)}${c.price ? `<small>+${won(c.price)}</small>` : ''}</span>
          </label>`,
          )
          .join('')}
      </div>
    </fieldset>`;
}

function openDetail(menu: Menu): void {
  current = menu;
  detailQty = 1;
  byId('detailBody').innerHTML = `
    <img class="detail-photo" src="${esc(photo(menu.image))}" alt="${esc(menu.name)}">
    <button type="button" class="close detail-close" aria-label="닫기">✕</button>
    <div class="detail-title">
      <h2 id="detailName">${esc(menu.name)}</h2>
      ${menu.badge ? `<span class="tag ${menu.badge}">${menu.badge}</span>` : ''}
    </div>
    <p class="detail-desc muted">${esc(menu.description)}</p>
    <div class="detail-base price">${won(menu.price)}</div>
    ${menu.options.map(groupHtml).join('')}
    <div class="qty-row">
      <b>수량</b>
      <span class="stepper">
        <button type="button" data-d="-1" aria-label="수량 줄이기">−</button>
        <output id="detailQty">1</output>
        <button type="button" data-d="1" aria-label="수량 늘리기">+</button>
      </span>
    </div>`;

  byId('detailBody').querySelector('.detail-close')?.addEventListener('click', () => detail.close());
  byId('detailBody')
    .querySelectorAll<HTMLButtonElement>('.stepper button')
    .forEach((b) =>
      b.addEventListener('click', () => {
        detailQty = Math.min(MAX_QUANTITY, Math.max(1, detailQty + Number(b.dataset.d)));
        byId('detailQty').textContent = String(detailQty);
        updateDetailPrice();
      }),
    );
  updateDetailPrice();
  detail.showModal();
  byId('detailBody').scrollTop = 0;
}

/** The options picked in the detail sheet, as the API wants them. */
function detailPicks(menu: Menu): OptionPicks {
  const data = new FormData(detailForm);
  const picks: OptionPicks = {};
  for (const g of menu.options) picks[g.id] = data.getAll(g.id).map(String);
  return picks;
}

function updateDetailPrice(): void {
  if (!current) return;
  // Multi-choice groups: once the maximum is picked, grey out the rest.
  for (const g of current.options) {
    if (g.type !== 'multi' || !g.max) continue;
    const boxes = [...detailForm.querySelectorAll<HTMLInputElement>(`input[name="${CSS.escape(g.id)}"]`)];
    const full = boxes.filter((b) => b.checked).length >= g.max;
    boxes.forEach((b) => (b.disabled = full && !b.checked));
  }
  const price = unitPrice(current, detailPicks(current));
  addBtn.textContent = price === null ? '담기' : `${won(price * detailQty)} 담기`;
}

detailForm.addEventListener('change', updateDetailPrice);

detailForm.addEventListener('submit', () => {
  // method="dialog": the dialog closes by itself after this.
  if (!current) return;
  const picks = detailPicks(current);
  const key = lineKey(current.id, picks);
  const line = cart.find((l) => l.key === key);
  if (line) {
    const wanted = line.quantity + detailQty;
    line.quantity = Math.min(MAX_QUANTITY, wanted);
    if (wanted > MAX_QUANTITY) toast(`같은 메뉴는 ${MAX_QUANTITY}개까지 담을 수 있어요.`);
    else toast(`${current.name}을(를) 장바구니에 더 담았어요.`);
  } else {
    cart.push({ key, menuId: current.id, picks, quantity: detailQty });
    toast(`${current.name}을(를) 장바구니에 담았어요.`);
  }
  saveCart(cart);
  renderCart();
});

// ---------------------------------------------------------------- cart

interface PricedLine {
  line: CartLine;
  menu: Menu;
  /** Price of one, or null if this line can no longer be ordered (sold out, options changed). */
  price: number | null;
}

function pricedCart(): PricedLine[] {
  return cart.flatMap((line) => {
    const menu = menuById(line.menuId);
    if (!menu) return [];
    return [{ line, menu, price: menu.available ? unitPrice(menu, line.picks) : null }];
  });
}

function renderCart(): void {
  const lines = pricedCart();
  const count = lines.reduce((n, l) => n + l.line.quantity, 0);
  const total = lines.reduce((sum, l) => sum + (l.price ?? 0) * l.line.quantity, 0);
  const soldOutLine = lines.some((l) => l.price === null);
  const closed = shop !== undefined && !shop.ordering;
  const blocked = soldOutLine || closed;

  byId('cartbar').hidden = lines.length === 0;
  byId('cartCount').textContent = String(count);
  byId('cartTotal').textContent = won(total);
  byId('sum').textContent = won(total);
  byId('checkout').hidden = lines.length === 0;

  const el = byId('cartLines');
  if (lines.length === 0) {
    el.innerHTML = '<div class="empty-cart muted">장바구니가 비어 있어요.<br>메뉴를 골라 담아 주세요.</div>';
  } else {
    el.innerHTML = lines
      .map(({ line, menu, price }) => {
        let opts = '';
        try {
          opts = optionText(resolveOptions(menu, line.picks).options);
        } catch {
          opts = '옵션을 다시 골라 주세요';
        }
        return `
        <div class="line ${price === null ? 'unavailable' : ''}">
          <img src="${esc(photo(menu.image))}" alt="">
          <div class="body">
            <div class="name">${esc(menu.name)}</div>
            <div class="opts">${esc(opts)}</div>
            <div class="row">
              <span class="stepper">
                <button data-key="${esc(line.key)}" data-d="-1" aria-label="${esc(menu.name)} 수량 줄이기">−</button>
                <output>${line.quantity}</output>
                <button data-key="${esc(line.key)}" data-d="1" aria-label="${esc(menu.name)} 수량 늘리기">+</button>
              </span>
              <b class="price">${price === null ? '-' : won(price * line.quantity)}</b>
            </div>
            <button class="remove" data-key="${esc(line.key)}">삭제</button>
          </div>
        </div>`;
      })
      .join('');
    el.querySelectorAll<HTMLButtonElement>('.stepper button').forEach((b) =>
      b.addEventListener('click', () => changeQty(b.dataset.key ?? '', Number(b.dataset.d))),
    );
    el.querySelectorAll<HTMLButtonElement>('.remove').forEach((b) =>
      b.addEventListener('click', () => changeQty(b.dataset.key ?? '', -Infinity)),
    );
  }

  orderBtn.disabled = lines.length === 0 || blocked || ordering;
  orderBtn.textContent = closed
    ? '지금은 주문할 수 없어요'
    : soldOutLine
    ? '품절·변경된 메뉴를 빼 주세요'
    : lines.length === 0
      ? payOnline ? '결제하기' : '주문하기'
      : `${won(total)} ${payOnline ? '결제하기' : '주문하기'}`;
}

function changeQty(key: string, delta: number): void {
  const line = cart.find((l) => l.key === key);
  if (!line) return;
  const q = line.quantity + delta;
  if (q <= 0) cart = cart.filter((l) => l !== line);
  else line.quantity = Math.min(q, MAX_QUANTITY);
  saveCart(cart);
  renderCart();
}

byId('cartOpen').addEventListener('click', () => cartSheet.showModal());
byId('cartClose').addEventListener('click', () => cartSheet.close());
memo.addEventListener('input', () => (byId('memoCount').textContent = String([...memo.value].length)));

// Tapping the dark backdrop closes a sheet.
for (const d of [detail, cartSheet]) {
  d.addEventListener('click', (e) => {
    if (e.target === d) d.close();
  });
}

// ---------------------------------------------------------------- order

async function placeOrder(): Promise<void> {
  if (ordering) return;
  ordering = true;
  orderBtn.disabled = true;
  orderBtn.textContent = payOnline ? '결제 준비 중…' : '주문하는 중…';
  try {
    const type = (document.querySelector<HTMLInputElement>('input[name="orderType"]:checked')?.value ??
      'TAKEOUT') as OrderType;
    // Online payment: the server prices the cart (a checkout), then the payment page takes
    // over. The cart stays until the payment is confirmed, so going back loses nothing.
    const res = await fetch(payOnline ? '/api/checkouts' : '/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Customer-Token': customerToken() },
      body: JSON.stringify({
        shopId: shop?.id,
        items: cart.map((l) => ({ menuId: l.menuId, quantity: l.quantity, options: l.picks })),
        type,
        memo: memo.value,
      }),
    });
    if (!res.ok) throw new Error(await errorMessage(res, '주문에 실패했습니다.'));
    if (payOnline) {
      const checkout = await readJson<CheckoutDto>(res);
      location.href = `/checkout.html?id=${encodeURIComponent(checkout.id)}`;
      return;
    }
    const order = await readJson<OrderDto>(res);
    cart = [];
    saveCart(cart);
    // Go to "내 주문", where this order is shown with its pickup number and live status.
    location.href = `/orders.html?new=${order.id}`;
  } catch (e) {
    toast(messageOf(e));
    ordering = false;
    // A menu may have just sold out, or the shop paused: reload so the screen shows why.
    if (shopId) await loadShop(shopId).catch(() => {});
    await loadMenus().catch(() => renderCart());
  }
}

orderBtn.addEventListener('click', () => void placeOrder());

// Back from the payment page, the browser may show this page as it was left ("결제 준비 중…").
window.addEventListener('pageshow', (e) => {
  if (!e.persisted) return;
  ordering = false;
  cart = loadCart(); // emptied if the payment went through
  renderCart();
});

// ---------------------------------------------------------------- start

/** How many of my orders are still in progress, on the "내 주문" button. */
async function showActiveCount(): Promise<void> {
  try {
    const active = (await fetchMyOrders()).filter((o) => ['RECEIVED', 'PREPARING', 'READY'].includes(o.status)).length;
    byId('activeCount').innerHTML = active ? `<span class="badge-count">${active}</span>` : '';
  } catch {
    // Not critical: the button still works without the count.
  }
}

// Coming back to the tab: sold-out states may have changed.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && shopId) {
    void loadShop(shopId).catch(() => {});
    void loadMenus().catch(() => {});
    void showActiveCount();
  }
});

if (!shopId) {
  location.replace('/shops.html');
} else {
  // Payment mode first, so the order button says "결제하기" or "주문하기" from the start.
  fetch('/api/payments/config')
    .then((res) => readJson<PaymentConfig>(res))
    .then((c) => (payOnline = c.online))
    .catch(() => {})
    .then(() => loadShop(shopId))
    .then(loadMenus)
    .catch((e: unknown) => {
      byId('menus').innerHTML = '';
      toast(messageOf(e));
    });
  void showActiveCount();
}
