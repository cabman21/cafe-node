// HQ page: sales, shops (add, details, hours, PIN), menu and prices, option groups.
import type { ShopDto } from '../types.ts';
import { adminFetch, adminSend, byId, report, SignedOut, whenSignedOut } from './admin-common.ts';
import { loadMenus, loadOptions } from './admin-menus.ts';
import { customerLink, showQr } from './admin-qr.ts';
import { loadSales } from './admin-sales.ts';
import { errorMessage, esc, readJson, toast } from './common.ts';

type Tab = 'sales' | 'shops' | 'menus' | 'options';
const TABS: readonly Tab[] = ['sales', 'shops', 'menus', 'options'];

// ---------------------------------------------------------------- login and tabs

function showLogin(): void {
  byId('login').hidden = false;
  byId('nav').hidden = true;
  for (const t of TABS) byId(`tab-${t}`).hidden = true;
  byId<HTMLInputElement>('pin').focus();
}
whenSignedOut(showLogin);

function showTab(tab: Tab): void {
  byId('login').hidden = true;
  byId('nav').hidden = false;
  for (const t of TABS) byId(`tab-${t}`).hidden = t !== tab;
  document.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((b) => {
    b.setAttribute('aria-pressed', String(b.dataset.tab === tab));
  });
  history.replaceState(null, '', `#${tab}`);
  if (tab === 'sales') void loadSales();
  if (tab === 'shops') void loadShops();
  if (tab === 'menus') void loadMenus();
  if (tab === 'options') void loadOptions();
}

document.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((b) =>
  b.addEventListener('click', () => showTab(b.dataset.tab as Tab)),
);

/** The tab in the address (#menus), so a refresh stays on it. */
const startTab = (): Tab => {
  const hash = location.hash.slice(1);
  return (TABS as readonly string[]).includes(hash) ? (hash as Tab) : 'sales';
};

byId<HTMLFormElement>('login').addEventListener('submit', (e) => {
  e.preventDefault();
  void (async () => {
    const pin = byId<HTMLInputElement>('pin');
    const res = await fetch('/api/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin: pin.value }),
    });
    pin.value = '';
    if (!res.ok) {
      byId('loginErr').textContent = await errorMessage(res, '로그인하지 못했습니다.');
      return;
    }
    byId('loginErr').textContent = '';
    showTab(startTab());
  })();
});

byId('logoutBtn').addEventListener('click', () => {
  void fetch('/api/admin/logout', { method: 'POST' }).then(showLogin);
});

// ---------------------------------------------------------------- shops

/** Form fields as an object. Empty optional fields are left out, so they stay as they are. */
function formData(form: HTMLFormElement, keepEmpty: readonly string[]): Record<string, unknown> {
  const data: Record<string, unknown> = {};
  for (const [k, v] of new FormData(form)) {
    const value = String(v);
    if (value !== '' || keepEmpty.includes(k)) data[k] = value;
  }
  return data;
}

function shopCard(s: ShopDto): string {
  const state = !s.active ? '운영 안 함' : s.ordering ? '주문 받는 중' : s.paused ? '매장에서 일시중지' : '영업시간 아님';
  return `
    <div class="card ${s.active ? '' : 'inactive'}">
      <div class="card-head">
        <span><span class="name">${esc(s.name)}</span> <code>${esc(s.id)}</code></span>
        <span class="state ${s.ordering ? 'on' : 'off'}">${state}</span>
      </div>
      <div class="links muted">
        <span>손님 주문 링크(QR): <a href="${esc(customerLink(s))}" target="_blank" rel="noopener">${esc(customerLink(s))}</a></span>
        <button type="button" data-copy="${esc(customerLink(s))}">복사</button>
        <button type="button" data-qr="${esc(s.id)}">QR 코드</button>
      </div>
      <details>
        <summary>정보 수정</summary>
        <form class="grid" data-id="${esc(s.id)}" autocomplete="off">
          <label>매장 이름<input type="text" name="name" value="${esc(s.name)}" maxlength="30" required></label>
          <label>전화번호<input type="tel" name="phone" value="${esc(s.phone)}" maxlength="20"></label>
          <label class="wide">주소<input type="text" name="address" value="${esc(s.address)}" maxlength="100"></label>
          <label>여는 시간<input type="time" name="openTime" value="${esc(s.openTime)}" required></label>
          <label>닫는 시간<input type="time" name="closeTime" value="${esc(s.closeTime)}" required></label>
          <label>새 직원 PIN (바꿀 때만)<input type="password" name="pin" inputmode="numeric" pattern="\\d{4,12}" autocomplete="new-password"></label>
          <label class="check"><input type="checkbox" name="active" ${s.active ? 'checked' : ''}> 운영 중 (끄면 손님 목록과 직원 로그인에서 빠집니다)</label>
          <div class="actions"><button class="primary" type="submit">저장</button></div>
        </form>
      </details>
    </div>`;
}

async function loadShops(): Promise<void> {
  try {
    const shops = await readJson<ShopDto[]>(await adminFetch('/api/admin/shops'));
    byId('count').textContent = `(${shops.length}곳)`;
    const el = byId('shops');
    el.innerHTML = shops.map(shopCard).join('');

    el.querySelectorAll<HTMLButtonElement>('[data-copy]').forEach((b) =>
      b.addEventListener('click', () => {
        void navigator.clipboard
          .writeText(b.dataset.copy ?? '')
          .then(() => toast('링크를 복사했어요.'))
          .catch(() => toast('복사하지 못했어요. 링크를 직접 선택해 복사해 주세요.'));
      }),
    );
    el.querySelectorAll<HTMLButtonElement>('[data-qr]').forEach((b) =>
      b.addEventListener('click', () => {
        const shop = shops.find((x) => x.id === b.dataset.qr);
        if (shop) showQr(shop).catch((e: unknown) => toast(e instanceof Error ? e.message : 'QR 코드를 만들지 못했습니다.'));
      }),
    );
    el.querySelectorAll<HTMLFormElement>('form[data-id]').forEach((form) =>
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        void saveShop(form);
      }),
    );
  } catch (e) {
    report(e, '매장 목록을 불러오지 못했습니다.', toast);
  }
}

async function saveShop(form: HTMLFormElement): Promise<void> {
  const id = form.dataset.id ?? '';
  const data = formData(form, ['phone', 'address']);
  data.active = (form.elements.namedItem('active') as HTMLInputElement).checked;
  if (data.active === false && !confirm('이 매장을 운영 안 함으로 바꿀까요? 손님 주문과 직원 로그인이 바로 막힙니다.')) return;
  try {
    const res = await adminSend(`/api/admin/shops/${encodeURIComponent(id)}`, 'PATCH', data);
    if (!res.ok) throw new Error(await errorMessage(res, '저장하지 못했습니다.'));
    const shop = await readJson<ShopDto>(res);
    toast(`${shop.name} 저장했어요.${data.pin ? ' 새 PIN으로 직원이 다시 로그인해야 해요.' : ''}`);
    await loadShops();
  } catch (e) {
    report(e, '저장하지 못했습니다.', toast);
  }
}

byId<HTMLFormElement>('addForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const form = e.currentTarget as HTMLFormElement;
  void (async () => {
    try {
      const res = await adminSend('/api/admin/shops', 'POST', formData(form, []));
      if (!res.ok) throw new Error(await errorMessage(res, '추가하지 못했습니다.'));
      const shop = await readJson<ShopDto>(res);
      byId('addErr').textContent = '';
      form.reset();
      toast(`${shop.name}을(를) 추가했어요.`);
      await loadShops();
    } catch (err) {
      report(err, '추가하지 못했습니다.', (m) => (byId('addErr').textContent = m));
    }
  })();
});

// ---------------------------------------------------------------- start

void adminFetch('/api/admin/session')
  .then(() => showTab(startTab()))
  .catch((e: unknown) => {
    if (!(e instanceof SignedOut)) showLogin();
  });
