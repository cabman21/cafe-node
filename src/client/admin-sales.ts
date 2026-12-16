// HQ "매출" tab: pick a period and a shop (or all), see the report, download the orders as CSV.
import type { SalesReport, ShopDto } from '../types.ts';
import { adminFetch, byId, report } from './admin-common.ts';
import { readJson, toast } from './common.ts';
import { addDays, periodText, renderSales, todayKst } from './sales-view.ts';

type Preset = 'today' | 'yesterday' | '7d' | 'month' | 'lastMonth';

const form = byId<HTMLFormElement>('salesFilters');
const field = (name: string): HTMLInputElement | HTMLSelectElement =>
  form.elements.namedItem(name) as HTMLInputElement | HTMLSelectElement;

function presetRange(p: Preset): [string, string] {
  const today = todayKst();
  const monthStart = `${today.slice(0, 8)}01`;
  switch (p) {
    case 'today':
      return [today, today];
    case 'yesterday':
      return [addDays(today, -1), addDays(today, -1)];
    case '7d':
      return [addDays(today, -6), today];
    case 'month':
      return [monthStart, today];
    case 'lastMonth': {
      const lastEnd = addDays(monthStart, -1);
      return [`${lastEnd.slice(0, 8)}01`, lastEnd];
    }
  }
}

/** Highlights the preset that matches the chosen dates, if any. */
function markPreset(): void {
  const from = field('from').value;
  const to = field('to').value;
  form.querySelectorAll<HTMLButtonElement>('[data-preset]').forEach((b) => {
    const [f, t] = presetRange(b.dataset.preset as Preset);
    b.setAttribute('aria-pressed', String(f === from && t === to));
  });
}

function params(): URLSearchParams {
  const p = new URLSearchParams({ from: field('from').value, to: field('to').value });
  if (field('shop').value) p.set('shop', field('shop').value);
  return p;
}

let shopsLoaded = false;

async function fillShops(): Promise<void> {
  if (shopsLoaded) return;
  const shops = await readJson<ShopDto[]>(await adminFetch('/api/admin/shops'));
  // new Option sets text, not HTML, so a shop name cannot inject markup.
  for (const s of shops) field('shop').append(new Option(`${s.name}${s.active ? '' : ' (운영 안 함)'}`, s.id));
  shopsLoaded = true;
}

/** Only the latest request may draw, so quick clicks never show an older period. */
let seq = 0;

async function refresh(): Promise<void> {
  const mine = ++seq;
  markPreset();
  const q = params();
  byId<HTMLAnchorElement>('csvLink').href = `/api/admin/sales.csv?${q}`;
  try {
    const r = await readJson<SalesReport>(await adminFetch(`/api/admin/sales?${q}`));
    if (mine !== seq) return;
    const shop = field('shop') as HTMLSelectElement;
    byId('salesPeriod').textContent = `${periodText(r.from, r.to)} · ${shop.selectedOptions[0]?.textContent ?? '전체 매장'}`;
    byId('salesBody').innerHTML = renderSales(r, { perShop: r.shopId === null });
  } catch (e) {
    if (mine === seq) report(e, '매출을 불러오지 못했습니다.', toast);
  }
}

function setRange([from, to]: [string, string]): void {
  field('from').value = from;
  field('to').value = to;
  void refresh();
}

form.querySelectorAll<HTMLButtonElement>('[data-preset]').forEach((b) =>
  b.addEventListener('click', () => setRange(presetRange(b.dataset.preset as Preset))),
);
form.addEventListener('change', (e) => {
  const from = field('from');
  const to = field('to');
  // Keep from <= to: moving one past the other moves both.
  if (from.value && to.value && from.value > to.value) {
    if (e.target === from) to.value = from.value;
    else from.value = to.value;
  }
  if (from.value && to.value) void refresh();
});
form.addEventListener('submit', (e) => e.preventDefault());

export async function loadSales(): Promise<void> {
  try {
    await fillShops();
  } catch (e) {
    report(e, '매장 목록을 불러오지 못했습니다.', toast);
  }
  if (!field('from').value) setRange(presetRange('today'));
  else void refresh();
}
