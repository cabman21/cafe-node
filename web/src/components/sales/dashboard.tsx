"use client";
// Sales as the template's e-commerce dashboard: stat cards with a mini chart and the change
// against the period before, the sales report (by day or by hour, also as a table), takeout
// and dine-in, best sellers, and the shops.
import { useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { PiChartPieSliceDuotone, PiCoffeeDuotone, PiCurrencyKrwDuotone, PiReceiptDuotone } from "react-icons/pi";
import { Button, Progressbar, Text } from "rizzui";
import { ORDER_TYPE_LABEL } from "@shared/labels.ts";
import type { SalesFigures, SalesReport } from "@shared/types.ts";
import { AvatarCard, EmptyBox } from "@/components/ui/bits";
import { MetricCard, MetricFooter, WidgetCard } from "@/components/ui/cards";
import DataTable, { type Column, tableClass } from "@/components/ui/table";
import cn from "@/lib/cn";
import { axisWon, count, dayText, pct, won } from "@/lib/format";

type Point = SalesFigures & { label: string; title: string };
const PRIMARY = "rgb(var(--primary-default))";

/** The template's chart tooltip: a grey title bar, then a dot per value. */
function CustomTooltip({ active, payload }: { active?: boolean; payload?: { payload: Point }[] }) {
  const p = payload?.[0]?.payload;
  if (!active || !p) return null;
  return (
    <div className="overflow-hidden rounded-md border border-gray-300 bg-gray-0 shadow-2xl">
      <p className="bg-gray-100 p-2 px-2.5 text-center font-lexend text-xs font-semibold text-gray-600">{p.title}</p>
      <div className="grid gap-1.5 px-3 py-2 text-xs">
        <p className="flex items-center gap-1.5">
          <span className="h-1.5 w-1.5 rounded-full" style={{ background: PRIMARY }} />
          <span className="text-gray-500">매출</span>
          <span className="ms-auto ps-3 font-semibold tabular-nums text-gray-900">{won(p.revenue)}</span>
        </p>
        <p className="flex items-center gap-1.5">
          <span className="h-1.5 w-1.5 rounded-full bg-gray-300" />
          <span className="text-gray-500">주문</span>
          <span className="ms-auto ps-3 font-semibold tabular-nums text-gray-900">{count(p.orders)}건</span>
        </p>
      </div>
    </div>
  );
}

function MiniBars({ values, fill }: { values: number[]; fill: string }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={values.map((v, i) => ({ i, v }))} barSize={5}>
        <Bar dataKey="v" fill={fill} radius={5} isAnimationActive={false} />
      </BarChart>
    </ResponsiveContainer>
  );
}

const change = (now: number, before?: number): number | null => (before ? ((now - before) / before) * 100 : null);

function SalesChart({ days, hours }: { days: Point[]; hours: Point[] }) {
  const multiDay = days.length > 1;
  const [view, setView] = useState<"day" | "hour">("day");
  const [asTable, setAsTable] = useState(false);
  const shownView = multiDay ? view : "hour";
  const points = shownView === "day" ? days : hours;
  const first = shownView === "day" ? "날짜" : "시간";
  const withOrders = points.filter((p) => p.orders > 0);

  return (
    <WidgetCard
      className="h-full"
      title="매출 리포트"
      description={
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full" style={{ background: PRIMARY }} aria-hidden />
          {shownView === "day" ? "일별 매출" : "시간대별 매출 (주문 시각 기준)"}
        </span>
      }
      action={
        multiDay && (
          <div className="inline-flex rounded-md border border-muted p-0.5" role="group" aria-label="보기">
            {(["day", "hour"] as const).map((v) => (
              <button
                key={v}
                type="button"
                aria-pressed={view === v}
                onClick={() => setView(v)}
                className={cn("rounded px-3 py-1 text-sm font-medium", view === v ? "bg-gray-900 text-gray-0" : "text-gray-500 hover:text-gray-900")}
              >
                {v === "day" ? "일별" : "시간대별"}
              </button>
            ))}
          </div>
        )
      }
    >
      <div className="custom-scrollbar -mx-1 overflow-x-auto">
        <div className="h-80 min-w-[480px] pt-4 lg:h-96" role="img" aria-label={`${first}별 매출 막대그래프`}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={points} margin={{ left: -6, right: 4, top: 4 }}>
              <CartesianGrid vertical={false} strokeDasharray="8 10" strokeOpacity={0.435} />
              <XAxis dataKey="label" axisLine={false} tickLine={false} interval={shownView === "hour" ? 1 : "preserveStartEnd"} tick={{ fontSize: 12, fill: "rgb(var(--gray-500))" }} />
              <YAxis tickFormatter={axisWon} axisLine={false} tickLine={false} width={56} tick={{ fontSize: 12, fill: "rgb(var(--gray-500))" }} />
              <Tooltip content={<CustomTooltip />} cursor={{ fill: "rgb(var(--gray-100))" }} />
              <Bar dataKey="revenue" fill={PRIMARY} radius={[4, 4, 0, 0]} maxBarSize={28} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
      <Button variant="text" size="sm" className="mt-2 px-0 text-gray-500" onClick={() => setAsTable(!asTable)} aria-expanded={asTable}>
        {asTable ? "표 닫기" : "표로 보기"}
      </Button>
      {asTable && (
        <div className="custom-scrollbar relative mt-2 overflow-x-auto">
          <table className={tableClass}>
            <thead>
              <tr>
                <th>{first}</th>
                <th className="text-end">주문</th>
                <th className="text-end">매출</th>
              </tr>
            </thead>
            <tbody>
              {withOrders.length === 0 ? (
                <tr>
                  <td colSpan={3} className="text-gray-500">
                    주문 없음
                  </td>
                </tr>
              ) : (
                withOrders.map((p) => (
                  <tr key={p.title}>
                    <td>{p.title}</td>
                    <td className="text-end tabular-nums">{count(p.orders)}</td>
                    <td className="text-end tabular-nums">{won(p.revenue)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </WidgetCard>
  );
}

function Share({ part, whole }: { part: number; whole: number }) {
  return (
    <div className="ms-auto w-28">
      <Text className="mb-1 text-end text-xs tabular-nums text-gray-500">{pct(part, whole)}</Text>
      <Progressbar value={whole ? (part / whole) * 100 : 0} size="sm" className="bg-gray-100" barClassName="bg-primary" aria-label={`비중 ${pct(part, whole)}`} />
    </div>
  );
}

type ShopRow = SalesReport["byShop"][number];
type MenuRow = SalesReport["byMenu"][number];

export default function SalesDashboard({
  report,
  previous,
  compareLabel,
  photos,
}: {
  report: SalesReport;
  /** The period just before, for the stat cards' change. */
  previous?: SalesReport;
  /** "전날 대비", "직전 7일 대비". */
  compareLabel: string;
  /** Menu photos by menu id. */
  photos?: Map<number, string>;
}) {
  const s = report.summary;
  const p = previous?.summary;
  const days: Point[] = report.byDay.map((d) => ({ ...d, label: `${Number(d.date.slice(5, 7))}/${Number(d.date.slice(8, 10))}`, title: dayText(d.date) }));
  const hours: Point[] = report.byHour.map((h) => ({ ...h, label: `${h.hour}시`, title: `${h.hour}시` }));
  const trend = days.length > 1 ? days : hours;
  const types = (["TAKEOUT", "DINE_IN"] as const).map((t) => ({ key: t, label: ORDER_TYPE_LABEL[t], ...report.byType[t] }));
  const perShop = report.shopId === null;

  const shopColumns: Column<ShopRow>[] = [
    { key: "name", title: "매장", sort: (x) => x.shopName, render: (x) => <AvatarCard name={x.shopName} description={x.shopId} avatarClassName="h-10 w-10" /> },
    { key: "orders", title: "주문", align: "right", sort: (x) => x.orders, render: (x) => <span className="tabular-nums">{count(x.orders)}건</span> },
    { key: "revenue", title: "매출", align: "right", sort: (x) => x.revenue, render: (x) => <span className="font-semibold tabular-nums text-gray-900">{won(x.revenue)}</span> },
    { key: "avg", title: "객단가", align: "right", sort: (x) => (x.orders ? x.revenue / x.orders : 0), render: (x) => <span className="tabular-nums">{x.orders ? won(Math.round(x.revenue / x.orders)) : "-"}</span> },
    { key: "canceled", title: "취소", align: "right", sort: (x) => x.canceled, render: (x) => <span className="tabular-nums">{count(x.canceled)}건</span> },
    { key: "share", title: "비중", align: "right", render: (x) => <Share part={x.revenue} whole={s.revenue} /> },
  ];
  const menuColumns: Column<MenuRow>[] = [
    { key: "rank", title: "#", align: "right", className: "w-12", render: (_, i) => <span className="tabular-nums text-gray-400">{i + 1}</span> },
    { key: "menu", title: "메뉴", render: (m) => <AvatarCard src={photos?.get(m.menuId)} name={m.name} description={m.category} /> },
    { key: "qty", title: "수량", align: "right", sort: (m) => m.quantity, render: (m) => <span className="tabular-nums">{count(m.quantity)}개</span> },
    { key: "revenue", title: "매출", align: "right", sort: (m) => m.revenue, render: (m) => <span className="font-semibold tabular-nums text-gray-900">{won(m.revenue)}</span> },
    { key: "share", title: "비중", align: "right", render: (m) => <Share part={m.revenue} whole={s.revenue} /> },
  ];

  return (
    <div className="grid min-w-0 grid-cols-1 gap-6 @container 3xl:gap-8 [&>*]:min-w-0">
      <div className="grid grid-cols-1 gap-5 @xl:grid-cols-2 @6xl:grid-cols-4 3xl:gap-8 [&>*]:min-w-0">
        <MetricCard title="매출" metric={won(s.revenue)} icon={<PiCurrencyKrwDuotone />} iconClassName="bg-primary-lighter text-primary" chart={<MiniBars values={trend.map((d) => d.revenue)} fill={PRIMARY} />}>
          <MetricFooter change={change(s.revenue, p?.revenue)}>{compareLabel}</MetricFooter>
        </MetricCard>
        <MetricCard title="주문" metric={`${count(s.orders)}건`} icon={<PiReceiptDuotone />} iconClassName="bg-blue-lighter text-blue-dark" chart={<MiniBars values={trend.map((d) => d.orders)} fill="rgb(var(--blue-default))" />}>
          <MetricFooter change={change(s.orders, p?.orders)}>
            취소 {count(s.canceled)}건{s.canceled ? ` · ${won(s.canceledAmount)}` : ""}
          </MetricFooter>
        </MetricCard>
        <MetricCard
          title="객단가"
          metric={won(s.average)}
          icon={<PiChartPieSliceDuotone />}
          iconClassName="bg-green-lighter text-green-dark"
          chart={<MiniBars values={trend.map((d) => (d.orders ? d.revenue / d.orders : 0))} fill="rgb(var(--green-default))" />}
        >
          <MetricFooter change={change(s.average, p?.average)}>주문 1건 평균</MetricFooter>
        </MetricCard>
        <MetricCard title="판매 수량" metric={`${count(s.items)}개`} icon={<PiCoffeeDuotone />} iconClassName="bg-orange-lighter text-orange-dark">
          <MetricFooter change={change(s.items, p?.items)}>음료·디저트 합계</MetricFooter>
        </MetricCard>
      </div>

      {s.inProgress > 0 && <Text className="-mt-2 text-sm text-gray-500">매출에 제조 중·픽업 대기 주문 {count(s.inProgress)}건이 포함돼 있어요.</Text>}
      {s.orders === 0 && s.canceled === 0 && <EmptyBox text="이 기간에는 주문이 없어요." className="rounded-lg border border-dashed border-muted" />}

      <div className="grid grid-cols-1 gap-6 @4xl:grid-cols-12 3xl:gap-8 [&>*]:min-w-0">
        <div className="@4xl:col-span-8">
          <SalesChart days={days} hours={hours} />
        </div>
        <WidgetCard title="포장 · 매장" description="취소를 뺀 주문 기준" className="@4xl:col-span-4">
          <div className="grid gap-7">
            {types.map((t) => (
              <div key={t.key}>
                <div className="mb-2 flex items-baseline justify-between gap-3">
                  <span className="font-lexend font-medium text-gray-900">{t.label}</span>
                  <span className="font-lexend text-lg font-semibold tabular-nums text-gray-900">{pct(t.revenue, s.revenue)}</span>
                </div>
                <Progressbar
                  value={s.revenue ? (t.revenue / s.revenue) * 100 : 0}
                  size="lg"
                  className="bg-gray-100"
                  barClassName={t.key === "TAKEOUT" ? "bg-primary" : "bg-orange"}
                  aria-label={`${t.label} 비중`}
                />
                <div className="mt-2 flex justify-between text-sm tabular-nums text-gray-500">
                  <span>주문 {count(t.orders)}건</span>
                  <span className="font-medium text-gray-900">{won(t.revenue)}</span>
                </div>
              </div>
            ))}
          </div>
        </WidgetCard>
      </div>

      {perShop && (
        <WidgetCard title="매장별 매출" description="매출이 큰 순서">
          <DataTable data={report.byShop} columns={shopColumns} rowKey={(x) => x.shopId} searchText={(x) => `${x.shopName} ${x.shopId}`} searchPlaceholder="매장 검색" empty="매장이 없습니다." />
        </WidgetCard>
      )}

      <WidgetCard title="메뉴별 판매" description="옵션 추가 금액 포함, 매출이 큰 순서">
        <DataTable data={report.byMenu} columns={menuColumns} rowKey={(m) => m.menuId} searchText={(m) => `${m.name} ${m.category}`} searchPlaceholder="메뉴 검색" empty="판매된 메뉴가 없어요." />
      </WidgetCard>
    </div>
  );
}
