"use client";
// Sales report, shared by HQ (every shop) and staff (their shop): stat cards, revenue by day
// and by hour (bar charts with tooltips, the numbers also as tables), takeout/dine-in, shops, menus.
import { useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { PiChartBarDuotone, PiCoffeeDuotone, PiCurrencyKrwDuotone, PiReceiptDuotone } from "react-icons/pi";
import { Button } from "rizzui";
import { ORDER_TYPE_LABEL } from "@shared/labels.ts";
import type { SalesFigures, SalesReport } from "@shared/types.ts";
import { axisWon, count, dayText, pct, won } from "@/lib/format";
import { Empty, Panel, StatCard, Table } from "./ui";

type Point = SalesFigures & { label: string; title: string };

function ChartTooltip({ active, payload }: { active?: boolean; payload?: { payload: Point }[] }) {
  const p = payload?.[0]?.payload;
  if (!active || !p) return null;
  return (
    <div className="rounded-md border border-muted bg-gray-0 px-3 py-2 text-sm shadow-md">
      <p className="mb-1 font-semibold text-gray-900">{p.title}</p>
      <p className="tabular-nums text-gray-700">매출 {won(p.revenue)}</p>
      <p className="tabular-nums text-gray-500">주문 {count(p.orders)}건</p>
    </div>
  );
}

/** Revenue bars with a tooltip, and the same numbers as a table under "표로 보기". */
function RevenueChart({ points, first, interval }: { points: Point[]; first: string; interval?: number }) {
  const [asTable, setAsTable] = useState(false);
  return (
    <>
      <div className="h-64 w-full" role="img" aria-label={`${first}별 매출 막대그래프`}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={points} margin={{ top: 8, right: 4, left: -8, bottom: 0 }}>
            <CartesianGrid vertical={false} strokeDasharray="3 3" className="stroke-gray-200" />
            <XAxis dataKey="label" tickLine={false} axisLine={false} interval={interval ?? "preserveStartEnd"} tick={{ fontSize: 12 }} />
            <YAxis tickFormatter={axisWon} tickLine={false} axisLine={false} width={52} tick={{ fontSize: 12 }} />
            <Tooltip content={<ChartTooltip />} cursor={{ className: "fill-gray-100" }} />
            <Bar dataKey="revenue" className="fill-primary" radius={[4, 4, 0, 0]} maxBarSize={28} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <Button variant="text" size="sm" className="mt-2 px-0 text-gray-500" onClick={() => setAsTable(!asTable)} aria-expanded={asTable}>
        {asTable ? "표 닫기" : "표로 보기"}
      </Button>
      {asTable && (
        <Table
          className="mt-2"
          head={
            <>
              <th>{first}</th>
              <th className="text-right">주문</th>
              <th className="text-right">매출</th>
            </>
          }
        >
          {points.filter((p) => p.orders > 0).length === 0 ? (
            <tr>
              <td colSpan={3} className="text-gray-500">
                주문 없음
              </td>
            </tr>
          ) : (
            points
              .filter((p) => p.orders > 0)
              .map((p) => (
                <tr key={p.title}>
                  <td>{p.title}</td>
                  <td className="text-right tabular-nums">{count(p.orders)}</td>
                  <td className="text-right tabular-nums">{won(p.revenue)}</td>
                </tr>
              ))
          )}
        </Table>
      )}
    </>
  );
}

/** Share of the total as a thin bar and a percentage. */
function Share({ part, whole }: { part: number; whole: number }) {
  return (
    <span className="flex items-center justify-end gap-2">
      <span className="hidden h-1.5 w-20 overflow-hidden rounded-full bg-gray-100 sm:block">
        <span className="block h-full rounded-full bg-primary" style={{ width: `${whole ? (part / whole) * 100 : 0}%` }} />
      </span>
      <span className="w-10 text-right tabular-nums">{pct(part, whole)}</span>
    </span>
  );
}

export default function SalesReportView({ report, perShop }: { report: SalesReport; perShop: boolean }) {
  const s = report.summary;
  const days: Point[] = report.byDay.map((d) => ({ ...d, label: `${Number(d.date.slice(5, 7))}/${Number(d.date.slice(8, 10))}`, title: dayText(d.date) }));
  const hours: Point[] = report.byHour.map((h) => ({ ...h, label: `${h.hour}`, title: `${h.hour}시` }));
  const types = (["TAKEOUT", "DINE_IN"] as const).map((t) => ({ label: ORDER_TYPE_LABEL[t], ...report.byType[t] }));
  const empty = s.orders === 0 && s.canceled === 0;

  return (
    <div className="grid min-w-0 gap-5 lg:gap-6 [&>*]:min-w-0">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={<PiCurrencyKrwDuotone />} label="매출" value={won(s.revenue)} sub={s.inProgress ? `제조 중·픽업 대기 ${count(s.inProgress)}건 포함` : undefined} />
        <StatCard icon={<PiReceiptDuotone />} label="주문" value={`${count(s.orders)}건`} sub={`취소 ${count(s.canceled)}건${s.canceled ? ` · ${won(s.canceledAmount)}` : ""}`} />
        <StatCard icon={<PiChartBarDuotone />} label="객단가" value={won(s.average)} sub="주문 1건 평균" />
        <StatCard icon={<PiCoffeeDuotone />} label="판매 수량" value={`${count(s.items)}개`} sub="음료·디저트 합계" />
      </div>

      {empty && <Empty>이 기간에는 주문이 없어요.</Empty>}

      {report.byDay.length > 1 && (
        <Panel title="일별 매출">
          <RevenueChart points={days} first="날짜" />
        </Panel>
      )}

      <div className="grid gap-5 lg:gap-6 xl:grid-cols-[2fr_1fr] [&>*]:min-w-0">
        <Panel title={<>시간대별 매출 <small className="text-sm font-normal text-gray-500">주문 시각 기준</small></>}>
          <RevenueChart points={hours} first="시간" interval={2} />
        </Panel>
        <Panel title="포장 · 매장">
          <Table
            head={
              <>
                <th></th>
                <th className="text-right">주문</th>
                <th className="text-right">매출</th>
                <th className="text-right">비중</th>
              </>
            }
            className="[&_table]:min-w-0"
          >
            {types.map((t) => (
              <tr key={t.label}>
                <td className="font-medium text-gray-900">{t.label}</td>
                <td className="text-right tabular-nums">{count(t.orders)}</td>
                <td className="text-right tabular-nums">{won(t.revenue)}</td>
                <td className="text-right tabular-nums">{pct(t.revenue, s.revenue)}</td>
              </tr>
            ))}
          </Table>
        </Panel>
      </div>

      {perShop && (
        <Panel title="매장별">
          <Table
            head={
              <>
                <th>매장</th>
                <th className="text-right">주문</th>
                <th className="text-right">매출</th>
                <th className="text-right">객단가</th>
                <th className="text-right">취소</th>
                <th className="text-right">비중</th>
              </>
            }
          >
            {report.byShop.map((x) => (
              <tr key={x.shopId}>
                <td className="font-medium text-gray-900">{x.shopName}</td>
                <td className="text-right tabular-nums">{count(x.orders)}</td>
                <td className="text-right tabular-nums">{won(x.revenue)}</td>
                <td className="text-right tabular-nums">{x.orders ? won(Math.round(x.revenue / x.orders)) : "-"}</td>
                <td className="text-right tabular-nums">{count(x.canceled)}</td>
                <td>
                  <Share part={x.revenue} whole={s.revenue} />
                </td>
              </tr>
            ))}
          </Table>
        </Panel>
      )}

      <Panel title="메뉴별 판매">
        {report.byMenu.length ? (
          <Table
            head={
              <>
                <th className="w-10 text-right">#</th>
                <th>메뉴</th>
                <th className="text-right">수량</th>
                <th className="text-right">매출</th>
                <th className="text-right">비중</th>
              </>
            }
          >
            {report.byMenu.map((m, i) => (
              <tr key={m.menuId}>
                <td className="text-right tabular-nums text-gray-400">{i + 1}</td>
                <td>
                  <span className="font-medium text-gray-900">{m.name}</span> <small className="hidden text-gray-500 sm:inline">{m.category}</small>
                </td>
                <td className="text-right tabular-nums">{count(m.quantity)}</td>
                <td className="text-right tabular-nums">{won(m.revenue)}</td>
                <td>
                  <Share part={m.revenue} whole={s.revenue} />
                </td>
              </tr>
            ))}
          </Table>
        ) : (
          <p className="text-gray-500">판매된 메뉴가 없어요.</p>
        )}
      </Panel>
    </div>
  );
}
