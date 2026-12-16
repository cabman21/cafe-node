"use client";
// Choosing a period (presets and two dates) and optionally a shop, for HQ screens.
import { Button, Input, Select } from "rizzui";
import type { ShopDto } from "@shared/types.ts";
import { addDays, todayKst } from "@/lib/format";

export type Range = [string, string];

const monthStart = (d: string) => `${d.slice(0, 8)}01`;
export const PRESETS: { key: string; label: string; range: () => Range }[] = [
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
export const ALL_SHOPS = "all";

export const days = (r: Range): number => Math.round((Date.parse(r[1]) - Date.parse(r[0])) / 86_400_000) + 1;

export default function PeriodFilter({
  range,
  onRange,
  shops,
  shopId,
  onShop,
}: {
  range: Range;
  onRange: (r: Range) => void;
  shops?: ShopDto[];
  shopId?: string;
  onShop?: (id: string) => void;
}) {
  /** Keep from <= to: moving one past the other moves both. */
  const setDate = (which: 0 | 1, value: string) => {
    if (!value) return;
    onRange(which === 0 ? [value, range[1] < value ? value : range[1]] : [range[0] > value ? value : range[0], value]);
  };
  const shopOptions = shops && [{ value: ALL_SHOPS, label: "전체 매장" }, ...shops.map((s) => ({ value: s.id, label: `${s.name}${s.active ? "" : " (운영 안 함)"}` }))];

  return (
    <div className="mb-6 flex flex-wrap items-center gap-3 rounded-lg border border-muted bg-gray-0 p-4 lg:px-5">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="기간">
        {PRESETS.map((p) => {
          const [f, t] = p.range();
          const on = f === range[0] && t === range[1];
          return (
            <Button key={p.key} size="sm" variant={on ? "solid" : "outline"} aria-pressed={on} onClick={() => onRange(p.range())}>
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
      {shopOptions && onShop && (
        <Select
          size="sm"
          className="w-full sm:w-48"
          aria-label="매장"
          options={shopOptions}
          value={shopId}
          onChange={(v: string) => onShop(v)}
          getOptionValue={(o) => o.value}
          displayValue={(v: string) => shopOptions.find((o) => o.value === v)?.label ?? "전체 매장"}
        />
      )}
    </div>
  );
}
