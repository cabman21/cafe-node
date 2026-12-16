// Sales report view, shared by the HQ page (every shop) and the staff page (their shop).
import type { SalesFigures, SalesReport } from '../types.ts';
import { ORDER_TYPE_LABEL } from '../labels.ts';
import { esc, won } from './common.ts';

const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' });

/** Today in Korea time, "YYYY-MM-DD" (the server counts business days the same way). */
export const todayKst = (): string => dayFormat.format(new Date());

/** The date `days` after (or before) `date`. */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

const count = (n: number): string => n.toLocaleString('ko-KR');
const pct = (part: number, whole: number): string => (whole ? `${Math.round((part / whole) * 100)}%` : '-');
const shortDate = (date: string): string => `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}`;
const weekday = (date: string): string => '일월화수목금토'[new Date(`${date}T00:00:00Z`).getUTCDay()] ?? '';

/** "12월 1일 ~ 12월 7일", or one day. */
export function periodText(from: string, to: string): string {
  const one = (d: string): string => `${Number(d.slice(5, 7))}월 ${Number(d.slice(8, 10))}일(${weekday(d)})`;
  return from === to ? `${from.slice(0, 4)}년 ${one(from)}` : `${one(from)} ~ ${one(to)}`;
}

/** A round number at or above `n` for the top of a chart: 1, 2, 2.5 or 5 times a power of ten. */
function niceMax(n: number): number {
  if (n <= 0) return 10_000;
  const p = 10 ** Math.floor(Math.log10(n));
  return ([1, 2, 2.5, 5, 10].map((m) => m * p).find((v) => v >= n) ?? 10 * p);
}

/** Short won for axis labels: 15,000 -> "1.5만", 1,200,000 -> "120만". */
function axisWon(n: number): string {
  if (n === 0) return '0';
  if (n >= 10_000) return `${(n / 10_000).toLocaleString('ko-KR', { maximumFractionDigits: 1 })}만`;
  return count(n);
}

interface Bar extends SalesFigures {
  label: string;
  /** Tooltip heading, e.g. "12월 3일(수)" or "14시". */
  title: string;
  /** Show the x label under this bar (long series show every few). */
  tick: boolean;
}

/**
 * Bar chart of revenue, one bar per day or hour. One series, so no legend; the
 * busiest bar is labeled, every bar has a hover/focus tooltip, and the numbers
 * are also in a table (accessibility, and for reading exact values).
 */
function barChart(bars: Bar[], caption: string): string {
  const top = niceMax(Math.max(...bars.map((b) => b.revenue)));
  const best = bars.reduce((a, b) => (b.revenue > a.revenue ? b : a), bars[0] ?? { revenue: 0 });
  return `
    <figure class="chart" aria-label="${esc(caption)}">
      <div class="plot">
        <div class="grid-lines" aria-hidden="true">
          <span style="bottom:100%">${axisWon(top)}</span>
          <span style="bottom:50%">${axisWon(top / 2)}</span>
          <span style="bottom:0">0</span>
        </div>
        <div class="bars" style="--n:${bars.length}">
          ${bars
            .map((b) => {
              const h = (b.revenue / top) * 100;
              const tip = `${b.title} · ${won(b.revenue)} · ${count(b.orders)}건`;
              return `
              <div class="bar-col" tabindex="0" data-tip="${esc(tip)}" aria-label="${esc(tip)}">
                ${b === best && b.revenue > 0 ? `<span class="peak" style="bottom:${h}%">${axisWon(b.revenue)}</span>` : ''}
                <span class="bar" style="height:${h}%"></span>
                <span class="tick">${b.tick ? esc(b.label) : ''}</span>
              </div>`;
            })
            .join('')}
        </div>
      </div>
    </figure>`;
}

function figureTable(bars: Bar[], first: string): string {
  return `
    <details class="as-table"><summary>표로 보기</summary>
      <table class="tbl"><thead><tr><th>${first}</th><th class="num">주문</th><th class="num">매출</th></tr></thead>
      <tbody>${bars
        .filter((b) => b.orders > 0)
        .map((b) => `<tr><td>${esc(b.title)}</td><td class="num">${count(b.orders)}</td><td class="num">${won(b.revenue)}</td></tr>`)
        .join('') || '<tr><td colspan="3" class="muted">주문 없음</td></tr>'}</tbody></table>
    </details>`;
}

function tile(label: string, value: string, sub = ''): string {
  return `<div class="stat"><div class="label">${label}</div><div class="value">${value}</div>${sub ? `<div class="sub">${sub}</div>` : ''}</div>`;
}

/** Horizontal share bar inside a table cell. */
const share = (part: number, whole: number): string =>
  `<span class="share"><span style="width:${whole ? (part / whole) * 100 : 0}%"></span></span>`;

/** Renders a report. `perShop`: add the per-shop table (HQ, all shops). */
export function renderSales(report: SalesReport, { perShop }: { perShop: boolean }): string {
  const { summary: s } = report;
  const days = report.byDay.map((d, i, all) => ({
    ...d,
    label: shortDate(d.date),
    title: `${Number(d.date.slice(5, 7))}월 ${Number(d.date.slice(8, 10))}일(${weekday(d.date)})`,
    tick: all.length <= 10 || i % Math.ceil(all.length / 8) === 0 || i === all.length - 1,
  }));
  const hours = report.byHour.map((h) => ({ ...h, label: `${h.hour}`, title: `${h.hour}시`, tick: h.hour % 3 === 0 }));
  const types = (['TAKEOUT', 'DINE_IN'] as const).map((t) => ({ label: ORDER_TYPE_LABEL[t], ...report.byType[t] }));

  const empty = s.orders === 0 && s.canceled === 0;
  return `
    <div class="stats">
      ${tile('매출', won(s.revenue), s.inProgress ? `제조 중·픽업 대기 ${count(s.inProgress)}건 포함` : '')}
      ${tile('주문', `${count(s.orders)}건`, `취소 ${count(s.canceled)}건${s.canceled ? ` · ${won(s.canceledAmount)}` : ''}`)}
      ${tile('객단가', won(s.average), '주문 1건 평균')}
      ${tile('판매 수량', `${count(s.items)}개`, '음료·디저트 합계')}
    </div>
    ${empty ? '<p class="empty-sales">이 기간에는 주문이 없어요.</p>' : ''}

    ${report.byDay.length > 1 ? `<section class="panel"><h3>일별 매출</h3>${barChart(days, '일별 매출')}${figureTable(days, '날짜')}</section>` : ''}

    <div class="panels">
      <section class="panel"><h3>시간대별 매출 <small class="muted">주문 시각 기준</small></h3>${barChart(hours, '시간대별 매출')}${figureTable(hours, '시간')}</section>
      <section class="panel"><h3>포장 · 매장</h3>
        <table class="tbl"><thead><tr><th></th><th class="num">주문</th><th class="num">매출</th><th class="num">비중</th></tr></thead><tbody>
        ${types.map((t) => `<tr><td>${t.label}</td><td class="num">${count(t.orders)}</td><td class="num">${won(t.revenue)}</td><td class="num">${pct(t.revenue, s.revenue)}</td></tr>`).join('')}
        </tbody></table>
      </section>
    </div>

    ${
      perShop
        ? `<section class="panel"><h3>매장별</h3>
        <table class="tbl"><thead><tr><th>매장</th><th class="num">주문</th><th class="num">매출</th><th class="num">객단가</th><th class="num">취소</th><th class="share-col">비중</th></tr></thead><tbody>
        ${report.byShop
          .map(
            (x) => `<tr><td>${esc(x.shopName)}</td><td class="num">${count(x.orders)}</td><td class="num">${won(x.revenue)}</td>
              <td class="num">${x.orders ? won(Math.round(x.revenue / x.orders)) : '-'}</td><td class="num">${count(x.canceled)}</td>
              <td class="share-col">${share(x.revenue, s.revenue)} <span class="num">${pct(x.revenue, s.revenue)}</span></td></tr>`,
          )
          .join('')}
        </tbody></table></section>`
        : ''
    }

    <section class="panel"><h3>메뉴별 판매</h3>
      ${
        report.byMenu.length
          ? `<table class="tbl"><thead><tr><th class="num">#</th><th>메뉴</th><th class="num">수량</th><th class="num">매출</th><th class="share-col">비중</th></tr></thead><tbody>
        ${report.byMenu
          .map(
            (m, i) => `<tr><td class="num muted">${i + 1}</td><td>${esc(m.name)} <small class="muted">${esc(m.category)}</small></td>
              <td class="num">${count(m.quantity)}</td><td class="num">${won(m.revenue)}</td>
              <td class="share-col">${share(m.revenue, s.revenue)} <span class="num">${pct(m.revenue, s.revenue)}</span></td></tr>`,
          )
          .join('')}
        </tbody></table>`
          : '<p class="muted">판매된 메뉴가 없어요.</p>'
      }
    </section>`;
}
