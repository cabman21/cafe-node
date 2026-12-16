// Customer page: choose the shop to order from.
import type { ShopDto } from '../types.ts';
import { byId, esc, messageOf, readJson, toast } from './common.ts';
import { savedShopId, saveShopId } from './customer.ts';

let shops: ShopDto[] = [];
const search = byId<HTMLInputElement>('search');

function render(): void {
  const q = search.value.trim().toLowerCase();
  const list = shops.filter((s) => !q || `${s.name} ${s.address}`.toLowerCase().includes(q));
  const current = savedShopId();
  byId('list').innerHTML = list.length
    ? list
        .map(
          (s) => `
      <button class="shop ${s.id === current ? 'current' : ''}" data-id="${esc(s.id)}">
        <div class="row">
          <span class="name">${esc(s.name)}</span>
          <span class="state ${s.ordering ? 'on' : 'off'}">${s.ordering ? '주문 가능' : s.paused ? '주문 잠시 중지' : '영업 준비중'}</span>
        </div>
        ${s.address ? `<div class="addr muted">${esc(s.address)}</div>` : ''}
        <div class="hours muted">영업시간 ${esc(s.openTime)}~${esc(s.closeTime)}${s.phone ? ` · ${esc(s.phone)}` : ''}</div>
      </button>`,
        )
        .join('')
    : '<p class="muted">찾는 매장이 없어요.</p>';

  byId('list')
    .querySelectorAll<HTMLButtonElement>('.shop')
    .forEach((b) =>
      b.addEventListener('click', () => {
        const id = b.dataset.id ?? '';
        saveShopId(id);
        location.href = `/?shop=${encodeURIComponent(id)}`;
      }),
    );
}

search.addEventListener('input', render);

fetch('/api/shops')
  .then((res) => readJson<ShopDto[]>(res))
  .then((list) => {
    shops = list;
    // With only one shop there is nothing to choose.
    const only = list[0];
    if (list.length === 1 && only && !savedShopId()) {
      saveShopId(only.id);
      location.replace(`/?shop=${encodeURIComponent(only.id)}`);
      return;
    }
    render();
  })
  .catch((e: unknown) => toast(`매장을 불러오지 못했습니다: ${messageOf(e)}`));
