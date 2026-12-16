"use client";
// HQ sales: pick a period and a shop (or all), see the report, download the orders as CSV.
import { useEffect, useRef, useState } from "react";
import { PiDownloadSimpleBold } from "react-icons/pi";
import { Button, Input, Select } from "rizzui";
import type { SalesReport, ShopDto } from "@shared/types.ts";
import SalesReportView from "@/components/sales-report";
import { PageHeader } from "@/components/ui";
import { get } from "@/lib/api";
import { addDays, periodText, todayKst } from "@/lib/format";
import { fail } from "@/lib/notify";

type Preset = { key: string; label: string; range: () => [string, string] };

const monthStart = (d: string) => `${d.slice(0, 8)}01`;
const PRESETS: Preset[] = [
  { key: "today", label: "오늘", range: () => [todayKst(), todayKst()] },
  { key: "yesterday", label: "어제", range: () => [addDays(todayKst(), -1), addDays(todayKst(), -1)] },
  { key: "7d", label: "최근 7일", range: () => [addDays(todayKst(), -6), todayKst()] },
  { key: "month", label: "이번 달", range: () => [monthStart(todayKst()), todayKst()] },
  {
    key: "lastMonth",
    label: "지난 달",
    range: () => {
      const end = addDays(monthStart(todayKst()), -1);
      return [monthStart(end), end];
    },
  },
];

/** The select needs a value for "every shop" (an empty one shows as unchosen). */
const ALL = "all";

export default function AdminSales() {
  const [range, setRange] = useState<[string, string]>(() => PRESETS[0]!.range());
  const [shopId, setShopId] = useState(ALL);
  const [shops, setShops] = useState<ShopDto[]>([]);
  const [report, setReport] = useState<SalesReport>();
  const seq = useRef(0);

  useEffect(() => {
    get<ShopDto[]>("/api/admin/shops").then(setShops, (e) => fail(e, "매장 목록을 불러오지 못했습니다."));
  }, []);

  const query = new URLSearchParams({ from: range[0], to: range[1], ...(shopId !== ALL ? { shop: shopId } : {}) }).toString();

  useEffect(() => {
    // Only the latest request may draw, so quick clicks never show an older period.
    const mine = ++seq.current;
    get<SalesReport>(`/api/admin/sales?${query}`, "매출을 불러오지 못했습니다.").then(
      (r) => mine === seq.current && setReport(r),
      (e) => mine === seq.current && fail(e, "매출을 불러오지 못했습니다."),
    );
  }, [query]);

  /** Keep from <= to: moving one past the other moves both. */
  const setDate = (which: 0 | 1, value: string) => {
    if (!value) return;
    const next: [string, string] = which === 0 ? [value, range[1] < value ? value : range[1]] : [range[0] > value ? value : range[0], value];
    setRange(next);
  };

  const shopOptions = [
    { value: ALL, label: "전체 매장" },
    ...shops.map((s) => ({ value: s.id, label: `${s.name}${s.active ? "" : " (운영 안 함)"}` })),
  ];
  const shopLabel = shopOptions.find((o) => o.value === shopId)?.label ?? "전체 매장";

  return (
    <>
      <PageHeader title="매출" sub={`${periodText(range[0], range[1])} · ${shopLabel}`}>
        <a href={`/api/admin/sales.csv?${query}`} download>
          <Button as="span" variant="outline">
            <PiDownloadSimpleBold className="me-1.5 h-4 w-4" />
            엑셀(CSV) 내려받기
          </Button>
        </a>
      </PageHeader>

      <div className="mb-6 flex flex-wrap items-end gap-3 rounded-lg border border-muted bg-gray-0 p-4">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="기간">
          {PRESETS.map((p) => {
            const [f, t] = p.range();
            const on = f === range[0] && t === range[1];
            return (
              <Button key={p.key} size="sm" variant={on ? "solid" : "outline"} aria-pressed={on} onClick={() => setRange(p.range())}>
                {p.label}
              </Button>
            );
          })}
        </div>
        <div className="flex items-center gap-2">
          <Input type="date" size="sm" aria-label="시작 날짜" value={range[0]} max={todayKst()} onChange={(e) => setDate(0, e.target.value)} />
          <span className="text-gray-400">~</span>
          <Input type="date" size="sm" aria-label="끝 날짜" value={range[1]} max={todayKst()} onChange={(e) => setDate(1, e.target.value)} />
        </div>
        <Select
          size="sm"
          className="w-48"
          aria-label="매장"
          options={shopOptions}
          value={shopId}
          onChange={(v: string) => setShopId(v)}
          getOptionValue={(o) => o.value}
          displayValue={(v: string) => shopOptions.find((o) => o.value === v)?.label ?? "전체 매장"}
        />
      </div>

      {report && <SalesReportView report={report} perShop={report.shopId === null} />}

      <p className="mt-6 text-xs text-gray-500">
        매출은 취소되지 않은 주문의 합계입니다 (주문 당시 가격, 옵션 포함). 영업일과 시간은 한국 시간 기준이에요. CSV에는 취소된 주문까지 모든 주문이
        한 줄씩 들어 있습니다.
      </p>
    </>
  );
}
